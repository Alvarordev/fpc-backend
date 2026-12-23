import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FollowUp } from '../../../database/entities/follow-up.entity';
import { FollowUpStatus } from '../../../database/entities/follow-up.enums';
import { User } from '../../../database/entities/user.entity';
import {
  optionalStep,
  runInAmbientTransaction,
} from '../../../shared/database/ambient-transaction';
import { PatientIncidentsService } from '../../patient-incidents/patient-incidents.service';
import { AlertsService } from '../../alerts/alerts.service';
import { ReenrollmentsService } from '../../enrollments/reenrollments.service';
import { PatientAccessService } from '../../patients/access/patient-access.service';
import { PatientAddressesService } from '../../patients/addresses/patient-addresses.service';
import { PatientDiagnosesService } from '../../patients/clinical/diagnoses/patient-diagnoses.service';
import { PatientHealthBackgroundAssessmentsService } from '../../patients/clinical/health-background/patient-health-background-assessments.service';
import { PatientInsuranceService } from '../../patients/clinical/insurance/patient-insurance.service';
import { PatientNonOncologicalFollowUpsService } from '../../patients/clinical/non-oncological-follow-up/patient-non-oncological-follow-ups.service';
import { PatientSisAffiliationService } from '../../patients/clinical/sis-affiliation/patient-sis-affiliation.service';
import { PatientTreatmentsService } from '../../patients/clinical/treatments/patient-treatments.service';
import { PatientDiagnosticStatusesService } from '../../patients/diagnostic-status/patient-diagnostic-statuses.service';
import { PatientsService } from '../../patients/patients.service';
import { PatientSocialNotesService } from '../../patients/social-notes/patient-social-notes.service';
import { PatientSocialReferralsService } from '../../patients/social-referrals/patient-social-referrals.service';
import { PatientSymptomReportsService } from '../../patients/symptom-reports/patient-symptom-reports.service';
import { PsychooncologyAppointmentsService } from '../../psychooncology-appointments/psychooncology-appointments.service';
import { FollowUpsService } from '../follow-ups.service';
import {
  CompleteFollowUpDto,
  CompleteFollowUpResponseDto,
  CompleteFollowUpWarningDto,
} from './dto/complete-follow-up.dto';

function failureMessage(error: unknown): string {
  if (error instanceof HttpException) {
    const body = error.getResponse();
    if (typeof body === 'string') return body;
    const message = (body as { message?: unknown }).message;
    if (Array.isArray(message)) return message.join(' ');
    if (typeof message === 'string') return message;
  }
  return error instanceof Error ? error.message : 'Error desconocido.';
}

