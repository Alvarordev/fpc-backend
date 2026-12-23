import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  AddPatientIncidentCommentDto,
  CreatePatientIncidentDto,
} from '../../../patient-incidents/patient-incidents.dto';
import { CreateAlertDto } from '../../../alerts/dto/create-alert.dto';
import { CreateReenrollmentDto } from '../../../enrollments/dto/reenrollment.dto';
import { CreatePatientAddressDto } from '../../../patients/addresses/dto/create-patient-address.dto';
import { CreatePatientDiagnosisDto } from '../../../patients/clinical/diagnoses/dto/create-patient-diagnosis.dto';
import { UpdatePatientDiagnosisDto } from '../../../patients/clinical/diagnoses/dto/update-patient-diagnosis.dto';
import { CreatePatientHealthBackgroundAssessmentDto } from '../../../patients/clinical/health-background/dto/create-patient-health-background-assessment.dto';
import { CreatePatientInsuranceDto } from '../../../patients/clinical/insurance/dto/create-patient-insurance.dto';
import {
  CreatePatientNonOncologicalFollowUpDto,
  UpdatePatientNonOncologicalFollowUpDto,
} from '../../../patients/clinical/non-oncological-follow-up/dto/create-patient-non-oncological-follow-up.dto';
import { CreatePatientSisAffiliationDto } from '../../../patients/clinical/sis-affiliation/dto/create-patient-sis-affiliation.dto';
import { CreatePatientTreatmentDto } from '../../../patients/clinical/treatments/dto/create-patient-treatment.dto';
import { TransitionPatientDiagnosticStatusDto } from '../../../patients/diagnostic-status/dto/transition-patient-diagnostic-status.dto';
import { UpsertPatientDetailsDto } from '../../../patients/dto/upsert-patient-details.dto';
import { CreatePatientSocialNoteDto } from '../../../patients/social-notes/dto/create-patient-social-note.dto';
import { CreatePatientSocialReferralUpdateDto } from '../../../patients/social-referrals/dto/create-patient-social-referral-update.dto';
import { CreatePatientSocialReferralDto } from '../../../patients/social-referrals/dto/create-patient-social-referral.dto';
import { CreatePatientSymptomReportDto } from '../../../patients/symptom-reports/dto/create-patient-symptom-report.dto';
import { CreatePsychooncologyAppointmentDto } from '../../../psychooncology-appointments/dto/create-psychooncology-appointment.dto';
import { CreateReminderDto } from '../../../reminders/dto/create-reminder.dto';
import { CreateFollowUpAttemptDto } from '../../dto/create-follow-up-attempt.dto';
import { CreateFollowUpDto } from '../../dto/create-follow-up.dto';

export class DiagnosisCorrectionItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  diagnosisId!: string;

  @ApiProperty({ type: UpdatePatientDiagnosisDto })
  @ValidateNested()
  @Type(() => UpdatePatientDiagnosisDto)
  data!: UpdatePatientDiagnosisDto;
}

export class NewDiagnosisItemDto {
  @ApiProperty({
    description:
      'Client key of this new diagnosis, so treatments in the same request can point to it.',
  })
  @IsString()
  @MaxLength(100)
  draftId!: string;

  @ApiProperty({ type: CreatePatientDiagnosisDto })
  @ValidateNested()
  @Type(() => CreatePatientDiagnosisDto)
  data!: CreatePatientDiagnosisDto;
}

export class TreatmentDataDto extends OmitType(CreatePatientTreatmentDto, [
  'diagnosisId',
] as const) {}

export class TreatmentItemDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'An existing diagnosis. Give this or diagnosisDraftId.',
  })
  @IsOptional()
  @IsUUID()
  diagnosisId?: string;

  @ApiPropertyOptional({
    description: 'The draftId of a diagnosis created in this same request.',
  })
  @IsOptional()
  @IsString()
  diagnosisDraftId?: string;

  @ApiProperty({ type: TreatmentDataDto })
  @ValidateNested()
  @Type(() => TreatmentDataDto)
  data!: TreatmentDataDto;
}

export class SocialReferralUpdateItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  referralId!: string;

  @ApiProperty({ type: CreatePatientSocialReferralUpdateDto })
  @ValidateNested()
  @Type(() => CreatePatientSocialReferralUpdateDto)
  data!: CreatePatientSocialReferralUpdateDto;
}

export class NonOncologicalFollowUpUpdateItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id!: string;

  @ApiProperty({ type: UpdatePatientNonOncologicalFollowUpDto })
  @ValidateNested()
  @Type(() => UpdatePatientNonOncologicalFollowUpDto)
  data!: UpdatePatientNonOncologicalFollowUpDto;
}

export class ReminderItemDto extends OmitType(CreateReminderDto, [
  'subjectPatientId',
  'createdFromFollowUpId',
] as const) {}

export class CompleteFollowUpDto {
  @ApiProperty({
    type: CreateFollowUpAttemptDto,
    description: 'The attempt in which the patient was reached.',
  })
  @ValidateNested()
  @Type(() => CreateFollowUpAttemptDto)
  attempt!: CreateFollowUpAttemptDto;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  completedAt?: string;

