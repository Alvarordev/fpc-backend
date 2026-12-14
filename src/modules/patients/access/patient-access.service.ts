import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import { Agent } from '../../../database/entities/agent.entity';
import { Enrollment } from '../../../database/entities/enrollment.entity';
import { FollowUp } from '../../../database/entities/follow-up.entity';
import { FollowUpStatus } from '../../../database/entities/follow-up.enums';
import { PsychooncologyAppointment } from '../../../database/entities/psychooncology-appointment.entity';
import { UserRole } from '../../../database/entities/user-role.enum';
import { User } from '../../../database/entities/user.entity';
import { Volunteer } from '../../../database/entities/volunteer.entity';
import { Patient } from '../../../database/entities/patient.entity';

@Injectable()
export class PatientAccessService {
  constructor(
    @InjectRepository(Patient)
    private readonly patients: Repository<Patient>,
    @InjectRepository(Volunteer)
    private readonly volunteers: Repository<Volunteer>,
    @InjectRepository(PsychooncologyAppointment)
    private readonly appointments: Repository<PsychooncologyAppointment>,
    @InjectRepository(Agent)
    private readonly agents: Repository<Agent>,
    @InjectRepository(Enrollment)
    private readonly enrollments: Repository<Enrollment>,
    @InjectRepository(FollowUp)
    private readonly followUps: Repository<FollowUp>,
  ) {}

  /**
   * The agent responsible for a patient: whoever holds the follow-up of the
   * latest enrollment (in a historical load, the agent chosen there). Null when
   * the patient was never enrolled (e.g. a prospect).
   */
  async responsibleAgentFor(
    patientId: string,
  ): Promise<{ id: string; fullName: string } | null> {
    const enrollment = await this.enrollments.findOne({
      where: { patientId },
      relations: { followUp: { agent: true } },
      order: { enrolledOn: 'DESC', createdAt: 'DESC', id: 'DESC' },
    });
    const agent = enrollment?.followUp?.agent;
    return agent ? { id: agent.id, fullName: agent.fullName } : null;
  }

  /**
   * Only the responsible agent changes a patient. Another agent may only when
   * foundation handed them a pending follow-up of that patient, or when the
   * change is recorded in a follow-up of theirs. Admin and foundation always
   * may.
   */
  async canWrite(
    patientId: string,
    user: User,
    followUpIds: string[] = [],
  ): Promise<boolean> {
    if (user.role !== UserRole.AGENT) return true;
    const responsible = await this.responsibleAgentFor(patientId);
    if (!responsible) return true;
    const agent = await this.agents.findOne({ where: { userId: user.id } });
    if (!agent) return false;
    if (responsible.id === agent.id) return true;
    if (
      await this.followUps.existsBy({
        subjectPatientId: patientId,
        agentId: agent.id,
        status: In([FollowUpStatus.SCHEDULED, FollowUpStatus.OVERDUE]),
      })
    )
      return true;
    return (
      followUpIds.length > 0 &&
      this.followUps.existsBy({
        id: In(followUpIds),
        subjectPatientId: patientId,
        agentId: agent.id,
      })
    );
  }

  async assertCanWrite(
    patientIds: string[],
    user: User,
    followUpIds: string[] = [],
  ): Promise<void> {
    if (user.role !== UserRole.AGENT) return;
    for (const patientId of new Set(patientIds)) {
      if (await this.canWrite(patientId, user, followUpIds)) continue;
      const responsible = await this.responsibleAgentFor(patientId);
      throw new ForbiddenException(
        `Solo ${responsible?.fullName ?? 'el agente responsable'} puede hacer cambios en este paciente.`,
      );
    }
  }

  async assertCanRead(patientId: string, user: User): Promise<void> {
    if (!(await this.patients.existsBy({ id: patientId })))
      throw new NotFoundException('No se encontró el paciente.');
    if (user.role !== UserRole.VOLUNTEER) return;

    const volunteerId = await this.volunteerIdFor(user);
    if (
      !(await this.appointments.existsBy({
        patientId,
        volunteerId: volunteerId!,
      }))
    )
      throw new ForbiddenException('Este paciente no está asignado a ti.');
  }

  async scopeQuery<T extends ObjectLiteral>(
    query: SelectQueryBuilder<T>,
    patientIdExpression: string,
    user: User,
    parameterName = 'patientAccessVolunteerId',
  ): Promise<SelectQueryBuilder<T>> {
    if (user.role !== UserRole.VOLUNTEER) return query;

    const volunteerId = await this.volunteerIdFor(user);
    return query.andWhere(
      `EXISTS (
        SELECT 1
        FROM psychooncology_appointments access_appointment
        WHERE access_appointment.patient_id = ${patientIdExpression}
          AND access_appointment.volunteer_id = :${parameterName}
      )`,
      { [parameterName]: volunteerId },
    );
  }

  async volunteerIdFor(user: User): Promise<string | null> {
    if (user.role !== UserRole.VOLUNTEER) return null;
    const volunteer = await this.volunteers.findOne({
      where: { userId: user.id },
    });
    if (!volunteer)
      throw new BadRequestException(
        'Tu usuario no tiene perfil de voluntario.',
      );
    return volunteer.id;
  }
}
