import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { FollowUp } from '../../../database/entities/follow-up.entity';
import { Patient } from '../../../database/entities/patient.entity';
import { PatientDiagnosis } from '../../../database/entities/patient-diagnosis.entity';
import { PatientDiagnosticStatusEvent } from '../../../database/entities/patient-diagnostic-status-event.entity';
import { PatientDiagnosticStatus } from '../../../database/entities/patient-diagnostic-status.enum';
import { PatientHealthPhase } from '../../../database/entities/patient-health-phase.enum';
import {
  ONCOLOGICAL_HEALTH_SUBCATEGORIES,
  PatientHealthSubcategory,
} from '../../../database/entities/patient-health-subcategory.enum';
import { PatientRole } from '../../../database/entities/patient-role.enum';
import { User } from '../../../database/entities/user.entity';
import { CreatePatientDiagnosisDto } from '../clinical/diagnoses/dto/create-patient-diagnosis.dto';
import { PatientDiagnosesService } from '../clinical/diagnoses/patient-diagnoses.service';
import { PatientsService } from '../patients.service';
import { PatientSummaryInvalidationService } from '../../patient-summaries/patient-summary-invalidation.service';
import { PatientDiagnosticStatusEventResponseDto } from './dto/patient-diagnostic-status-event-response.dto';
import { TransitionPatientDiagnosticStatusDto } from './dto/transition-patient-diagnostic-status.dto';

@Injectable()
export class PatientDiagnosticStatusesService {
  constructor(
    @InjectRepository(PatientDiagnosticStatusEvent)
    private readonly events: Repository<PatientDiagnosticStatusEvent>,
    private readonly dataSource: DataSource,
    private readonly patients: PatientsService,
    private readonly diagnoses: PatientDiagnosesService,
    private readonly invalidations: PatientSummaryInvalidationService,
  ) {}

  async recordSearching(
    patientId: string,
    followUpId: string,
    manager: EntityManager,
    occurredAt = new Date(),
  ): Promise<PatientDiagnosticStatusEvent> {
    await this.assertFollowUp(patientId, followUpId, manager);
    const repository = manager.getRepository(PatientDiagnosticStatusEvent);
    const existing = await repository.findOne({
      where: {
        patientId,
        followUpId,
        status: PatientDiagnosticStatus.SEARCHING,
      },
    });
    if (existing) return existing;
    const event = await repository.save(
      repository.create({
        patientId,
        followUpId,
        status: PatientDiagnosticStatus.SEARCHING,
        occurredAt,
        reportedDiagnosis: null,
        diagnosisId: null,
        supportedBySepa: null,
        notes: null,
      }),
    );
    await this.invalidations.markDirty(patientId, manager);
    return event;
  }

  async findAll(
    patientId: string,
    user: User,
  ): Promise<PatientDiagnosticStatusEvent[]> {
    await this.patients.assertCanRead(patientId, user);
    return this.events.find({
      where: { patientId },
      order: { occurredAt: 'DESC', createdAt: 'DESC', id: 'DESC' },
    });
  }

  async findCurrent(
    patientId: string,
    user: User,
  ): Promise<PatientDiagnosticStatusEvent | null> {
    await this.patients.assertCanRead(patientId, user);
    return this.events.findOne({
      where: { patientId },
      order: { occurredAt: 'DESC', createdAt: 'DESC', id: 'DESC' },
    });
  }

