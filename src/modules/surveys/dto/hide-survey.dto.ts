import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class HideSurveyDto {
  @ApiPropertyOptional({
    maxLength: 500,
    description:
      'Why the survey is hidden, e.g. "Registrada en el paciente equivocado".',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
