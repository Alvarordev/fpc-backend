import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { APPOINTMENT_TIME_PATTERN } from './appointment-time';

/**
 * `specialty` is deliberately absent: the current-record versioning
 * (patientId, specialty) uniquely identifies which row this update
 * replaces, so changing it would orphan the old "current" row. Create a
 * new appointment instead.
 */
export class UpdateMedicalAppointmentDto {
  @IsOptional() @IsUUID() healthCenterId?: string;
  @IsOptional() @IsDateString() appointmentDate?: string;
  @IsOptional() @Matches(APPOINTMENT_TIME_PATTERN) appointmentTime?: string;
  @ApiPropertyOptional({ format: 'date', nullable: true })
  @IsOptional()
  @IsDateString()
  nextAppointmentDate?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  nextAppointmentSpecialty?: string | null;
  @IsOptional() @IsBoolean() hasReferralSheet?: boolean;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  referredTo?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  referralNotProvidedReason?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  difficulties?: string | null;
  @IsOptional() @IsBoolean() isFirstConsultation?: boolean;
  @IsOptional() @IsBoolean() attendedViaSepa?: boolean;
  @IsOptional() @IsBoolean() referredViaSepa?: boolean;
  @IsString() @IsNotEmpty() changeReason!: string;
}
