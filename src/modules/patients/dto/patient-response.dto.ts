import { Companion } from '../../../database/entities/companion.entity';
import {
  PatientSepaWorkshopResponse,
  SepaSupportGroup,
  SepaWhatsAppChannel,
} from '../../../database/entities/patient-sepa-workshop-response.entity';
import { SepaWorkshopResponseDto } from './sepa-workshop-response.dto';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PatientSummaryStatus } from '../../../database/entities/patient-summary.entity';
import { FollowUp } from '../../../database/entities/follow-up.entity';
import { PatientDiagnosis } from '../../../database/entities/patient-diagnosis.entity';
import { PatientInsurance } from '../../../database/entities/patient-insurance.entity';
import { PatientMedicalAppointment } from '../../../database/entities/patient-medical-appointment.entity';
import { PatientSisAffiliation } from '../../../database/entities/patient-sis-affiliation.entity';
import { PatientSymptomReport } from '../../../database/entities/patient-symptom-report.entity';
import { PatientTreatment } from '../../../database/entities/patient-treatment.entity';
import { PatientHealthBackgroundAssessment } from '../../../database/entities/patient-health-background-assessment.entity';
import { PatientDiagnosisResponseDto } from '../clinical/diagnoses/dto/patient-diagnosis-response.dto';
import { PatientInsuranceResponseDto } from '../clinical/insurance/dto/patient-insurance-response.dto';
import { PatientMedicalAppointmentResponseDto } from '../clinical/medical-appointments/dto/patient-medical-appointment-response.dto';
import { PatientSisAffiliationResponseDto } from '../clinical/sis-affiliation/dto/patient-sis-affiliation-response.dto';
import { PatientTreatmentResponseDto } from '../clinical/treatments/dto/patient-treatment-response.dto';
import { PatientSymptomReportResponseDto } from '../symptom-reports/dto/patient-symptom-report-response.dto';
import { PatientHealthBackgroundAssessmentResponseDto } from '../clinical/health-background/dto/patient-health-background-assessment-response.dto';
import { CompanionPatient } from '../../../database/entities/companion-patient.entity';
import { DeactivationReason } from '../../../database/entities/deactivation-reason.enum';
import { PatientActivityStatus } from '../../../database/entities/patient-activity-status.enum';
import { PatientDetails } from '../../../database/entities/patient-details.entity';
import { PatientHealthPhaseHistory } from '../../../database/entities/patient-health-phase-history.entity';
import { PatientRole } from '../../../database/entities/patient-role.enum';
import { PatientStatus } from '../../../database/entities/patient-status.enum';
import { Patient } from '../../../database/entities/patient.entity';
import { DurationResponseDto } from '../../../shared/duration/duration-response.dto';
import { CompanionContactRole } from '../../../database/entities/companion-contact-role.enum';
import { PatientPsychooncologySupportAssessment } from '../../../database/entities/patient-psychooncology-support-assessment.entity';
import { PatientPsychooncologySupportAssessmentResponseDto } from '../clinical/psychooncology-support/dto/patient-psychooncology-support-assessment-response.dto';
import { PatientNonOncologicalFollowUp } from '../../../database/entities/patient-non-oncological-follow-up.entity';
import { PatientNonOncologicalFollowUpResponseDto } from '../clinical/non-oncological-follow-up/dto/patient-non-oncological-follow-up-response.dto';
import { IdentityDocumentType } from '../../../database/entities/identity-document-type.enum';

export class PatientHealthPhaseHistoryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  healthPhase!: string;

  @ApiProperty({ format: 'date-time' })
  changedAt!: string;

  static from(
    history: PatientHealthPhaseHistory,
  ): PatientHealthPhaseHistoryResponseDto {
    return {
      id: history.id,
      healthPhase: history.healthPhase,
      changedAt: history.changedAt.toISOString(),
    };
  }
}

