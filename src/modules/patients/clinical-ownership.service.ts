import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { MedicalAppointmentStatus } from '../../database/entities/medical-appointment-status.enum';
import { MedicalConsultationStatus } from '../../database/entities/medical-consultation-status.enum';
import { PatientDiagnosisMode } from '../../database/entities/patient-diagnosis-mode.enum';
import { PatientDiagnosticStatus } from '../../database/entities/patient-diagnostic-status.enum';
import { PatientDiagnosticStatusEvent } from '../../database/entities/patient-diagnostic-status-event.entity';
import { PatientHealthPhase } from '../../database/entities/patient-health-phase.enum';
import { PatientHealthSubcategory } from '../../database/entities/patient-health-subcategory.enum';
import { PatientsService } from './patients.service';
import { CatalogValueService } from '../catalogs/catalog-value.service';
import { PatientDiagnosesService } from './clinical/diagnoses/patient-diagnoses.service';
import { PatientMedicalAppointmentsService } from './clinical/medical-appointments/patient-medical-appointments.service';
import { PatientNonOncologicalFollowUpsService } from './clinical/non-oncological-follow-up/patient-non-oncological-follow-ups.service';
import { PatientTreatmentsService } from './clinical/treatments/patient-treatments.service';
import { Reminder } from '../../database/entities/reminder.entity';
import { CreatePatientSymptomReportDto } from './symptom-reports/dto/create-patient-symptom-report.dto';

export type SymptomFanOutOptions = {
  skipAppointment?: boolean;
  historical?: boolean;
  historicalLoadedById?: string;
  /** Cuándo ocurrió el reporte; en la carga histórica, la fecha real. */
  occurredAt?: Date;
};

@Injectable()
export class ClinicalOwnershipService {
  constructor(
    private readonly catalogValues: CatalogValueService,
    private readonly patients: PatientsService,
    private readonly appointments: PatientMedicalAppointmentsService,
    private readonly diagnoses: PatientDiagnosesService,
    private readonly treatments: PatientTreatmentsService,
    private readonly nonOncological: PatientNonOncologicalFollowUpsService,
  ) {}

  stripOwnershipFields(
    input: CreatePatientSymptomReportDto,
  ): CreatePatientSymptomReportDto {
    // Sin diagnóstico recibido el tratamiento informado no tiene otra entidad
    // dueña (diagnóstico/tratamiento o seguimiento no oncológico), así que se
    // conserva en el reporte de síntomas para no perder la respuesta.
    const treatmentHasOwner =
      input.hasReceivedDiagnosis === true &&
      Boolean(
        input.nonOncologicalDiagnosis?.trim() ||
        input.reportedDiagnosis?.trim(),
      );
    const treatmentFields = treatmentHasOwner
      ? {
          reportedTreatment: undefined,
          reportedTreatmentFrequency: undefined,
          isReceivingReportedTreatment: undefined,
          notReceivingTreatmentReason: undefined,
        }
      : {};
    return {
      ...input,
      healthCenterId: undefined,
      specialty: undefined,
      firstConsultationDate: undefined,
      nextConsultationDate: undefined,
      nextConsultationSpecialty: undefined,
      nextConsultationNote: undefined,
      hasReferral: undefined,
      referredHealthCenterId: undefined,
      referralNotProvidedReason: undefined,
      isAwaitingDiagnosis: undefined,
      hasReceivedDiagnosis: undefined,
      reportedDiagnosis: undefined,
      nonOncologicalDiagnosis: undefined,
      suspectedDiagnosis: undefined,
      nonOncologicalDiagnosisDate: undefined,
      suspectedDiagnosisDate: undefined,
      ...treatmentFields,
    };
  }

  async fanOutFromSymptomReport(
    patientId: string,
    followUpId: string,
    enrollmentId: string | null,
    input: CreatePatientSymptomReportDto,
    manager: EntityManager,
    options: SymptomFanOutOptions = {},
  ): Promise<void> {
    if (!options.skipAppointment) {
      await this.deriveAppointment(
        patientId,
        followUpId,
        input,
        manager,
        options,
      );
    }
    await this.deriveDiagnosisAndTreatment(
      patientId,
      followUpId,
      enrollmentId,
      input,
      manager,
      options.occurredAt ?? new Date(),
    );
  }

  private shouldCreateAppointment(
    input: CreatePatientSymptomReportDto,
  ): boolean {
    if (input.hasMedicalConsultation === true) return true;
    return (
      input.consultationStatus === MedicalConsultationStatus.SCHEDULED ||
      input.consultationStatus === MedicalConsultationStatus.ATTENDED
    );
  }

  private async deriveAppointment(
    patientId: string,
    followUpId: string,
    input: CreatePatientSymptomReportDto,
    manager: EntityManager,
    options: SymptomFanOutOptions,
  ): Promise<void> {
    if (!this.shouldCreateAppointment(input)) return;
    if (!input.specialty || !input.healthCenterId) return;

    const attended =
      input.hasMedicalConsultation === true ||
      input.consultationStatus === MedicalConsultationStatus.ATTENDED;
    await this.appointments.create(
      patientId,
      {
        followUpId,
        specialty: input.specialty,
        healthCenterId: input.healthCenterId,
        appointmentDate: input.firstConsultationDate,
        nextAppointmentDate: input.nextConsultationDate,
        nextAppointmentSpecialty: input.nextConsultationSpecialty,
        hasReferralSheet: input.hasReferral,
        referredHealthCenterId: input.referredHealthCenterId,
        referralNotProvidedReason: input.referralNotProvidedReason,
        isFirstConsultation: attended,
        status: attended
          ? MedicalAppointmentStatus.COMPLETED
          : MedicalAppointmentStatus.SCHEDULED,
      },
      manager,
      // La carga histórica no notifica a n8n: la cita ya pasó.
      !attended && !options.historical,
    );
    await this.deriveUpcomingReminder(
      patientId,
      followUpId,
      input,
      manager,
      options,
    );
  }

