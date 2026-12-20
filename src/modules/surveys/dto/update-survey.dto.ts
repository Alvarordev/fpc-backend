import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  SurveyChannel,
  SurveyNavigationAnswer,
} from '../../../database/entities/survey.entity';

/** Corrects a survey entered by mistake. The type and patient cannot change. */
export class UpdateSurveyDto {
  @ApiPropertyOptional({
    minimum: 0,
    maximum: 5,
    description: 'Not for SEPA_NAVIGATION surveys.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({
    enum: SurveyNavigationAnswer,
    description: 'Only for SEPA_NAVIGATION surveys.',
  })
  @IsOptional()
  @IsEnum(SurveyNavigationAnswer)
  navigationAnswer?: SurveyNavigationAnswer;

  @ApiPropertyOptional({
    maxLength: 2000,
    nullable: true,
    type: String,
    description: 'Empty string or null clears it.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string | null;

  @ApiPropertyOptional({ enum: SurveyChannel })
  @IsOptional()
  @IsEnum(SurveyChannel)
  channel?: SurveyChannel;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  answeredAt?: string;
}
