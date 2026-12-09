import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PatientDiagnosis } from '../../../../../database/entities/patient-diagnosis.entity';
import { WaitTimeSource } from '../../../../../database/entities/wait-time-source.enum';
import { DurationResponseDto } from '../../../../../shared/duration/duration-response.dto';

export class PatientDiagnosisResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  patientId!: string;

  @ApiProperty({ format: 'uuid' })
  followUpId!: string;

  @ApiProperty()
  diagnosis!: string;

  @ApiProperty({ type: String, nullable: true })
  specificDiagnosis!: string | null;

  @ApiProperty({ nullable: true })
  cancerStage!: string | null;

  @ApiProperty({ format: 'date', nullable: true })
  diagnosisDate!: string | null;

  @ApiProperty({ format: 'date', nullable: true })
  firstSymptomsDate!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  healthCenterId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  healthCenterName?: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  referredHealthCenterId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  referredHealthCenterName?: string | null;

  @ApiProperty({ nullable: true })
  hasReferral!: boolean | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  currentCareHealthCenterId!: string | null;

  @ApiProperty({ type: String, format: 'date', nullable: true })
  referralDate!: string | null;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  referralOriginHealthCenterId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  noReferralNote!: string | null;

  @ApiProperty({ nullable: true })
  diagnosisSpecialty!: string | null;

  @ApiProperty({ nullable: true })
  symptomLeadingToCheckup!: string | null;

  @ApiProperty({ nullable: true })
  diseaseEvolution!: string | null;

  @ApiProperty({ enum: WaitTimeSource, nullable: true })
  waitTimeSource!: WaitTimeSource | null;

  @ApiProperty({ type: DurationResponseDto, nullable: true })
  waitTimeForDiagnosis!: DurationResponseDto | null;

  @ApiProperty()
  hasMedicalReport!: boolean;

  @ApiProperty({ nullable: true })
  isSepaActiveReferral!: boolean | null;

  @ApiProperty({
    nullable: true,
    description:
      'Whether the patient attends medical consultations for this diagnosis',
  })
  attendingConsultations!: boolean | null;

  @ApiProperty({ nullable: true })
  notAttendingConsultationsNote!: string | null;

  @ApiProperty()
  isCurrent!: boolean;

  @ApiProperty({ nullable: true })
  changeReason!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  static from(diagnosis: PatientDiagnosis): PatientDiagnosisResponseDto {
    return {
      id: diagnosis.id,
      patientId: diagnosis.patientId,
      followUpId: diagnosis.followUpId,
      diagnosis: diagnosis.diagnosis,
      specificDiagnosis: diagnosis.specificDiagnosis ?? null,
      cancerStage: diagnosis.cancerStage,
      diagnosisDate: diagnosis.diagnosisDate,
      firstSymptomsDate: diagnosis.firstSymptomsDate,
      healthCenterId: diagnosis.healthCenterId,
      healthCenterName: diagnosis.healthCenter?.name ?? null,
      referredHealthCenterId: diagnosis.referredHealthCenterId ?? null,
      referredHealthCenterName: diagnosis.referredHealthCenter?.name ?? null,
      hasReferral: diagnosis.hasReferral ?? null,
      currentCareHealthCenterId: diagnosis.currentCareHealthCenterId ?? null,
      referralDate: diagnosis.referralDate ?? null,
      referralOriginHealthCenterId:
        diagnosis.referralOriginHealthCenterId ?? null,
      noReferralNote: diagnosis.noReferralNote ?? null,
      diagnosisSpecialty: diagnosis.diagnosisSpecialty,
      symptomLeadingToCheckup: diagnosis.symptomLeadingToCheckup,
      diseaseEvolution: diagnosis.diseaseEvolution,
      waitTimeSource: diagnosis.waitTimeSource,
      waitTimeForDiagnosis: DurationResponseDto.from(
        diagnosis.waitTimeForDiagnosis,
      ),
      hasMedicalReport: diagnosis.hasMedicalReport,
      isSepaActiveReferral: diagnosis.isSepaActiveReferral,
      attendingConsultations: diagnosis.attendingConsultations,
      notAttendingConsultationsNote: diagnosis.notAttendingConsultationsNote,
      isCurrent: diagnosis.isCurrent,
      changeReason: diagnosis.changeReason,
      createdAt: diagnosis.createdAt.toISOString(),
    };
  }
}