export class PatientDetailsResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  patientId!: string;

  @ApiProperty({ nullable: true })
  healthPhase!: string | null;

  @ApiProperty({ nullable: true })
  healthSubcategory!: string | null;

  @ApiProperty({ nullable: true })
  birthDepartment!: string | null;

  @ApiProperty({ nullable: true })
  birthCountry!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  primaryHealthCenterId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  primaryHealthCenterName?: string | null;

  @ApiProperty({ type: DurationResponseDto, nullable: true })
  travelTimeToHospital!: DurationResponseDto | null;

  @ApiProperty({ nullable: true })
  emergencyContactName!: string | null;

  @ApiProperty({ nullable: true })
  emergencyContactPhone!: string | null;

  @ApiProperty({ nullable: true })
  zoneType!: string | null;

  @ApiProperty({ nullable: true })
  emergencyContactGender!: string | null;

  @ApiProperty({ nullable: true })
  educationLevel!: string | null;

  @ApiProperty({ nullable: true })
  nativeLanguage!: string | null;

  @ApiProperty({ type: Boolean, nullable: true })
  hasChildren!: boolean | null;

  @ApiProperty({ type: Number, nullable: true })
  childrenCount!: number | null;

  @ApiProperty()
  requiresTranslation!: boolean;

  @ApiProperty({ nullable: true })
  referredToSocialWorker!: boolean | null;

  @ApiProperty({ nullable: true })
  evidenceOfDomesticViolence!: boolean | null;

  @ApiProperty({ nullable: true })
  usesWoodStove!: boolean | null;

  @ApiProperty({ nullable: true })
  isWorking!: boolean | null;

  @ApiProperty({ nullable: true })
  receivesFinancialSupport!: boolean | null;

  @ApiProperty({ nullable: true })
  hasConadisCard!: boolean | null;

  @ApiProperty({ nullable: true })
  knowsAboutFissal!: boolean | null;

  @ApiProperty({ nullable: true })
  transportationViaSepa!: boolean | null;

  @ApiProperty({ nullable: true })
  transportationSepaProvider!: string | null;

  @ApiProperty({ nullable: true })
  transportationSepaProviderOther!: string | null;

  @ApiProperty({ nullable: true })
  shelterViaSepa!: boolean | null;

  @ApiProperty({ nullable: true })
  shelterSepaProvider!: string | null;

  @ApiProperty({ nullable: true })
  shelterSepaProviderOther!: string | null;

  @ApiProperty({ nullable: true })
  attendedEducationalTalk!: boolean | null;

  @ApiProperty({ format: 'date', nullable: true })
  attendedEducationalTalkAt!: string | null;

  @ApiProperty({ type: Boolean, nullable: true })
  receivedNutritionGuide!: boolean | null;

  @ApiProperty({ type: Boolean, nullable: true })
  receivedNutritionCounseling!: boolean | null;

  @ApiProperty({ enum: SepaSupportGroup, isArray: true, nullable: true })
  sepaSupportGroups!: SepaSupportGroup[] | null;

  @ApiProperty({ enum: SepaWhatsAppChannel, isArray: true, nullable: true })
  sepaWhatsAppChannels!: SepaWhatsAppChannel[] | null;

  @ApiProperty({ type: Boolean, nullable: true })
  attendedSepaPrevenimosActivity!: boolean | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;

  @ApiProperty({ type: PatientHealthPhaseHistoryResponseDto, isArray: true })
  healthPhaseHistory!: PatientHealthPhaseHistoryResponseDto[];

  static from(
    details: PatientDetails,
    healthPhaseHistory?: PatientHealthPhaseHistory[],
  ): PatientDetailsResponseDto {
    const history =
      healthPhaseHistory ??
      (
        details as PatientDetails & {
          healthPhaseHistory?: PatientHealthPhaseHistory[];
        }
      ).healthPhaseHistory ??
      [];

    return {
      id: details.id,
      patientId: details.patientId,
      healthPhase: details.healthPhase,
      healthSubcategory: details.healthSubcategory,
      birthDepartment: details.birthDepartment,
      birthCountry: details.birthCountry,
      primaryHealthCenterId: details.primaryHealthCenterId,
      primaryHealthCenterName: details.primaryHealthCenter?.name ?? null,
      travelTimeToHospital: DurationResponseDto.from(
        details.travelTimeToHospital,
      ),
      emergencyContactName: details.emergencyContactName,
      emergencyContactPhone: details.emergencyContactPhone,
      zoneType: details.zoneType,
      emergencyContactGender: details.emergencyContactGender,
      educationLevel: details.educationLevel,
      nativeLanguage: details.nativeLanguage,
      hasChildren:
        details.childrenCount == null
          ? details.hasChildrenWithoutCount
            ? true
            : null
          : details.childrenCount > 0,
      childrenCount: details.childrenCount,
      requiresTranslation: details.requiresTranslation,
      referredToSocialWorker: details.referredToSocialWorker,
      evidenceOfDomesticViolence: details.evidenceOfDomesticViolence,
      usesWoodStove: details.usesWoodStove,
      isWorking: details.isWorking,
      receivesFinancialSupport: details.receivesFinancialSupport,
      hasConadisCard: details.hasConadisCard,
      knowsAboutFissal: details.knowsAboutFissal,
      transportationViaSepa: details.transportationViaSepa,
      transportationSepaProvider: details.transportationSepaProvider,
      transportationSepaProviderOther: details.transportationSepaProviderOther,
      shelterViaSepa: details.shelterViaSepa,
      shelterSepaProvider: details.shelterSepaProvider,
      shelterSepaProviderOther: details.shelterSepaProviderOther,
      attendedEducationalTalk: details.attendedEducationalTalk,
      attendedEducationalTalkAt: details.attendedEducationalTalkAt,
      receivedNutritionGuide: details.receivedNutritionGuide,
      receivedNutritionCounseling: details.receivedNutritionCounseling,
      sepaSupportGroups: details.sepaSupportGroups,
      sepaWhatsAppChannels: details.sepaWhatsAppChannels,
      attendedSepaPrevenimosActivity: details.attendedSepaPrevenimosActivity,
      createdAt: details.createdAt.toISOString(),
      updatedAt: details.updatedAt.toISOString(),
      healthPhaseHistory: history.map((history) =>
        PatientHealthPhaseHistoryResponseDto.from(history),
      ),
    };
  }
}

