import { ApiProperty } from '@nestjs/swagger';
import { OmitType } from '@nestjs/swagger';
import { ListPatientsDto } from './list-patients.dto';

export class PatientFacetsQueryDto extends OmitType(ListPatientsDto, [
  'limit',
  'offset',
  'activityStatus',
] as const) {}

export class PatientActivityFacetsDto {
  @ApiProperty({ minimum: 0 }) ALL!: number;
  @ApiProperty({ minimum: 0 }) ACTIVE!: number;
  @ApiProperty({ minimum: 0 }) INACTIVE!: number;
  @ApiProperty({ minimum: 0 }) REACTIVE!: number;
}

export class PatientDiagnosisFacetDto {
  @ApiProperty() value!: string;
  @ApiProperty() label!: string;
}

export class PatientHealthCenterFacetDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
}

export class PatientFacetsResponseDto {
  @ApiProperty({
    type: PatientActivityFacetsDto,
    description:
      'Patients per activity status among those matching every other filter.',
  })
  activity!: PatientActivityFacetsDto;

  @ApiProperty({ type: PatientDiagnosisFacetDto, isArray: true })
  diagnoses!: PatientDiagnosisFacetDto[];

  @ApiProperty({ type: PatientHealthCenterFacetDto, isArray: true })
  healthCenters!: PatientHealthCenterFacetDto[];

  @ApiProperty({ type: String, isArray: true })
  departments!: string[];
}
