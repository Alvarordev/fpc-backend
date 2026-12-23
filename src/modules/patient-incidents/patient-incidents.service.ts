import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { FollowUp } from '../../database/entities/follow-up.entity';
import { PatientIncidentEvent } from '../../database/entities/patient-incident-event.entity';
import {
  PatientIncident,
  PatientIncidentStatus,
} from '../../database/entities/patient-incident.entity';
import { PatientRole } from '../../database/entities/patient-role.enum';
import { Patient } from '../../database/entities/patient.entity';
import { UserRole } from '../../database/entities/user-role.enum';
import { User } from '../../database/entities/user.entity';
import {
  AddPatientIncidentCommentDto,
  CreatePatientIncidentDto,
  ListPatientIncidentsDto,
  PatientIncidentDetailDto,
  PatientIncidentSummaryDto,
  PatientIncidentsPageDto,
  UpdatePatientIncidentStatusDto,
} from './patient-incidents.dto';

const pageSize = 25;

function toSummary(incident: PatientIncident): PatientIncidentSummaryDto {
  return {
    id: incident.id,
    patientId: incident.patientId,
    patientName: incident.patient.fullName,
    followUpId: incident.followUpId,
    status: incident.status,
    careCenter: incident.careCenter,
    createdAt: incident.createdAt,
    updatedAt: incident.updatedAt,
  };
}

@Injectable()
export class PatientIncidentsService {
  constructor(private readonly dataSource: DataSource) {}

  async list(query: ListPatientIncidentsDto): Promise<PatientIncidentsPageDto> {
    const [items, total] = await this.dataSource.manager.findAndCount(
      PatientIncident,
      {
        where: {
          ...(query.patientId ? { patientId: query.patientId } : {}),
          ...(query.status ? { status: query.status } : {}),
        },
        relations: { patient: true },
        order: { updatedAt: 'DESC', id: 'DESC' },
        skip: (query.page - 1) * pageSize,
        take: pageSize,
      },
    );
    return { data: items.map(toSummary), total, pageSize };
  }

  async get(id: string): Promise<PatientIncidentDetailDto> {
    const manager = this.dataSource.manager;
    const incident = await manager.findOne(PatientIncident, {
      where: { id },
      relations: { patient: true },
    });
    if (!incident) throw new NotFoundException('No se encontró la incidencia.');
    const events = await manager.find(PatientIncidentEvent, {
      where: { incidentId: id },
      relations: { author: true },
      order: { createdAt: 'DESC', id: 'DESC' },
    });
    return {
      ...toSummary(incident),
      medicalRecordNumber: incident.medicalRecordNumber,
      patientCondition: incident.patientCondition,
      lastMedicalAction: incident.lastMedicalAction,
      context: incident.context,
      needs: incident.needs,
      events: events.map((event) => ({
        id: event.id,
        followUpId: event.followUpId,
        authorEmail: event.author?.email ?? null,
        body: event.body,
        status: event.status,
        createdAt: event.createdAt,
      })),
    };
  }

  async createFromFollowUp(
    manager: EntityManager,
    followUp: FollowUp,
    input: CreatePatientIncidentDto,
    actor: User,
  ) {
    const patientId = followUp.subjectPatientId;
    if (
      !(await manager.existsBy(Patient, {
        id: patientId,
        role: PatientRole.PATIENT,
      }))
    ) {
      throw new ConflictException(
        'Enrola al paciente antes de registrar la incidencia.',
      );
    }
    const incident = await manager.save(PatientIncident, {
      ...input,
      patientId,
      followUpId: followUp.id,
      status: PatientIncidentStatus.REPORTED,
    });
    await manager.insert(PatientIncidentEvent, {
      incidentId: incident.id,
      authorId: actor.id,
      followUpId: followUp.id,
      status: PatientIncidentStatus.REPORTED,
    });
  }

  async commentFromFollowUp(
    manager: EntityManager,
    followUp: FollowUp,
    input: AddPatientIncidentCommentDto,
    actor: User,
  ) {
    const incident = await manager.findOne(PatientIncident, {
      where: { id: input.incidentId, patientId: followUp.subjectPatientId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!incident)
      throw new NotFoundException('No se encontró la incidencia del paciente.');
    if (incident.status === PatientIncidentStatus.CLOSED) {
      throw new ConflictException(
        'La incidencia se cerró. Quita el comentario del borrador para completar el seguimiento.',
      );
    }
    await manager.insert(PatientIncidentEvent, {
      incidentId: incident.id,
      authorId: actor.id,
      followUpId: followUp.id,
      body: input.body,
    });
    await manager.update(PatientIncident, incident.id, {
      updatedAt: new Date(),
    });
  }

  async updateStatus(
    id: string,
    { status }: UpdatePatientIncidentStatusDto,
    actor: User,
  ): Promise<void> {
    if (
      status === PatientIncidentStatus.CLOSED &&
      actor.role === UserRole.AGENT
    ) {
      throw new ForbiddenException(
        'Solo Administración o Fundación pueden cerrar la incidencia.',
      );
    }
    await this.dataSource.transaction(async (manager) => {
      const incident = await manager.findOne(PatientIncident, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!incident)
        throw new NotFoundException('No se encontró la incidencia.');
      if (incident.status === status) return;
      if (incident.status === PatientIncidentStatus.CLOSED) {
        throw new ConflictException('La incidencia ya está cerrada.');
      }
      await manager.update(PatientIncident, incident.id, { status });
      await manager.insert(PatientIncidentEvent, {
        incidentId: id,
        authorId: actor.id,
        status,
      });
    });
  }
}