export class PatientResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ format: 'email', nullable: true })
  email!: string | null;

  @ApiProperty({ nullable: true })
  dni!: string | null;

  @ApiProperty({ enum: IdentityDocumentType, nullable: true })
  documentType!: IdentityDocumentType | null;

  @ApiProperty({ format: 'date', nullable: true })
  birthDate!: string | null;

  @ApiProperty({ nullable: true })
  gender!: string | null;

  @ApiProperty({ nullable: true })
  primaryPhone!: string | null;

  @ApiProperty({ nullable: true })
  secondaryPhone!: string | null;

  @ApiProperty()
  hasWhatsapp!: boolean;

  @ApiProperty({ enum: PatientRole })
  role!: PatientRole;

  @ApiProperty({ enum: PatientStatus })
  status!: PatientStatus;

  @ApiProperty({ enum: PatientActivityStatus })
  activityStatus!: PatientActivityStatus;

  @ApiProperty({ enum: DeactivationReason, nullable: true })
  deactivationReason!: DeactivationReason | null;

  @ApiProperty({ nullable: true })
  deactivationReasonDetail!: string | null;

  @ApiProperty({ format: 'date-time', nullable: true })
  deactivatedAt!: string | null;

  @ApiProperty({ format: 'date', nullable: true })
  deceasedAt!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;

  static from(patient: Patient): PatientResponseDto {
    return {
      id: patient.id,
      fullName: patient.fullName,
      email: patient.email,
      dni: patient.dni,
      documentType: patient.documentType,
      birthDate: patient.birthDate,
      gender: patient.gender,
      primaryPhone: patient.primaryPhone,
      secondaryPhone: patient.secondaryPhone,
      hasWhatsapp: patient.hasWhatsapp,
      role: patient.role,
      status: patient.status,
      activityStatus: patient.activityStatus,
      deactivationReason: patient.deactivationReason,
      deactivationReasonDetail: patient.deactivationReasonDetail,
      deactivatedAt: patient.deactivatedAt?.toISOString() ?? null,
      deceasedAt: patient.deceasedAt,
      createdAt: patient.createdAt.toISOString(),
      updatedAt: patient.updatedAt.toISOString(),
    };
  }
}

export class PatientDetailsWithSummaryResponseDto extends PatientResponseDto {
  @ApiProperty({ type: PatientDetailsResponseDto, nullable: true })
  details!: PatientDetailsResponseDto | null;

  @ApiProperty({ nullable: true })
  summary!: string | null;

  @ApiProperty({ type: PatientDiagnosisResponseDto, isArray: true })
  diagnoses!: PatientDiagnosisResponseDto[];

