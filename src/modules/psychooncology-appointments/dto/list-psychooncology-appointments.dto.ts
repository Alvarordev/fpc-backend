import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { AppointmentStatus } from '../../../database/entities/psychooncology-appointment.entity';

export const PSYCHOONCOLOGY_LIST_DEFAULT_LIMIT = 100;

export class FindPsychooncologyAppointmentsQueryDto {
  @IsOptional() @IsUUID() volunteerId?: string;
  @IsOptional() @IsUUID() patientId?: string;
  @IsOptional() @IsUUID() cycleId?: string;
  @IsOptional()
  @IsIn(Object.values(AppointmentStatus))
  status?: AppointmentStatus;
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  needsReassignment?: boolean;

  @ApiPropertyOptional({
    format: 'date-time',
    description:
      'Only sessions scheduled at or after this instant, oldest first.',
  })
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 100,
    default: PSYCHOONCOLOGY_LIST_DEFAULT_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}
