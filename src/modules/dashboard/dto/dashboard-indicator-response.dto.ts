import { ApiProperty } from '@nestjs/swagger';

export class DashboardIndicatorMetaDto {
  @ApiProperty({ format: 'date' })
  from!: string;

  @ApiProperty({ format: 'date', description: 'Exclusive end date.' })
  to!: string;

  @ApiProperty({ example: 'America/Lima' })
  timezone!: string;

  @ApiProperty()
  definition!: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    description: 'Formula and source of each indicator, keyed by field name.',
  })
  definitions!: Record<string, string>;

  @ApiProperty()
  population!: string;

  @ApiProperty()
  populationCount!: number;

  @ApiProperty({
    description:
      'Patients in the population whose first enrollment is before the period start. Zero when population is enrolled_in_period.',
  })
  enrolledBeforePeriod!: number;
}

export class DashboardIndicatorItemDto {
  @ApiProperty({ example: '18-29' })
  label!: string;

  @ApiProperty({ example: 42 })
  count!: number;
}

export class DashboardIndicatorDistributionDto {
  @ApiProperty({ type: DashboardIndicatorItemDto, isArray: true })
  items!: DashboardIndicatorItemDto[];

  @ApiProperty({
    description: 'Patients with a known value for this indicator.',
  })
  known!: number;

  @ApiProperty({ description: 'Patients without a value for this indicator.' })
  unknown!: number;

  @ApiProperty({
    description: 'Known divided by known plus unknown, from 0 to 100.',
  })
  coveragePct!: number;

  @ApiProperty({
    description: 'Patients included in this indicator denominator.',
  })
  population!: number;
}

export class DashboardCrossItemDto {
  @ApiProperty({ example: 'Cáncer de mama' })
  row!: string;

  @ApiProperty({ example: 'LIMA' })
  column!: string;

  @ApiProperty({ example: 7 })
  count!: number;
}

export class DashboardDemographicsResponseDto {
  @ApiProperty({ type: DashboardIndicatorMetaDto })
  meta!: DashboardIndicatorMetaDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  age!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  gender!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  district!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  province!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  department!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  zoneType!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  educationLevel!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  nativeLanguage!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  requiresTranslation!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  isWorking!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  insuranceType!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  epsProvider!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  insuranceTypeAtEnrollment!: DashboardIndicatorDistributionDto;
}

export class DashboardEpidemiologyEventsDto {
  @ApiProperty()
  deaths!: number;

  @ApiProperty()
  diagnosticConfirmed!: number;

  @ApiProperty()
  diagnosticRuledOut!: number;
}

export class DashboardEpidemiologyResponseDto {
  @ApiProperty({ type: DashboardIndicatorMetaDto })
  meta!: DashboardIndicatorMetaDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  currentDiagnoses!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  currentCancerStages!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  currentTreatmentTypes!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  currentTreatmentSituations!: DashboardIndicatorDistributionDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  currentDiagnosticStatuses!: DashboardIndicatorDistributionDto;

  @ApiProperty({
    type: DashboardCrossItemDto,
    isArray: true,
    description: 'Current diagnoses (row) by residence department (column).',
  })
  diagnosisByDepartment!: DashboardCrossItemDto[];

  @ApiProperty({
    type: DashboardCrossItemDto,
    isArray: true,
    description: 'Current diagnoses (row) by cancer stage (column).',
  })
  diagnosisByStage!: DashboardCrossItemDto[];

  @ApiProperty({ type: DashboardEpidemiologyEventsDto })
  events!: DashboardEpidemiologyEventsDto;
}

export class DashboardManagementResponseDto {
  @ApiProperty({ type: DashboardIndicatorMetaDto })
  meta!: DashboardIndicatorMetaDto;

  @ApiProperty()
  sisAffiliatedViaSepa!: number;

  @ApiProperty()
  essaludAffiliatedViaSepa!: number;

  @ApiProperty()
  primaryCareViaSepa!: number;

  @ApiProperty()
  referredViaSepa!: number;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  specialtyForDiagnosis!: DashboardIndicatorDistributionDto;

  @ApiProperty()
  diagnosticRuledOutViaSepa!: number;

  @ApiProperty()
  diagnosticConfirmedViaSepa!: number;

  @ApiProperty()
  treatmentViaSepa!: number;

  @ApiProperty()
  transportationViaSepa!: number;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  transportationSepaProviders!: DashboardIndicatorDistributionDto;

