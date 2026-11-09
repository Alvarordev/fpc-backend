import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreatePatientSocialReferralUpdateDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  followUpId!: string;

  @ApiProperty({
    description: 'Code from the outcome catalog of the referral type.',
  })
  @IsString()
  @IsNotEmpty()
  outcome!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({
    format: 'date',
    description:
      'Fecha real del resultado. Por defecto, la fecha del seguimiento si es histórico; si no, hoy.',
  })
  @IsOptional()
  @IsDateString()
  occurredOn?: string;
}
