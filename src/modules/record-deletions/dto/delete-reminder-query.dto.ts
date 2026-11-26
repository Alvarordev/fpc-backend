import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional } from 'class-validator';

const queryBoolean = ({ value }: { value: unknown }): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;

export class DeleteReminderQueryDto {
  @ApiPropertyOptional({
    description:
      'Also delete the medical appointment the reminder is about. Rejected with 400 if the reminder has no appointment.',
    default: false,
  })
  @IsOptional()
  @Transform(queryBoolean)
  @IsBoolean()
  withAppointment?: boolean;
}