  @ApiProperty({ type: PatientTreatmentResponseDto, isArray: true })
  treatments!: PatientTreatmentResponseDto[];

  @ApiProperty({ type: PatientInsuranceResponseDto, isArray: true })
  insurance!: PatientInsuranceResponseDto[];

  @ApiProperty({ type: PatientMedicalAppointmentResponseDto, isArray: true })
  medicalAppointments!: PatientMedicalAppointmentResponseDto[];

  @ApiProperty({ type: PatientSisAffiliationResponseDto, isArray: true })
  sisAffiliations!: PatientSisAffiliationResponseDto[];

  @ApiProperty({ type: PatientSymptomReportResponseDto, isArray: true })
  symptomReports!: PatientSymptomReportResponseDto[];

  @ApiProperty({
    type: PatientHealthBackgroundAssessmentResponseDto,
    isArray: true,
  })
  healthBackgroundAssessments!: PatientHealthBackgroundAssessmentResponseDto[];

  @ApiProperty({
    type: PatientPsychooncologySupportAssessmentResponseDto,
    isArray: true,
  })
  psychooncologySupportAssessments!: PatientPsychooncologySupportAssessmentResponseDto[];

  @ApiProperty({
    type: PatientNonOncologicalFollowUpResponseDto,
    isArray: true,
  })
  nonOncologicalFollowUps!: PatientNonOncologicalFollowUpResponseDto[];

  @ApiProperty({ type: [SepaWorkshopResponseDto] })
  sepaWorkshopResponses!: SepaWorkshopResponseDto[];

  @ApiProperty({ type: () => CompanionPatientResponseDto, isArray: true })
  companions!: CompanionPatientResponseDto[];

  @ApiProperty({
    type: () => PatientResponsibleAgentResponseDto,
    nullable: true,
    description:
      'Agent of the latest enrollment (in a historical load, the agent chosen there). Null when the patient was never enrolled.',
  })
  responsibleAgent!: PatientResponsibleAgentResponseDto | null;

  @ApiProperty({
    description:
      'Whether the current user may change this patient. False for an agent other than the responsible one, unless foundation handed them a pending follow-up of the patient.',
  })
  canEdit!: boolean;

  static from(
    patient: Patient & {
      summary: string | null;
      diagnoses: PatientDiagnosis[];
      treatments: PatientTreatment[];
      insurance: PatientInsurance[];
      medicalAppointments: PatientMedicalAppointment[];
      sisAffiliations: PatientSisAffiliation[];
      symptomReports: PatientSymptomReport[];
      healthBackgroundAssessments: PatientHealthBackgroundAssessment[];
      psychooncologySupportAssessments: PatientPsychooncologySupportAssessment[];
      nonOncologicalFollowUps: PatientNonOncologicalFollowUp[];
      sepaWorkshopResponses: PatientSepaWorkshopResponse[];
      companions: CompanionPatient[];
      healthPhaseHistory: PatientHealthPhaseHistory[];
      responsibleAgent: PatientResponsibleAgentResponseDto | null;
      canEdit: boolean;
    },
  ): PatientDetailsWithSummaryResponseDto {
    return {
      ...PatientResponseDto.from(patient),
      details: patient.details
        ? PatientDetailsResponseDto.from(
            patient.details,
            patient.healthPhaseHistory,
          )
        : null,
      summary: patient.summary,
      diagnoses: patient.diagnoses.map((diagnosis) =>
        PatientDiagnosisResponseDto.from(diagnosis),
      ),
      treatments: patient.treatments.map((treatment) =>
        PatientTreatmentResponseDto.from(treatment),
      ),
      insurance: patient.insurance.map((item) =>
        PatientInsuranceResponseDto.from(item),
      ),
      medicalAppointments: patient.medicalAppointments.map((appointment) =>
        PatientMedicalAppointmentResponseDto.from(appointment),
      ),
      sisAffiliations: patient.sisAffiliations.map((affiliation) =>
        PatientSisAffiliationResponseDto.from(affiliation),
      ),
      symptomReports: patient.symptomReports.map((report) =>
        PatientSymptomReportResponseDto.from(report),
      ),
      healthBackgroundAssessments: patient.healthBackgroundAssessments.map(
        (assessment) =>
          PatientHealthBackgroundAssessmentResponseDto.from(assessment),
      ),
      psychooncologySupportAssessments:
        patient.psychooncologySupportAssessments.map((assessment) =>
          PatientPsychooncologySupportAssessmentResponseDto.from(assessment),
        ),
      nonOncologicalFollowUps: patient.nonOncologicalFollowUps.map((record) =>
        PatientNonOncologicalFollowUpResponseDto.from(record),
      ),
      sepaWorkshopResponses: patient.sepaWorkshopResponses.map(
        ({ followUpId, attended, workshops }) => ({
          followUpId,
          attended,
          workshops,
        }),
      ),
      companions: patient.companions.map((companion) =>
        CompanionPatientResponseDto.from(companion),
      ),
      responsibleAgent: patient.responsibleAgent,
      canEdit: patient.canEdit,
    };
  }
}

