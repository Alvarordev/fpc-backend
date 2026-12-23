import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class SepaWorkshopDto {
  @ApiProperty({ maxLength: 160 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @ApiProperty({ format: 'date' })
  @IsDateString({ strict: true })
  @Matches(/^[1-9]\d{3}-\d{2}-\d{2}$/)
  occurredOn!: string;
}

export class SepaWorkshopResponseInputDto {
  @ApiProperty()
  @IsBoolean()
  attended!: boolean;

  @ApiProperty({ type: [SepaWorkshopDto], maxItems: 20 })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SepaWorkshopDto)
  workshops!: SepaWorkshopDto[];
}

export class SepaWorkshopResponseDto extends SepaWorkshopResponseInputDto {
  @ApiProperty({ format: 'uuid' })
  followUpId!: string;
}
