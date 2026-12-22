import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { CreateVolunteerAvailabilityDto } from './create-volunteer-availability.dto';

export const MAX_AVAILABILITY_BATCH = 200;

export class CreateAvailabilityBatchDto {
  @ApiProperty({
    type: CreateVolunteerAvailabilityDto,
    isArray: true,
    maxItems: MAX_AVAILABILITY_BATCH,
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_AVAILABILITY_BATCH)
  @ValidateNested({ each: true })
  @Type(() => CreateVolunteerAvailabilityDto)
  slots!: CreateVolunteerAvailabilityDto[];
}