@Injectable()
export class FollowUpCompletionService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly followUps: FollowUpsService,
    private readonly access: PatientAccessService,
    private readonly patients: PatientsService,
    private readonly diagnoses: PatientDiagnosesService,
    private readonly treatments: PatientTreatmentsService,
    private readonly socialReferrals: PatientSocialReferralsService,
    private readonly socialNotes: PatientSocialNotesService,
    private readonly symptomReports: PatientSymptomReportsService,
    private readonly diagnosticStatuses: PatientDiagnosticStatusesService,
    private readonly nonOncological: PatientNonOncologicalFollowUpsService,
    private readonly insurance: PatientInsuranceService,
    private readonly sisAffiliation: PatientSisAffiliationService,
    private readonly healthBackground: PatientHealthBackgroundAssessmentsService,
    private readonly addresses: PatientAddressesService,
    private readonly alerts: AlertsService,
    private readonly psychooncology: PsychooncologyAppointmentsService,
    private readonly reenrollments: ReenrollmentsService,
    private readonly patientIncidents: PatientIncidentsService,
  ) {}

  async complete(
    followUpId: string,
    input: CompleteFollowUpDto,
    user: User,
  ): Promise<CompleteFollowUpResponseDto> {
    return runInAmbientTransaction(this.dataSource, async (manager) => {
      const followUp = await manager.findOne(FollowUp, {
        where: { id: followUpId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!followUp)
        throw new NotFoundException('No se encontró el seguimiento.');
      const patientId = followUp.subjectPatientId;
      await this.access.assertCanWrite([patientId], user, [followUpId]);
      if (followUp.status === FollowUpStatus.COMPLETED)
        throw new ConflictException('Este seguimiento ya fue completado.');
      if (followUp.status === FollowUpStatus.CANCELLED)
        throw new ConflictException('Este seguimiento fue cancelado.');
      const linked = { followUpId };
      const warnings: CompleteFollowUpWarningDto[] = [];

      if (input.details && Object.keys(input.details).length > 0)
        await this.patients.upsertDetails(patientId, input.details, manager, {
          followUpId,
        });

      for (const correction of input.diagnosisCorrections ?? [])
        await this.diagnoses.update(patientId, correction.diagnosisId, {
          ...correction.data,
          ...linked,
        });

      const createdDiagnoses = new Map<string, string>();
      for (const item of input.diagnoses ?? []) {
        const created = await this.diagnoses.create(patientId, {
          ...item.data,
          ...linked,
        });
        createdDiagnoses.set(item.draftId, created.id);
      }

      for (const item of input.treatments ?? []) {
        const diagnosisId =
          item.diagnosisId ??
          (item.diagnosisDraftId
            ? createdDiagnoses.get(item.diagnosisDraftId)
            : undefined);
        if (!diagnosisId)
          throw new BadRequestException(
            'Un tratamiento apunta a un diagnóstico que no está en el seguimiento.',
          );
        await this.treatments.create(patientId, {
          ...item.data,
          diagnosisId,
          ...linked,
        });
      }

      for (const referral of input.socialReferrals ?? [])
        await this.socialReferrals.create(
          patientId,
          { ...referral, ...linked },
          user.id,
        );
      for (const update of input.socialReferralUpdates ?? [])
        await this.socialReferrals.addUpdate(
          patientId,
          update.referralId,
          { ...update.data, ...linked },
          user.id,
        );

      for (const note of input.socialNotes ?? [])
        await this.socialNotes.create(
          patientId,
          { ...note, ...linked },
          user.id,
        );

      if (input.symptomReport)
        await this.symptomReports.create(patientId, {
          ...input.symptomReport,
          ...linked,
        });

      let diagnosticStatusEventId: string | undefined;
      if (input.diagnosticStatus) {
        const event = await this.diagnosticStatuses.transition(patientId, {
          ...input.diagnosticStatus,
          ...linked,
        });
        diagnosticStatusEventId = event.id;
      }

      if (input.nonOncologicalFollowUp)
        await this.nonOncological.create(patientId, {
          ...input.nonOncologicalFollowUp,
          diagnosticStatusEventId:
            input.nonOncologicalFollowUp.diagnosticStatusEventId ??
            diagnosticStatusEventId,
          ...linked,
        });
      if (input.nonOncologicalFollowUpUpdate)
        await this.nonOncological.update(
          patientId,
          input.nonOncologicalFollowUpUpdate.id,
          input.nonOncologicalFollowUpUpdate.data,
        );

      if (input.insurance)
        await this.insurance.create(patientId, {
          ...input.insurance,
          ...linked,
        });
      if (input.sisAffiliation)
        await this.sisAffiliation.create(patientId, {
          ...input.sisAffiliation,
          ...linked,
        });
      if (input.healthBackground)
        await this.healthBackground.create(patientId, {
          ...input.healthBackground,
          ...linked,
        });
      for (const address of input.addresses ?? [])
        await this.addresses.create(patientId, { ...address, ...linked });

      if (input.patientIncident)
        await this.patientIncidents.createFromFollowUp(
          manager,
          followUp,
          input.patientIncident,
          user,
        );
      if (input.patientIncidentComment)
        await this.patientIncidents.commentFromFollowUp(
          manager,
          followUp,
          input.patientIncidentComment,
          user,
        );

      if (input.alert)
        await this.alerts.create(
          {
            ...input.alert,
            ...linked,
            subjectPatientId: patientId,
          },
          user,
        );

      if (input.psychooncologyAppointment) {
        const appointment = input.psychooncologyAppointment;
        const result = await optionalStep(manager, 'psychooncology', () =>
          this.psychooncology.create(appointment),
        );
        if (!result.ok)
          warnings.push({
            step: 'PSYCHOONCOLOGY_APPOINTMENT',
            message: failureMessage(result.error),
          });
      }

      if (input.nextFollowUp)
        await this.followUps.scheduleNext(
          followUpId,
          { ...input.nextFollowUp, subjectPatientId: patientId },
          user.id,
          user.role,
        );

      let reminderIndex = 0;
      for (const reminder of input.reminders ?? []) {
        reminderIndex += 1;
        const result = await optionalStep(
          manager,
          `reminder_${reminderIndex}`,
          () => this.followUps.createReminder(followUpId, reminder, user),
        );
        if (!result.ok)
          warnings.push({
            step: 'REMINDER',
            message: failureMessage(result.error),
          });
      }

      if (input.reenrollment)
        await this.reenrollments.create(followUpId, input.reenrollment, user);

      await this.followUps.update(
        followUpId,
        {
          status: FollowUpStatus.COMPLETED,
          completedAt: input.completedAt ?? new Date().toISOString(),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.interlocutorId
            ? { interlocutorId: input.interlocutorId }
            : {}),
        },
        user.id,
        user.role,
      );
      await this.followUps.addAttempt(followUpId, input.attempt, user);

      return { followUpId, warnings };
    });
  }
}
