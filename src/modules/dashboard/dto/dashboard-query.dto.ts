import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsDefined,
  IsEnum,
  IsIn,
  IsInt,
  IsUUID,
  Matches,
  MaxLength,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { PatientHealthPhase } from '../../../database/entities/patient-health-phase.enum';
import { PatientHealthSubcategory } from '../../../database/entities/patient-health-subcategory.enum';

export enum DashboardPeriod {
  MONTH = 'month',
  YEAR = 'year',
}

export class DashboardQueryDto {
  @ApiProperty({ enum: DashboardPeriod, example: DashboardPeriod.MONTH })
  @IsIn(Object.values(DashboardPeriod))
  period!: DashboardPeriod;

  @ApiProperty({ example: 2026, minimum: 2000, maximum: 2100 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @ApiPropertyOptional({
    example: 8,
    minimum: 1,
    maximum: 12,
    description: 'Required when period is month. Month number is one-based.',
  })
  @ValidateIf((dto: DashboardQueryDto) => dto.period === DashboardPeriod.MONTH)
  @IsDefined()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month?: number;

  @ApiPropertyOptional({
    example: '2026-01-01',
    description:
      'Inclusive Lima calendar date. With to, overrides period/year/month bounds.',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-02-01',
    description: 'Exclusive Lima calendar date. Use with from.',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({
    example: 'America/Lima',
    default: 'America/Lima',
    description: 'Dashboard calendar timezone. Only America/Lima is supported.',
  })
  @IsOptional()
  @IsString()
  @IsIn(['America/Lima'])
  timezone?: string;

  @ApiPropertyOptional({
    example: 'LIMA',
    description:
      'Residence department of the primary address (catalog value, case and spaces ignored).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(/^[A-Za-zÑñ _-]+$/)
  department?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Primary health center of the patient.',
  })
  @IsOptional()
  @IsUUID()
  healthCenterId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Patients with at least one follow-up handled by this agent.',
  })
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @ApiPropertyOptional({
    enum: PatientHealthPhase,
    description: 'Current health phase of the patient.',
  })
  @IsOptional()
  @IsEnum(PatientHealthPhase)
  healthPhase?: PatientHealthPhase;

  @ApiPropertyOptional({
    enum: PatientHealthSubcategory,
    description: 'Current health subcategory of the patient.',
  })
  @IsOptional()
  @IsEnum(PatientHealthSubcategory)
  healthSubcategory?: PatientHealthSubcategory;
}