  @ApiProperty()
  shelterViaSepa!: number;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  shelterSepaProviders!: DashboardIndicatorDistributionDto;
}

export class DashboardProductivityResponseDto {
  @ApiProperty({ type: DashboardIndicatorMetaDto })
  meta!: DashboardIndicatorMetaDto;

  @ApiProperty({
    description:
      'Average, one value per patient, of days from first enrollment to the first SIS affiliation achieved via SEPA. Negative intervals are ignored. Null when unknown.',
    nullable: true,
  })
  avgDaysEnrollmentToSis!: number | null;

  @ApiProperty({ nullable: true })
  avgDaysPrimaryCareToDiagnosis!: number | null;

  @ApiProperty({ nullable: true })
  avgDaysDiagnosisToTreatment!: number | null;

  @ApiProperty({
    description:
      'Average days from symptom onset to oncological confirmation or rule-out.',
    nullable: true,
  })
  avgDaysSymptomsToDiagnosis!: number | null;

  @ApiProperty({
    description:
      'Average days from entering signs and symptoms (start of the diagnostic search) to cancer found, using the diagnosis date. Null when unknown.',
    nullable: true,
  })
  avgDaysSearchToConfirmed!: number | null;

  @ApiProperty({ description: 'Patients behind avgDaysSearchToConfirmed.' })
  searchToConfirmedPatients!: number;

  @ApiProperty({
    description:
      'Average days from entering signs and symptoms to cancer ruled out, using the fecha del hecho. Null when unknown.',
    nullable: true,
  })
  avgDaysSearchToRuledOut!: number | null;

  @ApiProperty({ description: 'Patients behind avgDaysSearchToRuledOut.' })
  searchToRuledOutPatients!: number;

  @ApiProperty({
    description:
      'Average days from entering signs and symptoms to a suspected (possible) diagnosis, using the fecha del hecho. Null when unknown.',
    nullable: true,
  })
  avgDaysSearchToSuspected!: number | null;

  @ApiProperty({ description: 'Patients behind avgDaysSearchToSuspected.' })
  searchToSuspectedPatients!: number;

  @ApiProperty()
  activePatients!: number;

  @ApiProperty()
  benefitSupport!: number;

  @ApiProperty()
  benefitPsychooncology!: number;

  @ApiProperty()
  benefitEducationalTalks!: number;

  @ApiProperty()
  allThreeBenefits!: number;
}

export class DashboardAdherenceResponseDto {
  @ApiProperty({ type: DashboardIndicatorMetaDto })
  meta!: DashboardIndicatorMetaDto;

  @ApiProperty({
    description:
      'Percentage of completed vs scheduled chemo/radio sessions where both values are known.',
  })
  chemoRadioCompliancePct!: number;

  @ApiProperty()
  hormonalCompleted!: number;

  @ApiProperty()
  hormonalPatients!: number;

  @ApiProperty()
  withAccessBarriers!: number;

  @ApiProperty()
  orientedRegardingBarriers!: number;

  @ApiProperty()
  abandonedWithBarriers!: number;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  treatmentAbandonmentReasons!: DashboardIndicatorDistributionDto;

  @ApiProperty()
  interruptedAdverseReaction!: number;

  @ApiProperty()
  palliativeNoActiveTreatment!: number;
}

export class DashboardAbandonmentResponseDto {
  @ApiProperty({ type: DashboardIndicatorMetaDto })
  meta!: DashboardIndicatorMetaDto;

  @ApiProperty({ type: DashboardIndicatorDistributionDto })
  dropoutReasons!: DashboardIndicatorDistributionDto;

  @ApiProperty()
  voluntary!: number;

  @ApiProperty()
  unlocatable!: number;

  @ApiProperty()
  deceased!: number;

  @ApiProperty()
  transferredOut!: number;

  @ApiProperty()
  other!: number;

  @ApiProperty({
    description: 'Patients whose deactivation happened inside the period.',
  })
  dropoutsInPeriod!: number;

  @ApiProperty({
    description:
      'Patients re-enrolled inside the period (REENROLLMENT follow-up). Not counted as enrolled.',
  })
  reenrolledInPeriod!: number;
}

export class DashboardSurveySummaryDto {
  @ApiProperty({ nullable: true, example: 4.5 })
  average!: number | null;

  @ApiProperty()
  responses!: number;

  @ApiProperty({
    type: DashboardIndicatorItemDto,
    isArray: true,
    description: 'Answers per rating, from 1 to 5.',
  })
  distribution!: DashboardIndicatorItemDto[];
}

