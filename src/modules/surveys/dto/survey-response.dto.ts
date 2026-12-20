import { ApiProperty } from '@nestjs/swagger';
import {
  SurveyChannel,
  SurveyNavigationAnswer,
  SurveyType,
} from '../../../database/entities/survey.entity';
import { SurveyScriptVariant } from '../survey-scripts';

export class SurveyResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) patientId!: string;
  @ApiProperty({ enum: SurveyType }) type!: SurveyType;
  @ApiProperty({
    minimum: 0,
    maximum: 5,
    nullable: true,
    type: Number,
    description: 'NULL only for SEPA_NAVIGATION.',
  })
  rating!: number | null;
  @ApiProperty({ enum: SurveyNavigationAnswer, nullable: true })
  navigationAnswer!: SurveyNavigationAnswer | null;
  @ApiProperty({ nullable: true, type: String }) comment!: string | null;
  @ApiProperty({ enum: SurveyChannel }) channel!: SurveyChannel;
  @ApiProperty({ format: 'date-time' }) answeredAt!: Date;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  followUpId!: string | null;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  psychooncologyAppointmentId!: string | null;
  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  actorUserId!: string | null;
  @ApiProperty({ nullable: true, type: String }) actorEmail!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ format: 'date-time' }) updatedAt!: Date;
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Who last corrected the survey; NULL if never edited.',
  })
  updatedByEmail!: string | null;
  @ApiProperty({ format: 'date-time', nullable: true, type: String })
  hiddenAt!: Date | null;
  @ApiProperty({ nullable: true, type: String }) hiddenByEmail!: string | null;
  @ApiProperty({ nullable: true, type: String }) hiddenReason!: string | null;
}

export class SurveyHistoryEntryDto {
  @ApiProperty({ format: 'date-time' }) changedAt!: Date;
  @ApiProperty({ enum: ['INSERT', 'UPDATE', 'DELETE'] }) operation!:
    'INSERT' | 'UPDATE' | 'DELETE';
  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Changed column (snake_case); NULL for INSERT/DELETE.',
  })
  field!: string | null;
  @ApiProperty({ nullable: true, description: 'JSON value before.' })
  oldValue!: unknown;
  @ApiProperty({ nullable: true, description: 'JSON value after.' })
  newValue!: unknown;
  @ApiProperty({ nullable: true, type: String }) actorEmail!: string | null;
}

export class PatientPendingSurveyDto {
  @ApiProperty({ enum: SurveyType }) type!: SurveyType;
  @ApiProperty({ format: 'date', nullable: true, type: String })
  since!: string | null;
  @ApiProperty() detail!: string;
}

export class SurveyScriptResponseDto {
  @ApiProperty({ enum: SurveyType }) type!: SurveyType;
  @ApiProperty({ enum: SurveyScriptVariant, nullable: true })
  variant!: SurveyScriptVariant | null;
  @ApiProperty() text!: string;
}

export class PendingThreeMonthSurveyDto {
  @ApiProperty({ format: 'uuid' }) patientId!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty({ nullable: true, type: String }) documentNumber!: string | null;
  @ApiProperty({ nullable: true, type: String }) primaryPhone!: string | null;
  @ApiProperty({ format: 'date' }) enrolledOn!: string;
  @ApiProperty() daysSinceEnrollment!: number;
}

export class PendingSurveyDto {
  @ApiProperty({ format: 'uuid' }) patientId!: string;
  @ApiProperty() fullName!: string;
  @ApiProperty({ nullable: true, type: String }) documentNumber!: string | null;
  @ApiProperty({ nullable: true, type: String }) primaryPhone!: string | null;
  @ApiProperty({
    format: 'date',
    nullable: true,
    type: String,
    description:
      'Fecha que origina el pendiente: enrolamiento, 4.ª sesión o asistencia a charla.',
  })
  since!: string | null;
  @ApiProperty({ description: 'Contexto legible del pendiente.' })
  detail!: string;
}