  async transition(
    patientId: string,
    input: TransitionPatientDiagnosticStatusDto,
  ): Promise<PatientDiagnosticStatusEvent> {
    return this.dataSource.transaction(async (manager) => {
      const patient = await manager
        .getRepository(Patient)
        .createQueryBuilder('patient')
        .setLock('pessimistic_write')
        .where('patient.id = :patientId', { patientId })
        .getOne();
      if (!patient) throw new NotFoundException('No se encontró el paciente.');
      if (patient.role !== PatientRole.PATIENT)
        throw new ConflictException(
          'Solo un paciente puede cambiar de estado diagnóstico.',
        );
      await this.assertFollowUp(patientId, input.followUpId, manager);

      const events = manager.getRepository(PatientDiagnosticStatusEvent);
      const current = await events.findOne({
        where: { patientId },
        order: { occurredAt: 'DESC', createdAt: 'DESC', id: 'DESC' },
      });
      if (!current)
        throw new ConflictException(
          'Todavía no se inició la búsqueda diagnóstica.',
        );

      if (
        input.status !== PatientDiagnosticStatus.CONFIRMED &&
        input.status !== PatientDiagnosticStatus.RULED_OUT &&
        input.status !== PatientDiagnosticStatus.SUSPECTED
      )
        throw new BadRequestException(
          'El estado diagnóstico solo puede ser confirmado, descartado o descarte parcial.',
        );
      if (
        input.status === PatientDiagnosticStatus.CONFIRMED &&
        !input.diagnosis
      )
        throw new BadRequestException(
          'Para confirmar el diagnóstico, registra el diagnóstico formal.',
        );
      if (input.status !== PatientDiagnosticStatus.CONFIRMED && input.diagnosis)
        throw new BadRequestException(
          'Si el diagnóstico se descartó, no registres un diagnóstico formal.',
        );
      const suspectedDiagnosis = input.suspectedDiagnosis?.trim() || null;
      if (
        input.status === PatientDiagnosticStatus.SUSPECTED &&
        !suspectedDiagnosis
      )
        throw new BadRequestException(
          'Para un descarte parcial, indica el posible diagnóstico.',
        );
      if (
        input.status !== PatientDiagnosticStatus.SUSPECTED &&
        suspectedDiagnosis
      )
        throw new BadRequestException(
          'El posible diagnóstico solo se registra en un descarte parcial.',
        );

      const phaseHistoryOptions = input.occurredAt
        ? { changedAt: new Date(input.occurredAt) }
        : {};
      let diagnosisId: string | null = null;
      if (input.status === PatientDiagnosticStatus.CONFIRMED) {
        const diagnosisRepository = manager.getRepository(PatientDiagnosis);
        const currentDiagnosis = current.diagnosisId
          ? await diagnosisRepository.findOne({
              where: {
                id: current.diagnosisId,
                patientId,
                isCurrent: true,
              },
            })
          : null;
        if (currentDiagnosis) diagnosisId = currentDiagnosis.id;
        else {
          const diagnosis = await this.diagnoses.create(
            patientId,
            {
              ...(input.diagnosis as CreatePatientDiagnosisDto),
              followUpId: input.followUpId,
            },
            manager,
          );
          diagnosisId = diagnosis.id;
        }
        const healthSubcategory = this.confirmedHealthSubcategory(
          input.healthSubcategory,
        );
        await this.patients.upsertDetails(
          patientId,
          {
            healthPhase: PatientHealthPhase.CANCER_DIAGNOSIS,
            healthSubcategory,
          },
          manager,
          phaseHistoryOptions,
        );
      } else {
        if (
          current.status === PatientDiagnosticStatus.CONFIRMED &&
          current.diagnosisId
        )
          await manager.getRepository(PatientDiagnosis).update(
            {
              id: current.diagnosisId,
              patientId,
              isCurrent: true,
            },
            { isCurrent: false },
          );
        const suspected = input.status === PatientDiagnosticStatus.SUSPECTED;
        await this.patients.upsertDetails(
          patientId,
          {
            healthPhase: suspected
              ? PatientHealthPhase.SIGNS_AND_SYMPTOMS
              : PatientHealthPhase.ANNUAL_CHECKUP,
            healthSubcategory: suspected
              ? PatientHealthSubcategory.SIGNS_AND_SYMPTOMS_PATIENT
              : PatientHealthSubcategory.CANCER_RULED_OUT,
          },
          manager,
          phaseHistoryOptions,
        );
      }

      const event = await events.save(
        events.create({
          patientId,
          followUpId: input.followUpId,
          status: input.status,
          occurredAt: input.occurredAt
            ? new Date(input.occurredAt)
            : new Date(),
          reportedDiagnosis: input.diagnosis?.diagnosis ?? suspectedDiagnosis,
          diagnosisId,
          supportedBySepa: input.supportedBySepa ?? null,
          notes: input.notes ?? null,
          factDate: input.factDate ?? input.diagnosis?.diagnosisDate ?? null,
        }),
      );
      await this.invalidations.markDirty(patientId, manager);
      return event;
    });
  }

  async responseForCurrent(
    patientId: string,
    user: User,
  ): Promise<PatientDiagnosticStatusEventResponseDto | null> {
    const event = await this.findCurrent(patientId, user);
    if (!event) return null;

    const searchingEvent = await this.events.findOne({
      where: {
        patientId,
        status: PatientDiagnosticStatus.SEARCHING,
      },
      order: { occurredAt: 'ASC', createdAt: 'ASC', id: 'ASC' },
    });
    const searchStartedAt = searchingEvent?.occurredAt ?? null;
    const endAt =
      event.status === PatientDiagnosticStatus.SEARCHING ||
      event.status === PatientDiagnosticStatus.SUSPECTED
        ? new Date()
        : event.occurredAt;
    const elapsedMilliseconds = searchStartedAt
      ? endAt.getTime() - searchStartedAt.getTime()
      : null;

    return PatientDiagnosticStatusEventResponseDto.from(event, {
      searchStartedAt,
      searchDurationMinutes:
        elapsedMilliseconds === null || elapsedMilliseconds < 0
          ? null
          : Math.round(elapsedMilliseconds / 60000),
    });
  }

  private confirmedHealthSubcategory(
    value: PatientHealthSubcategory | undefined,
  ): PatientHealthSubcategory {
    const subcategory = value ?? PatientHealthSubcategory.ACTIVE_TREATMENT;
    if (
      !ONCOLOGICAL_HEALTH_SUBCATEGORIES.some((item) => item === subcategory)
    ) {
      throw new BadRequestException(
        'Para confirmar el diagnóstico, elige una subcategoría oncológica.',
      );
    }
    return subcategory;
  }

  private async assertFollowUp(
    patientId: string,
    followUpId: string,
    manager: EntityManager,
  ): Promise<void> {
    const exists = await manager.getRepository(FollowUp).existsBy({
      id: followUpId,
      subjectPatientId: patientId,
    });
    if (!exists) throw new NotFoundException('No se encontró el seguimiento.');
  }
}