export class DashboardSatisfactionResponseDto {
  @ApiProperty({ type: DashboardIndicatorMetaDto })
  meta!: DashboardIndicatorMetaDto;

  @ApiProperty({ type: DashboardSurveySummaryDto })
  enrollment!: DashboardSurveySummaryDto;

  @ApiProperty({ type: DashboardSurveySummaryDto })
  threeMonths!: DashboardSurveySummaryDto;

  @ApiProperty({ type: DashboardSurveySummaryDto })
  talk!: DashboardSurveySummaryDto;

  @ApiProperty({ type: DashboardSurveySummaryDto })
  psychooncology!: DashboardSurveySummaryDto;
}

export class DashboardActiveByPhaseDto {
  @ApiProperty({ description: 'Active patients in phase CANCER_DIAGNOSIS.' })
  cancerDiagnosis!: number;

  @ApiProperty({ description: 'Active patients in phase SIGNS_AND_SYMPTOMS.' })
  signsAndSymptoms!: number;

  @ApiProperty({ description: 'Active patients in phase ANNUAL_CHECKUP.' })
  annualCheckup!: number;

  @ApiProperty({ description: 'Active patients without a health phase.' })
  unknown!: number;
}

export class DashboardProgramStatusResponseDto {
  @ApiProperty({ type: DashboardIndicatorMetaDto })
  meta!: DashboardIndicatorMetaDto;

  @ApiProperty({
    description:
      'Patients enrolled since the program start until the period end: active + deceased + dropout.',
  })
  total!: number;

  @ApiProperty({
    description: 'Patients active or reactivated at the period end.',
  })
  active!: number;

  @ApiProperty({ type: DashboardActiveByPhaseDto })
  activeByPhase!: DashboardActiveByPhaseDto;

  @ApiProperty({
    description: 'Inactive at the period end with reason DECEASED.',
  })
  deceased!: number;

  @ApiProperty({
    description:
      'Inactive at the period end for any reason other than DECEASED (voluntary, unlocatable, transferred out, other).',
  })
  dropout!: number;
}

export class DashboardCallsByDayDto {
  @ApiProperty({ format: 'date', description: 'Day in America/Lima.' })
  date!: string;

  @ApiProperty({ description: 'Calls made that day.' })
  count!: number;
}

export class DashboardMonitoringResponseDto {
  @ApiProperty({ type: DashboardIndicatorMetaDto })
  meta!: DashboardIndicatorMetaDto;

  @ApiProperty({
    description:
      'Total contacts: contact attempts by CALL or VIDEO_CALL in the period.',
  })
  calls!: number;

  @ApiProperty({
    type: DashboardCallsByDayDto,
    isArray: true,
    description:
      'Calls per day in America/Lima, every day of the period with 0 where there were none.',
  })
  callsByDay!: DashboardCallsByDayDto[];

  @ApiProperty({
    description: 'Calls divided by the number of days of the period.',
  })
  avgCallsPerDay!: number;

  @ApiProperty({
    description: 'Calls with outcome CONTACTED, including orientation calls.',
  })
  effectiveCalls!: number;

  @ApiProperty({
    description:
      'Subset of effectiveCalls made to a prospect referred to another institution.',
  })
  orientationCalls!: number;

  @ApiProperty({ description: 'Calls with outcome NO_ANSWER.' })
  unansweredCalls!: number;

  @ApiProperty({
    description:
      'Calls with outcome WRONG_NUMBER or REJECTED: calls = effectiveCalls + unansweredCalls + otherFailedCalls.',
  })
  otherFailedCalls!: number;

  @ApiProperty({
    description:
      'remindersSent + effectiveFollowUpMessages + orientationMessages.',
  })
  effectiveMessages!: number;

  @ApiProperty({
    description: 'Reminders with sent_at inside the period.',
  })
  remindersSent!: number;

  @ApiProperty({
    description:
      'WhatsApp attempts with outcome CONTACTED that are not orientation.',
  })
  effectiveFollowUpMessages!: number;

  @ApiProperty({
    description:
      'WhatsApp attempts with outcome CONTACTED made to a prospect referred to another institution.',
  })
  orientationMessages!: number;

  @ApiProperty({
    description:
      'WhatsApp attempts with outcome other than CONTACTED (includes WhatsApp calls, which share the channel).',
  })
  ineffectiveMessages!: number;
}
