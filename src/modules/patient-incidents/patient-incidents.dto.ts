import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type, type TransformFnParams } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PatientIncidentStatus } from '../../database/entities/patient-incident.entity';

const trimText = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreatePatientIncidentDto {
  @ApiProperty({ maxLength: 255 })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  careCenter!: string;

  @ApiProperty({ maxLength: 100 })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  medicalRecordNumber!: string;

  @ApiProperty({ maxLength: 500 })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  patientCondition!: string;

  @ApiProperty({ maxLength: 500 })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  lastMedicalAction!: string;

  @ApiProperty({ maxLength: 6000 })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  context!: string;

  @ApiProperty({ maxLength: 6000 })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  needs!: string;
}

export class AddPatientIncidentCommentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  incidentId!: string;

  @ApiProperty({ maxLength: 6000 })
  @Transform(trimText)
  @IsString()
  @IsNotEmpty()
  @MaxLength(6000)
  body!: string;
}

const manageableStatuses = [
  PatientIncidentStatus.IN_REVIEW,
  PatientIncidentStatus.CLOSED,
] as const;

export class UpdatePatientIncidentStatusDto {
  @ApiProperty({ enum: manageableStatuses })
  @IsIn(manageableStatuses)
  status!: (typeof manageableStatuses)[number];
}

export class ListPatientIncidentsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiPropertyOptional({ enum: PatientIncidentStatus })
  @IsOptional()
  @IsEnum(PatientIncidentStatus)
  status?: PatientIncidentStatus;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 100000,
    type: Number,
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;
}

export class PatientIncidentSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  patientId!: string;

  @ApiProperty()
  patientName!: string;

  @ApiProperty({ format: 'uuid', type: String, nullable: true })
  followUpId!: string | null;

  @ApiProperty({ enum: PatientIncidentStatus })
  status!: PatientIncidentStatus;

  @ApiProperty()
  careCenter!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: Date;
}

export class PatientIncidentEventDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid', type: String, nullable: true })
  followUpId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  authorEmail!: string | null;

  @ApiProperty({ type: String, nullable: true })
  body!: string | null;

  @ApiProperty({ enum: PatientIncidentStatus, nullable: true })
  status!: PatientIncidentStatus | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;
}

export class PatientIncidentDetailDto extends PatientIncidentSummaryDto {
  @ApiProperty()
  medicalRecordNumber!: string;

  @ApiProperty()
  patientCondition!: string;

  @ApiProperty()
  lastMedicalAction!: string;

  @ApiProperty()
  context!: string;

  @ApiProperty()
  needs!: string;

  @ApiProperty({ type: [PatientIncidentEventDto] })
  events!: PatientIncidentEventDto[];
}

export class PatientIncidentsPageDto {
  @ApiProperty({ type: [PatientIncidentSummaryDto] })
  data!: PatientIncidentSummaryDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  pageSize!: number;
}