  @ApiPropertyOptional({
    description: 'Follow-up note saved with the closing.',
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Who the agent spoke with: the patient or a companion.',
  })
  @IsOptional()
  @IsUUID()
  interlocutorId?: string;

  @ApiPropertyOptional({ type: UpsertPatientDetailsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => UpsertPatientDetailsDto)
  details?: UpsertPatientDetailsDto;

  @ApiPropertyOptional({ type: [DiagnosisCorrectionItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DiagnosisCorrectionItemDto)
  diagnosisCorrections?: DiagnosisCorrectionItemDto[];

  @ApiPropertyOptional({ type: [NewDiagnosisItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NewDiagnosisItemDto)
  diagnoses?: NewDiagnosisItemDto[];

  @ApiPropertyOptional({ type: [TreatmentItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TreatmentItemDto)
  treatments?: TreatmentItemDto[];

  @ApiPropertyOptional({ type: [CreatePatientSocialReferralDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePatientSocialReferralDto)
  socialReferrals?: CreatePatientSocialReferralDto[];

  @ApiPropertyOptional({ type: [SocialReferralUpdateItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SocialReferralUpdateItemDto)
  socialReferralUpdates?: SocialReferralUpdateItemDto[];

  @ApiPropertyOptional({ type: [CreatePatientSocialNoteDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePatientSocialNoteDto)
  socialNotes?: CreatePatientSocialNoteDto[];

  @ApiPropertyOptional({ type: CreatePatientSymptomReportDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePatientSymptomReportDto)
  symptomReport?: CreatePatientSymptomReportDto;

  @ApiPropertyOptional({ type: TransitionPatientDiagnosticStatusDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TransitionPatientDiagnosticStatusDto)
  diagnosticStatus?: TransitionPatientDiagnosticStatusDto;

  @ApiPropertyOptional({
    type: CreatePatientNonOncologicalFollowUpDto,
    description:
      'Without diagnosticStatusEventId it links to the diagnostic status event created in this request, if any.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePatientNonOncologicalFollowUpDto)
  nonOncologicalFollowUp?: CreatePatientNonOncologicalFollowUpDto;

  @ApiPropertyOptional({ type: NonOncologicalFollowUpUpdateItemDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => NonOncologicalFollowUpUpdateItemDto)
  nonOncologicalFollowUpUpdate?: NonOncologicalFollowUpUpdateItemDto;

  @ApiPropertyOptional({ type: CreatePatientInsuranceDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePatientInsuranceDto)
  insurance?: CreatePatientInsuranceDto;

  @ApiPropertyOptional({ type: CreatePatientSisAffiliationDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePatientSisAffiliationDto)
  sisAffiliation?: CreatePatientSisAffiliationDto;

  @ApiPropertyOptional({ type: CreatePatientHealthBackgroundAssessmentDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePatientHealthBackgroundAssessmentDto)
  healthBackground?: CreatePatientHealthBackgroundAssessmentDto;

  @ApiPropertyOptional({ type: [CreatePatientAddressDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePatientAddressDto)
  addresses?: CreatePatientAddressDto[];

  @ApiPropertyOptional({ type: CreateAlertDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateAlertDto)
  alert?: CreateAlertDto;

  @ApiPropertyOptional({ type: CreatePatientIncidentDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePatientIncidentDto)
  patientIncident?: CreatePatientIncidentDto;

  @ApiPropertyOptional({ type: AddPatientIncidentCommentDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AddPatientIncidentCommentDto)
  patientIncidentComment?: AddPatientIncidentCommentDto;

  @ApiPropertyOptional({
    type: CreatePsychooncologyAppointmentDto,
    description:
      'Optional step: if it fails, the rest is still saved and the failure comes back in warnings.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreatePsychooncologyAppointmentDto)
  psychooncologyAppointment?: CreatePsychooncologyAppointmentDto;

  @ApiPropertyOptional({ type: CreateFollowUpDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateFollowUpDto)
  nextFollowUp?: CreateFollowUpDto;

  @ApiPropertyOptional({
    type: [ReminderItemDto],
    description:
      'Optional steps: a reminder that fails is skipped and reported in warnings.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReminderItemDto)
  reminders?: ReminderItemDto[];

  @ApiPropertyOptional({ type: CreateReenrollmentDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateReenrollmentDto)
  reenrollment?: CreateReenrollmentDto;
}

export class CompleteFollowUpWarningDto {
  @ApiProperty({ enum: ['PSYCHOONCOLOGY_APPOINTMENT', 'REMINDER'] })
  step!: 'PSYCHOONCOLOGY_APPOINTMENT' | 'REMINDER';

  @ApiProperty()
  message!: string;
}

export class CompleteFollowUpResponseDto {
  @ApiProperty({ format: 'uuid' })
  followUpId!: string;

  @ApiProperty({ type: [CompleteFollowUpWarningDto] })
  warnings!: CompleteFollowUpWarningDto[];
}
