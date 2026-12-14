import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { AlertSeverity } from '../../../database/entities/alert.entity';
import { DATE_ONLY_PATTERN } from '../../../shared/date-only/date-only.util';

export class CreateHistoricalAlertDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  subjectPatientId!: string;

  @ApiProperty({
    format: 'uuid',
    description: 'Seguimiento del paciente en el que se reportó la alerta',
  })
  @IsUUID()
  followUpId!: string;

  @ApiProperty({
    format: 'uuid',
    description: 'Agente que reportó la alerta en su momento',
  })
  @IsUUID()
  agentId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  healthCenterId!: string;

  @ApiProperty({
    format: 'date',
    description: 'Día en que se reportó la alerta (no puede ser futuro)',
  })
  @IsDateString()
  @Matches(DATE_ONLY_PATTERN)
  reportedOn!: string;

  @ApiProperty() @IsString() @IsNotEmpty() title!: string;
  @ApiProperty() @IsString() @IsNotEmpty() description!: string;

  @ApiPropertyOptional({ enum: AlertSeverity })
  @IsOptional()
  @IsIn(Object.values(AlertSeverity))
  severity?: AlertSeverity;

  @ApiPropertyOptional({
    description: 'Code from the alert_category catalog. Defaults to GENERAL.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({
    maxLength: 2000,
    description: 'Contexto del paciente. Interno: nunca va en correos.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  patientContext?: string;
}

/** Patch semantics: omitted fields are left unchanged. */
export class UpdateHistoricalAlertDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() title?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  description?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  healthCenterId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsDateString()
  @Matches(DATE_ONLY_PATTERN)
  reportedOn?: string;

  @ApiPropertyOptional({ enum: AlertSeverity })
  @IsOptional()
  @IsIn(Object.values(AlertSeverity))
  severity?: AlertSeverity;

  @ApiPropertyOptional({ description: 'Code from the alert_category catalog' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  patientContext?: string;
}

export enum HistoricalAlertAction {
  COMMENT = 'COMMENT',
  REVIEW = 'REVIEW',
  DERIVE = 'DERIVE',
  RESOLVE = 'RESOLVE',
}

export class CreateHistoricalAlertEventDto {
  @ApiProperty({
    enum: HistoricalAlertAction,
    description:
      'COMMENT agrega un avance; REVIEW pasa a revisión; DERIVE deriva a una entidad; RESOLVE cierra la alerta.',
  })
  @IsIn(Object.values(HistoricalAlertAction))
  action!: HistoricalAlertAction;

  @ApiProperty({
    format: 'date',
    description:
      'Día en que ocurrió el avance. No puede ser futuro ni anterior al último avance.',
  })
  @IsDateString()
  @Matches(DATE_ONLY_PATTERN)
  occurredOn!: string;

  @ApiPropertyOptional({
    description:
      'Texto del avance (COMMENT), nota de la derivación (DERIVE) o procedimiento de la resolución (RESOLVE). Obligatorio en esas tres acciones.',
  })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({
    description: 'Code from the alert_derivation_entity catalog (DERIVE)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  entityCode?: string;
}
