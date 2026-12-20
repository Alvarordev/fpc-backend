import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  SurveyChannel,
  SurveyNavigationAnswer,
  SurveyType,
} from '../../../database/entities/survey.entity';

export class CreateSurveyDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  patientId!: string;

  @ApiProperty({ enum: SurveyType })
  @IsEnum(SurveyType)
  type!: SurveyType;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: 5,
    example: 5,
    description: '0 = No indica. Required for every type but SEPA_NAVIGATION.',
  })
  @ValidateIf((dto: CreateSurveyDto) => dto.type !== SurveyType.SEPA_NAVIGATION)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({
    enum: SurveyNavigationAnswer,
    description: 'Only and required for SEPA_NAVIGATION.',
  })
  @ValidateIf((dto: CreateSurveyDto) => dto.type === SurveyType.SEPA_NAVIGATION)
  @IsEnum(SurveyNavigationAnswer)
  navigationAnswer?: SurveyNavigationAnswer;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;

  @ApiProperty({ enum: SurveyChannel })
  @IsEnum(SurveyChannel)
  channel!: SurveyChannel;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'When the patient answered. Defaults to now.',
  })
  @IsOptional()
  @IsDateString()
  answeredAt?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  followUpId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Only for PSYCHOONCOLOGY surveys.',
  })
  @IsOptional()
  @IsUUID()
  psychooncologyAppointmentId?: string;
}
