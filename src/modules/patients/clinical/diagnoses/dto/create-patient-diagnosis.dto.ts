import {
  IsBoolean,
  IsDateString,
  IsDefined,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { PatientDiagnosisMode } from '../../../../../database/entities/patient-diagnosis-mode.enum';
import { DurationDto } from '../../../../../shared/duration/duration.dto';
export class CreatePatientDiagnosisDto {
  @IsUUID() followUpId!: string;
  @IsString() diagnosis!: string;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Optional cancer_specific_diagnosis catalog code',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  specificDiagnosis?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  diagnosisOther?: string;
  @ApiProperty({
    enum: PatientDiagnosisMode,
    example: PatientDiagnosisMode.PARALLEL,
  })
  @IsIn(Object.values(PatientDiagnosisMode))
  mode!: PatientDiagnosisMode;
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Required when mode is REPLACE; the active diagnosis to retire',
  })
  @ValidateIf(
    (dto: CreatePatientDiagnosisDto) =>
      dto.mode === PatientDiagnosisMode.REPLACE,
  )
  @IsDefined()
  @IsUUID()
  replacementDiagnosisId?: string;
  @IsOptional() @IsString() @MaxLength(100) cancerStage?: string;
  @IsOptional() @IsDateString() diagnosisDate?: string;
  @IsOptional() @IsDateString() firstSymptomsDate?: string;
  @IsOptional() @IsUUID() healthCenterId?: string;
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  referredHealthCenterId?: string;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsBoolean()
  hasReferral?: boolean;
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  currentCareHealthCenterId?: string | null;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @IsDateString({ strict: true })
  referralDate?: string | null;
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  referralOriginHealthCenterId?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  noReferralNote?: string | null;
  @IsOptional() @IsString() diagnosisSpecialty?: string;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  diagnosisSpecialtyOther?: string;
  @ApiPropertyOptional({
    deprecated: true,
    description:
      'Legacy snapshot. Prefer patient_symptom_reports when a symptom report exists.',
  })
  @IsOptional()
  @IsString()
  symptomLeadingToCheckup?: string;
  /** How the disease progressed, e.g. metastasis to other organs. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  diseaseEvolution?: string;
  @ApiPropertyOptional({ nullable: true, type: DurationDto })
  @ValidateIf((_, value: unknown) => value != null)
  @IsOptional()
  @ValidateNested()
  @Type(() => DurationDto)
  waitTimeForDiagnosis?: DurationDto | null;
  @IsOptional() @IsBoolean() hasMedicalReport?: boolean;
  @IsOptional() @IsBoolean() isSepaActiveReferral?: boolean;
  @IsOptional() @IsString() changeReason?: string;
}