export class PatientResponsibleAgentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  fullName!: string;
}

export class CurrentDiagnosisResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  diagnosis!: string;

  @ApiProperty({ nullable: true })
  cancerStage!: string | null;

  @ApiProperty({ format: 'date', nullable: true })
  diagnosisDate!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  healthCenterId!: string | null;

  @ApiProperty({ nullable: true })
  healthCenterName!: string | null;

  static from(diagnosis: PatientDiagnosis): CurrentDiagnosisResponseDto {
    return {
      id: diagnosis.id,
      diagnosis: diagnosis.diagnosis,
      cancerStage: diagnosis.cancerStage,
      diagnosisDate: diagnosis.diagnosisDate,
      healthCenterId: diagnosis.healthCenterId,
      healthCenterName: diagnosis.healthCenter?.name ?? null,
    };
  }
}

export class LatestFollowUpResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  type!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  purpose!: string;

  @ApiProperty({ format: 'date-time' })
  occurredAt!: string;

  @ApiProperty({ format: 'date-time', nullable: true })
  scheduledAt!: string | null;

  @ApiProperty({ format: 'date-time', nullable: true })
  completedAt!: string | null;

  static from(followUp: FollowUp): LatestFollowUpResponseDto {
    const occurredAt =
      followUp.completedAt ?? followUp.scheduledAt ?? followUp.createdAt;
    return {
      id: followUp.id,
      type: followUp.type,
      status: followUp.status,
      purpose: followUp.purpose,
      occurredAt: occurredAt.toISOString(),
      scheduledAt: followUp.scheduledAt?.toISOString() ?? null,
      completedAt: followUp.completedAt?.toISOString() ?? null,
    };
  }
}

export class PatientListItemResponseDto extends PatientResponseDto {
  @ApiProperty({ type: CurrentDiagnosisResponseDto, nullable: true })
  currentDiagnosis!: CurrentDiagnosisResponseDto | null;

  @ApiProperty({ nullable: true })
  currentDepartment!: string | null;

  @ApiProperty({ type: LatestFollowUpResponseDto, nullable: true })
  latestFollowUp!: LatestFollowUpResponseDto | null;

  @ApiProperty({ nullable: true })
  healthPhase!: string | null;

  @ApiProperty({ nullable: true })
  healthSubcategory!: string | null;

  @ApiProperty({ nullable: true })
  primaryCompanionName!: string | null;

  static from(
    patient: Patient & {
      currentDiagnosis: PatientDiagnosis | null;
      currentDepartment: string | null;
      latestFollowUp: FollowUp | null;
      healthPhase: string | null;
      healthSubcategory: string | null;
      primaryCompanionName: string | null;
    },
  ): PatientListItemResponseDto {
    return {
      ...PatientResponseDto.from(patient),
      currentDiagnosis: patient.currentDiagnosis
        ? CurrentDiagnosisResponseDto.from(patient.currentDiagnosis)
        : null,
      currentDepartment: patient.currentDepartment,
      latestFollowUp: patient.latestFollowUp
        ? LatestFollowUpResponseDto.from(patient.latestFollowUp)
        : null,
      healthPhase: patient.healthPhase,
      healthSubcategory: patient.healthSubcategory,
      primaryCompanionName: patient.primaryCompanionName,
    };
  }
}

export class PatientListResponseDto {
  @ApiProperty({ type: PatientListItemResponseDto, isArray: true })
  data!: PatientListItemResponseDto[];

  @ApiProperty({ minimum: 0 })
  total!: number;