  private async deriveUpcomingReminder(
    patientId: string,
    followUpId: string,
    input: CreatePatientSymptomReportDto,
    manager: EntityManager,
    options: SymptomFanOutOptions,
  ): Promise<void> {
    if (options.historical) return;
    const nextDate = input.nextConsultationDate?.trim();
    const nextSpecialty = input.nextConsultationSpecialty?.trim();
    if (!nextDate || !nextSpecialty) return;

    const scheduled = await this.appointments.create(
      patientId,
      {
        followUpId,
        specialty: nextSpecialty,
        healthCenterId: input.referredHealthCenterId ?? input.healthCenterId,
        appointmentDate: nextDate,
        isFirstConsultation: false,
        status: MedicalAppointmentStatus.SCHEDULED,
      },
      manager,
      true,
    );

    // create() attaches the reminder of a future appointment.
    const note = input.nextConsultationNote?.trim();
    if (note && scheduled.reminderId)
      await manager
        .getRepository(Reminder)
        .update({ id: scheduled.reminderId }, { description: note });
  }

  private async deriveDiagnosisAndTreatment(
    patientId: string,
    followUpId: string,
    enrollmentId: string | null,
    input: CreatePatientSymptomReportDto,
    manager: EntityManager,
    occurredAt: Date,
  ): Promise<void> {
    if (input.hasReceivedDiagnosis !== true) return;
    const suspected = input.suspectedDiagnosis?.trim();
    const nonOncological = input.nonOncologicalDiagnosis?.trim();
    const reported = input.reportedDiagnosis?.trim();
    if (!suspected && !nonOncological && !reported) return;

    const oncological =
      !suspected && !nonOncological && reported
        ? await this.catalogValues.tryResolve('cancer_diagnosis', reported, {
            manager,
          })
        : null;
    const events = manager.getRepository(PatientDiagnosticStatusEvent);

    if (oncological) {
      const diagnosis = await this.diagnoses.create(
        patientId,
        {
          followUpId,
          diagnosis: oncological.code,
          diagnosisOther: oncological.other ?? undefined,
          mode: PatientDiagnosisMode.PARALLEL,
          healthCenterId: input.healthCenterId,
          diagnosisSpecialty: input.specialty,
        },
        manager,
      );
      await events.save(
        events.create({
          patientId,
          followUpId,
          status: PatientDiagnosticStatus.CONFIRMED,
          occurredAt,
          reportedDiagnosis: oncological.code,
          diagnosisId: diagnosis.id,
        }),
      );
      if (
        input.isReceivingReportedTreatment === true &&
        input.reportedTreatment
      ) {
        const treatmentType = await this.catalogValues.tryResolve(
          'treatment_type',
          input.reportedTreatment,
          { manager },
        );
        await this.treatments.create(
          patientId,
          {
            followUpId,
            diagnosisId: diagnosis.id,
            treatmentType: treatmentType?.code ?? 'OTRO',
            treatmentTypeOther: treatmentType
              ? (treatmentType.other ?? undefined)
              : input.reportedTreatment,
            treatmentFrequency: input.reportedTreatmentFrequency,
          },
          manager,
        );
      }
      return;
    }

    const diagnosis = nonOncological || (suspected ? undefined : reported);
    const event = await events.save(
      events.create({
        patientId,
        followUpId,
        status: suspected
          ? PatientDiagnosticStatus.SUSPECTED
          : PatientDiagnosticStatus.RULED_OUT,
        occurredAt,
        reportedDiagnosis: suspected ?? diagnosis,
        diagnosisId: null,
        factDate:
          (suspected
            ? input.suspectedDiagnosisDate
            : input.nonOncologicalDiagnosisDate) ?? null,
      }),
    );
    if (nonOncological && !suspected) {
      await this.patients.upsertDetails(
        patientId,
        {
          healthPhase: PatientHealthPhase.ANNUAL_CHECKUP,
          healthSubcategory: PatientHealthSubcategory.CANCER_RULED_OUT,
        },
        manager,
        { changedAt: occurredAt },
      );
    }
    if (!diagnosis) return;
    await this.nonOncological.create(
      patientId,
      {
        followUpId,
        enrollmentId,
        diagnosticStatusEventId: event.id,
        diagnosis,
        occurredOn: nonOncological
          ? (input.nonOncologicalDiagnosisDate ?? undefined)
          : undefined,
        receivesTreatment: input.isReceivingReportedTreatment ?? null,
        treatmentName:
          input.isReceivingReportedTreatment === true
            ? input.reportedTreatment
            : null,
        treatmentFrequency:
          input.isReceivingReportedTreatment === true
            ? input.reportedTreatmentFrequency
            : null,
      },
      manager,
    );
  }
}