  static from(result: {
    data: Array<
      Patient & {
        currentDiagnosis: PatientDiagnosis | null;
        currentDepartment: string | null;
        latestFollowUp: FollowUp | null;
        healthPhase: string | null;
        healthSubcategory: string | null;
        primaryCompanionName: string | null;
      }
    >;
    total: number;
  }): PatientListResponseDto {
    return {
      data: result.data.map((patient) =>
        PatientListItemResponseDto.from(patient),
      ),
      total: result.total,
    };
  }
}

/** A1: persona que acompaña a uno o varios pacientes. */
export class CompanionResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() fullName!: string;
  @ApiPropertyOptional({ enum: IdentityDocumentType, nullable: true })
  documentType!: IdentityDocumentType | null;
  @ApiPropertyOptional({ nullable: true }) dni!: string | null;
  @ApiPropertyOptional({ format: 'date', nullable: true })
  birthDate!: string | null;
  @ApiPropertyOptional({ nullable: true }) gender!: string | null;
  @ApiPropertyOptional({ nullable: true }) primaryPhone!: string | null;
  @ApiPropertyOptional({ nullable: true }) secondaryPhone!: string | null;
  @ApiProperty() hasWhatsapp!: boolean;
  @ApiPropertyOptional({ nullable: true }) email!: string | null;
  @ApiPropertyOptional({
    format: 'uuid',
    nullable: true,
    description: 'Paciente creado desde este contacto',
  })
  convertedPatientId!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;

  static from(companion: Companion): CompanionResponseDto {
    return {
      id: companion.id,
      fullName: companion.fullName,
      documentType: companion.documentType,
      dni: companion.dni,
      birthDate: companion.birthDate,
      gender: companion.gender,
      primaryPhone: companion.primaryPhone,
      secondaryPhone: companion.secondaryPhone,
      hasWhatsapp: companion.hasWhatsapp,
      email: companion.email,
      convertedPatientId: companion.convertedPatientId,
      createdAt: companion.createdAt.toISOString(),
      updatedAt: companion.updatedAt.toISOString(),
    };
  }
}

export class CompanionPatientResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  companionId!: string;

  @ApiProperty({ format: 'uuid' })
  patientId!: string;

  @ApiProperty()
  isPrimaryInformant!: boolean;

  @ApiProperty()
  isPrimaryContact!: boolean;

  @ApiProperty({ enum: CompanionContactRole, nullable: true })
  contactRole!: CompanionContactRole | null;

  @ApiProperty()
  isCaregiver!: boolean;

  @ApiProperty({ nullable: true })
  relationship!: string | null;

  @ApiProperty({ nullable: true })
  companionDisplayName!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiPropertyOptional({ type: () => CompanionResponseDto })
  companion?: CompanionResponseDto;

  @ApiPropertyOptional({ type: PatientResponseDto })
  patient?: PatientResponseDto;

  static from(link: CompanionPatient): CompanionPatientResponseDto {
    return {
      id: link.id,
      companionId: link.companionId,
      patientId: link.patientId,
      isPrimaryInformant: link.isPrimaryInformant,
      isPrimaryContact: link.isPrimaryContact,
      contactRole: link.contactRole,
      isCaregiver: link.isCaregiver,
      relationship: link.relationship ?? null,
      companionDisplayName: link.companion?.fullName ?? null,
      createdAt: link.createdAt.toISOString(),
      ...(link.companion
        ? { companion: CompanionResponseDto.from(link.companion) }
        : {}),
      ...(link.patient
        ? { patient: PatientResponseDto.from(link.patient) }
        : {}),
    };
  }
}

export class PatientSummaryResponseDto {
  @ApiProperty({ enum: PatientSummaryStatus })
  status!: PatientSummaryStatus;

  @ApiProperty({ nullable: true })
  summary!: string | null;

  @ApiProperty({ nullable: true })
  model!: string | null;

  @ApiProperty({ enum: ['ON_DEMAND', 'STORED', 'PENDING'] })
  source!: 'ON_DEMAND' | 'STORED' | 'PENDING';

  static from(summary: {
    status: PatientSummaryStatus;
    summary: string | null;
    model: string | null;
    source: string;
  }): PatientSummaryResponseDto {
    return {
      status: summary.status,
      summary: summary.summary,
      model: summary.model,
      source: summary.source as PatientSummaryResponseDto['source'],
    };
  }
}
