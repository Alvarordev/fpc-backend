import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DashboardPeriod } from './dto/dashboard-query.dto';
import {
  DashboardIndicatorQueryDto,
  DashboardPopulation,
} from './dto/dashboard-indicator-query.dto';
import {
  DashboardAbandonmentResponseDto,
  DashboardProgramStatusResponseDto,
  DashboardAdherenceResponseDto,
  DashboardCrossItemDto,
  DashboardDemographicsResponseDto,
  DashboardEpidemiologyResponseDto,
  DashboardIndicatorDistributionDto,
  DashboardIndicatorMetaDto,
  DashboardManagementResponseDto,
  DashboardMonitoringResponseDto,
  DashboardProductivityResponseDto,
  DashboardSatisfactionResponseDto,
  DashboardSurveySummaryDto,
} from './dto/dashboard-indicator-response.dto';
import { SurveyType } from '../../database/entities/survey.entity';

const TIMEZONE = 'America/Lima';
const UNKNOWN_LABEL = 'Sin informacion';
const NOT_APPLICABLE_LABEL = 'No aplica';
const ACTIVE_STATUSES = `('ACTIVE', 'REACTIVE')`;
const CHEMO_RADIO_TYPES = `('QUIMIOTERAPIA', 'RADIOTERAPIA', 'BRAQUITERAPIA')`;
const HORMONAL_TYPE = `'HORMONOTERAPIA'`;
const limaDate = (expression: string) =>
  `(${expression} AT TIME ZONE '${TIMEZONE}')::date`;

export interface IndicatorBounds {
  fromAt: string;
  toAt: string;
  fromDate: string;
  toDate: string;
}

interface DistributionRow {
  category: string;
  label: string;
  count: string | number;
  known: string | number;
  unknown: string | number;
}

interface CrossRow {
  category: string;
  row: string;
  column: string;
  count: string | number;
}

interface PopulationRow {
  count: string | number;
  enrolledBeforePeriod?: string | number;
}

interface MetricRow {
  metric: string;
  value: string | number | null;
}

interface CallsByDayRow {
  date: string;
  count: string | number;
}

interface SurveyRow {
  type: SurveyType;
  rating: number;
  count: string | number;
}

interface PopulationCount {
  populationCount: number;
  enrolledBeforePeriod: number;
}

/**
 * Positional parameters for one SQL statement. Every value coming from the
 * request goes through here; nothing is interpolated into the SQL text.
 */
export class SqlParams {
  readonly values: unknown[] = [];
  private readonly named = new Map<string, string>();

  constructor(private readonly bounds: IndicatorBounds) {}

  add(value: unknown, cast: string, name?: string): string {
    const existing = name ? this.named.get(name) : undefined;
    if (existing) return existing;
    this.values.push(value);
    const placeholder = `$${this.values.length}::${cast}`;
    if (name) this.named.set(name, placeholder);
    return placeholder;
  }

  get from() {
    return this.add(this.bounds.fromAt, 'timestamptz', 'from');
  }
  get to() {
    return this.add(this.bounds.toAt, 'timestamptz', 'to');
  }
  get fromDate() {
    return this.add(this.bounds.fromDate, 'date', 'fromDate');
  }
  get toDate() {
    return this.add(this.bounds.toDate, 'date', 'toDate');
  }
}

/**
 * Shared dashboard filters (D3) over `patient` and `details`, as `AND ...`
 * lines. `add` registers a value and returns its placeholder.
 */
export function patientFilterPredicate(
  add: (value: unknown, cast: string) => string,
  query: Pick<
    DashboardIndicatorQueryDto,
    | 'department'
    | 'healthCenterId'
    | 'agentId'
    | 'healthPhase'
    | 'healthSubcategory'
  >,
  options: { skipAgent?: boolean } = {},
): string {
  const parts: string[] = [];
  const department = query.department
    ?.trim()
    .toUpperCase()
    .replace(/\s+/g, '_');
  if (department)
    parts.push(`EXISTS (
      SELECT 1 FROM patient_addresses address
      WHERE address.patient_id = patient.id
        AND address.is_primary = true
        AND address.is_active = true
        AND REPLACE(UPPER(BTRIM(address.department)), ' ', '_') = ${add(department, 'text')}
    )`);
  if (query.healthCenterId)
    parts.push(
      `details.primary_health_center_id = ${add(query.healthCenterId, 'uuid')}`,
    );
  if (query.agentId && !options.skipAgent)
    parts.push(`EXISTS (
      SELECT 1 FROM follow_ups agent_follow_up
      WHERE agent_follow_up.subject_patient_id = patient.id
        AND agent_follow_up.agent_id = ${add(query.agentId, 'uuid')}
    )`);
  if (query.healthPhase)
    parts.push(`details.health_phase = ${add(query.healthPhase, 'text')}`);
  if (query.healthSubcategory)
    parts.push(
      `details.health_subcategory = ${add(query.healthSubcategory, 'text')}`,
    );
  return parts.map((part) => `AND ${part}`).join('\n');
}

export interface CohortOptions {
  /** Keep patients inactive at the period end (abandonment, events, exports). */
  includeInactive?: boolean;
}

const POPULATION_DEFINITIONS: Record<DashboardPopulation, string> = {
  [DashboardPopulation.ALL_ACTIVE]:
    'Pacientes enrolados antes del fin del periodo cuyo ultimo evento de actividad a esa fecha es ACTIVE o REACTIVE (sin eventos = activo).',
  [DashboardPopulation.ACTIVE_IN_PERIOD]:
    'Pacientes activos al cierre del periodo con un enrolamiento, seguimiento completado o sesion de psicooncologia realizada dentro del periodo.',
  [DashboardPopulation.ENROLLED_IN_PERIOD]:
    'Pacientes cuyo primer enrolamiento cae dentro del periodo, sin importar su estado de actividad.',
};

@Injectable()
export class DashboardIndicatorsService {
  constructor(private readonly dataSource: DataSource) {}

  async getDemographics(
    query: DashboardIndicatorQueryDto,
  ): Promise<DashboardDemographicsResponseDto> {
    const bounds = this.getBounds(query);
    const [population, rows] = await Promise.all([
      this.population(query, bounds),
      this.run<DistributionRow>(bounds, (p) =>
        this.demographicsQuery(p, query),
      ),
    ]);
    const d = this.toDistributions(rows, [
      'age',
      'gender',
      'district',
      'province',
      'department',
      'zoneType',
      'educationLevel',
      'nativeLanguage',
      'requiresTranslation',
      'isWorking',
      'insuranceType',
      'epsProvider',
      'insuranceTypeAtEnrollment',
    ]);

    return {
      meta: this.meta(
        query,
        bounds,
        population,
        'Distribucion demografica de la poblacion seleccionada (valores vigentes del paciente).',
        {
          age: 'Edad cumplida al ultimo dia del periodo segun patients.birth_date.',
          gender: 'patients.gender.',
          district: 'Distrito de la direccion principal activa.',
          province: 'Provincia de la direccion principal activa.',
          department: 'Departamento de la direccion principal activa.',
          zoneType: 'patient_details.zone_type.',
          educationLevel: 'patient_details.education_level.',
          nativeLanguage: 'patient_details.native_language.',
          requiresTranslation: 'patient_details.requires_translation.',
          isWorking: 'patient_details.is_working.',
          insuranceType:
            'a9 (vigente): tipo de seguro de la version is_current de patient_insurance.',
          epsProvider:
            'Proveedor EPS del seguro vigente; No aplica si no es EPS.',
          insuranceTypeAtEnrollment:
            'a9 (al enrolar): tipo de seguro de la primera version registrada.',
        },
      ),
      age: d.age,
      gender: d.gender,
      district: d.district,
      province: d.province,
      department: d.department,
      zoneType: d.zoneType,
      educationLevel: d.educationLevel,
      nativeLanguage: d.nativeLanguage,
      requiresTranslation: d.requiresTranslation,
      isWorking: d.isWorking,
      insuranceType: d.insuranceType,
      epsProvider: d.epsProvider,
      insuranceTypeAtEnrollment: d.insuranceTypeAtEnrollment,
    };
  }

  async getEpidemiology(
    query: DashboardIndicatorQueryDto,
  ): Promise<DashboardEpidemiologyResponseDto> {
    const bounds = this.getBounds(query);
    const [population, rows, crossRows, metricRows] = await Promise.all([
      this.population(query, bounds),
      this.run<DistributionRow>(bounds, (p) =>
        this.epidemiologyQuery(p, query),
      ),
      this.run<CrossRow>(bounds, (p) => this.epidemiologyCrossQuery(p, query)),
      this.run<MetricRow>(bounds, (p) => this.eventsQuery(p, query)),
    ]);
    const d = this.toDistributions(rows, [
      'currentDiagnoses',
      'currentCancerStages',
      'currentTreatmentTypes',
      'currentTreatmentSituations',
      'currentDiagnosticStatuses',
    ]);
    const metrics = this.toMetrics(metricRows);
    const cross = (category: string): DashboardCrossItemDto[] =>
      crossRows
        .filter((row) => row.category === category)
        .map((row) => ({
          row: row.row,
          column: row.column,
          count: Number(row.count),
        }));

    return {
      meta: this.meta(
        query,
        bounds,
        population,
        'Estado epidemiologico vigente de la poblacion y eventos ocurridos en el periodo.',
        {
          currentDiagnoses:
            'b2: cada diagnostico vigente (patient_diagnoses.is_current) cuenta una vez; un paciente con varios diagnosticos aporta varios. Pacientes sin diagnostico = Sin informacion.',
          currentCancerStages:
            'b4: estadio de cada diagnostico vigente (cancer_stage).',
          currentTreatmentTypes:
            'b6: cada tratamiento vigente (una version is_current por serie), por codigo de catalogo treatment_type.',
          currentTreatmentSituations:
            'b5, b7-b11: situacion de cada tratamiento vigente (EN_ESPERA, EN_BUSQUEDA, EN_PROCESO, CULMINADO, SUSPENDIDO, REMISION, ABANDONADO, FALLECIDO, NO_APLICA).',
          currentDiagnosticStatuses:
            'Ultimo estado diagnostico registrado antes del fin del periodo, uno por paciente.',
          diagnosisByDepartment:
            'b3: diagnosticos vigentes por departamento de la direccion principal.',
          diagnosisByStage: 'b4: diagnosticos vigentes por estadio.',
          'events.deaths':
            'b1: pacientes de la poblacion (incluye inactivos) fallecidos en el periodo: patients.deceased_at o evento de baja DECEASED (deceased_at o, si falta, fecha del evento).',
          'events.diagnosticConfirmed':
            'Pacientes de la poblacion (incluye inactivos) con un evento CONFIRMED en el periodo.',
          'events.diagnosticRuledOut':
            'Pacientes de la poblacion (incluye inactivos) con un evento RULED_OUT en el periodo.',
        },
      ),
      currentDiagnoses: d.currentDiagnoses,
      currentCancerStages: d.currentCancerStages,
      currentTreatmentTypes: d.currentTreatmentTypes,
      currentTreatmentSituations: d.currentTreatmentSituations,
      currentDiagnosticStatuses: d.currentDiagnosticStatuses,
      diagnosisByDepartment: cross('diagnosisByDepartment'),
      diagnosisByStage: cross('diagnosisByStage'),
      events: {
        deaths: metrics.deaths ?? 0,
        diagnosticConfirmed: metrics.diagnosticConfirmed ?? 0,
        diagnosticRuledOut: metrics.diagnosticRuledOut ?? 0,
      },
    };
  }

  async getManagement(
    query: DashboardIndicatorQueryDto,
  ): Promise<DashboardManagementResponseDto> {
    const bounds = this.getBounds(query);
    const [population, metricRows, rows] = await Promise.all([
      this.population(query, bounds),
      this.run<MetricRow>(bounds, (p) => this.managementMetricsQuery(p, query)),
      this.run<DistributionRow>(bounds, (p) =>
        this.managementDistributionsQuery(p, query),
      ),
    ]);
    const metrics = this.toMetrics(metricRows);
    const d = this.toDistributions(rows, [
      'specialtyForDiagnosis',
      'transportationSepaProviders',
      'shelterSepaProviders',
    ]);

    return {
      meta: this.meta(
        query,
        bounds,
        population,
        'Indicadores de gestion SEPA (atribucion) sobre la poblacion seleccionada.',
        {
          sisAffiliatedViaSepa:
            'd1: pacientes con patient_sis_affiliation.affiliated_via_sepa = true y affiliated_at antes del fin del periodo (o sin fecha).',
          essaludAffiliatedViaSepa:
            'd2: pacientes con alguna version de patient_insurance ESSALUD affiliated_via_sepa = true con inicio antes del fin del periodo (o sin fecha).',
          primaryCareViaSepa:
            'd3: pacientes con reporte de sintomas attended_primary_care_via_sepa = true o cita vigente attended_via_sepa = true.',
          referredViaSepa:
            'd4: pacientes con referred_via_sepa = true en reporte de sintomas o cita vigente.',
          specialtyForDiagnosis:
            'd5: especialidad de cada diagnostico vigente (diagnosis_specialty).',
          diagnosticRuledOutViaSepa:
            'd6: pacientes con un evento RULED_OUT supported_by_sepa = true en el periodo.',
          diagnosticConfirmedViaSepa:
            'd7: pacientes con un evento CONFIRMED supported_by_sepa = true en el periodo.',
          treatmentViaSepa:
            'd8: pacientes con algun tratamiento treatment_via_sepa = true iniciado antes del fin del periodo (o sin fecha de inicio).',
          transportationViaSepa:
            'd9: patient_details.transportation_via_sepa = true.',
          transportationSepaProviders:
            'd9: proveedor de traslado de quienes lo recibieron por SEPA.',
          shelterViaSepa: 'd10: patient_details.shelter_via_sepa = true.',
          shelterSepaProviders:
            'd10: proveedor de albergue de quienes lo recibieron por SEPA.',
        },
      ),
      sisAffiliatedViaSepa: metrics.sisAffiliatedViaSepa ?? 0,
      essaludAffiliatedViaSepa: metrics.essaludAffiliatedViaSepa ?? 0,
      primaryCareViaSepa: metrics.primaryCareViaSepa ?? 0,
      referredViaSepa: metrics.referredViaSepa ?? 0,
      specialtyForDiagnosis: d.specialtyForDiagnosis,
      diagnosticRuledOutViaSepa: metrics.diagnosticRuledOutViaSepa ?? 0,
      diagnosticConfirmedViaSepa: metrics.diagnosticConfirmedViaSepa ?? 0,
      treatmentViaSepa: metrics.treatmentViaSepa ?? 0,
      transportationViaSepa: metrics.transportationViaSepa ?? 0,
      transportationSepaProviders: d.transportationSepaProviders,
      shelterViaSepa: metrics.shelterViaSepa ?? 0,
      shelterSepaProviders: d.shelterSepaProviders,
    };
  }

  async getProductivity(
    query: DashboardIndicatorQueryDto,
  ): Promise<DashboardProductivityResponseDto> {
    const bounds = this.getBounds(query);
    const [population, metricRows] = await Promise.all([
      this.population(query, bounds),
      this.run<MetricRow>(bounds, (p) =>
        this.productivityMetricsQuery(p, query),
      ),
    ]);
    const metrics = this.toMetrics(metricRows);

    return {
      meta: this.meta(
        query,
        bounds,
        population,
        'Productividad SEPA: tiempos promedio (un valor por paciente, sin intervalos negativos, sin fechas de registro) y beneficios recibidos.',
        {
          avgDaysEnrollmentToSis:
            'e1: dias entre el primer enrolamiento y la primera afiliacion SIS por SEPA (patient_sis_affiliation.affiliated_via_sepa = true, affiliated_at). Mismo dia = 0; afiliaciones previas al enrolamiento se excluyen.',
          avgDaysPrimaryCareToDiagnosis:
            'e2: pacientes que pasaron por signos y sintomas: dias entre first_primary_care_via_sepa_at y la confirmacion del primer diagnostico (diagnosis_date, o fecha del evento).',
          avgDaysDiagnosisToTreatment:
            'e3: dias entre la confirmacion del primer diagnostico confirmado y el primer start_date de un tratamiento de ese diagnostico.',
          avgDaysSymptomsToDiagnosis:
            'Dias entre first_symptoms_date (diagnostico) y el primer resultado confirmado o descartado.',
          avgDaysSearchToConfirmed:
            'Dias entre el ingreso en signos y sintomas (inicio de la busqueda diagnostica, fecha de enrolamiento) y el primer cancer encontrado, con la fecha de diagnostico ingresada. Los diagnosticos sin esa fecha no se cuentan.',
          avgDaysSearchToRuledOut:
            'Dias entre el ingreso en signos y sintomas y el primer cancer descartado, con la fecha del hecho (o la del diagnostico no oncologico). Los descartes sin fecha del hecho no se cuentan.',
          avgDaysSearchToSuspected:
            'Dias entre el ingreso en signos y sintomas y la primera sospecha (posible diagnostico), con la fecha del hecho. Las sospechas sin fecha del hecho no se cuentan.',
          activePatients:
            'e4: pacientes de la poblacion activos al cierre segun patient_activity_events.',
          benefitSupport:
            'e5: pacientes con al menos un seguimiento COMPLETED cuyo proposito no es ENROLLMENT, antes del fin del periodo.',
          benefitPsychooncology:
            'e5: pacientes con al menos una sesion de psicooncologia COMPLETED antes del fin del periodo.',
          benefitEducationalTalks:
            'e5: pacientes con una asistencia registrada a una charla o taller de SEPA.',
          allThreeBenefits: 'e6: pacientes con los tres beneficios.',
        },
      ),
      avgDaysEnrollmentToSis: this.toNullableNumber(
        metrics.avgDaysEnrollmentToSis,
      ),
      avgDaysPrimaryCareToDiagnosis: this.toNullableNumber(
        metrics.avgDaysPrimaryCareToDiagnosis,
      ),
      avgDaysDiagnosisToTreatment: this.toNullableNumber(
        metrics.avgDaysDiagnosisToTreatment,
      ),
      avgDaysSymptomsToDiagnosis: this.toNullableNumber(
        metrics.avgDaysSymptomsToDiagnosis,
      ),
      avgDaysSearchToConfirmed: this.toNullableNumber(
        metrics.avgDaysSearchToConfirmed,
      ),
      searchToConfirmedPatients: metrics.searchToConfirmedPatients ?? 0,
      avgDaysSearchToRuledOut: this.toNullableNumber(
        metrics.avgDaysSearchToRuledOut,
      ),
      searchToRuledOutPatients: metrics.searchToRuledOutPatients ?? 0,
      avgDaysSearchToSuspected: this.toNullableNumber(
        metrics.avgDaysSearchToSuspected,
      ),
      searchToSuspectedPatients: metrics.searchToSuspectedPatients ?? 0,
      activePatients: metrics.activePatients ?? 0,
      benefitSupport: metrics.benefitSupport ?? 0,
      benefitPsychooncology: metrics.benefitPsychooncology ?? 0,
      benefitEducationalTalks: metrics.benefitEducationalTalks ?? 0,
      allThreeBenefits: metrics.allThreeBenefits ?? 0,
    };
  }

  async getAdherence(
    query: DashboardIndicatorQueryDto,
  ): Promise<DashboardAdherenceResponseDto> {
    const bounds = this.getBounds(query);
    const [population, metricRows, rows] = await Promise.all([
      this.population(query, bounds),
      this.run<MetricRow>(bounds, (p) => this.adherenceMetricsQuery(p, query)),
      this.run<DistributionRow>(bounds, (p) =>
        this.adherenceDistributionsQuery(p, query),
      ),
    ]);
    const metrics = this.toMetrics(metricRows);
    const d = this.toDistributions(rows, ['treatmentAbandonmentReasons']);

    return {
      meta: this.meta(
        query,
        bounds,
        population,
        'Adherencia al tratamiento sobre los tratamientos vigentes de la poblacion.',
        {
          chemoRadioCompliancePct:
            'f1: suma de completed_sessions / suma de scheduled_sessions x 100 en tratamientos vigentes QUIMIOTERAPIA, RADIOTERAPIA o BRAQUITERAPIA con ambos valores conocidos.',
          hormonalCompleted:
            'f2: pacientes con tratamiento vigente HORMONOTERAPIA y hormonal_treatment_completed = true.',
          hormonalPatients:
            'f2: pacientes con tratamiento vigente HORMONOTERAPIA.',
          withAccessBarriers:
            'f3: pacientes con un tratamiento vigente con access_barrier_code.',
          orientedRegardingBarriers:
            'f3: pacientes con un tratamiento vigente oriented_regarding_barriers = true.',
          abandonedWithBarriers:
            'f4: pacientes con un tratamiento vigente ABANDONADO con treatment_abandonment_reason.',
          treatmentAbandonmentReasons:
            'f4: tratamientos vigentes ABANDONADO por treatment_abandonment_reason.',
          interruptedAdverseReaction:
            'f5: pacientes con un tratamiento vigente SUSPENDIDO por ADVERSE_REACTION.',
          palliativeNoActiveTreatment:
            'f5b: pacientes con subcategoria PALLIATIVE_NO_ACTIVE_TREATMENT.',
        },
      ),
      chemoRadioCompliancePct: metrics.chemoRadioCompliancePct ?? 0,
      hormonalCompleted: metrics.hormonalCompleted ?? 0,
      hormonalPatients: metrics.hormonalPatients ?? 0,
      withAccessBarriers: metrics.withAccessBarriers ?? 0,
      orientedRegardingBarriers: metrics.orientedRegardingBarriers ?? 0,
      abandonedWithBarriers: metrics.abandonedWithBarriers ?? 0,
      treatmentAbandonmentReasons: d.treatmentAbandonmentReasons,
      interruptedAdverseReaction: metrics.interruptedAdverseReaction ?? 0,
      palliativeNoActiveTreatment: metrics.palliativeNoActiveTreatment ?? 0,
    };
  }

  async getAbandonment(
    query: DashboardIndicatorQueryDto,
  ): Promise<DashboardAbandonmentResponseDto> {
    const bounds = this.getBounds(query);
    const options = { includeInactive: true };
    const [population, metricRows, rows] = await Promise.all([
      this.population(query, bounds, options),
      this.run<MetricRow>(bounds, (p) =>
        this.abandonmentMetricsQuery(p, query),
      ),
      this.run<DistributionRow>(bounds, (p) =>
        this.abandonmentDistributionsQuery(p, query),
      ),
    ]);
    const metrics = this.toMetrics(metricRows);
    const d = this.toDistributions(rows, ['dropoutReasons']);

    return {
      meta: this.meta(
        query,
        bounds,
        population,
        'g1: abandono del programa. La poblacion no excluye inactivos; abandono = ultimo evento de actividad antes del fin del periodo es INACTIVE.',
        {
          dropoutReasons:
            'Motivo del ultimo evento INACTIVE al cierre (patient_activity_events.reason).',
          voluntary: 'Motivo VOLUNTARY.',
          unlocatable: 'Motivo UNLOCATABLE.',
          deceased: 'Motivo DECEASED.',
          transferredOut: 'Motivo TRANSFERRED_OUT.',
          other: 'Motivo OTHER (solo datos legados).',
          dropoutsInPeriod:
            'Inactivos al cierre cuyo evento de baja ocurrio dentro del periodo.',
          reenrolledInPeriod:
            'Pacientes reenrolados en el periodo (seguimiento de reenrolamiento). No suman en enrolados.',
        },
        options,
      ),
      dropoutReasons: d.dropoutReasons,
      voluntary: metrics.voluntary ?? 0,
      unlocatable: metrics.unlocatable ?? 0,
      deceased: metrics.deceased ?? 0,
      transferredOut: metrics.transferredOut ?? 0,
      other: metrics.other ?? 0,
      dropoutsInPeriod: metrics.dropoutsInPeriod ?? 0,
      reenrolledInPeriod: metrics.reenrolledInPeriod ?? 0,
    };
  }

  /**
   * Estado acumulado del programa al cierre del periodo: todos los pacientes
   * enrolados desde el inicio, separados en activos (por fase de salud) y
   * salidos (fallecidos y drop out). Ignora la población elegida.
   */
  async getProgramStatus(
    query: DashboardIndicatorQueryDto,
  ): Promise<DashboardProgramStatusResponseDto> {
    const cumulative = { ...query, population: DashboardPopulation.ALL_ACTIVE };
    const bounds = this.getBounds(cumulative);
    const options = { includeInactive: true };
    const [population, metricRows] = await Promise.all([
      this.population(cumulative, bounds, options),
      this.run<MetricRow>(bounds, (p) =>
        this.programStatusQuery(p, cumulative),
      ),
    ]);
    const m = this.toMetrics(metricRows);
    const meta = this.meta(
      cumulative,
      bounds,
      population,
      'Estado del programa al cierre del periodo: pacientes enrolados desde el inicio del programa hasta el fin del periodo, activos o inactivos a esa fecha. La fase de salud es la vigente.',
      {
        total: 'Activos + fallecidos + drop out.',
        active:
          'Ultimo evento de actividad antes del cierre ACTIVE o REACTIVE (sin eventos = activo).',
        activeByPhase:
          'Activos al cierre por patient_details.health_phase vigente.',
        deceased: 'Inactivos al cierre con motivo DECEASED.',
        dropout:
          'Inactivos al cierre por cualquier otro motivo: baja voluntaria, no localizable, transferido u otro.',
      },
      options,
    );
    meta.population =
      'Todos los pacientes enrolados desde el inicio del programa hasta el fin del periodo, activos o inactivos a esa fecha.';
    return {
      meta,
      total: m.total ?? 0,
      active: m.active ?? 0,
      activeByPhase: {
        cancerDiagnosis: m.cancerDiagnosis ?? 0,
        signsAndSymptoms: m.signsAndSymptoms ?? 0,
        annualCheckup: m.annualCheckup ?? 0,
        unknown: m.unknownPhase ?? 0,
      },
      deceased: m.deceased ?? 0,
      dropout: m.dropout ?? 0,
    };
  }

  /**
   * Monitoreo del call center: llamadas y mensajes del periodo, a partir de
   * los intentos de contacto (follow_up_attempts) y los recordatorios
   * enviados. No usa la cohorte: incluye prospectos y ignora la población.
   */
  async getMonitoring(
    query: DashboardIndicatorQueryDto,
  ): Promise<DashboardMonitoringResponseDto> {
    const scoped = { ...query, population: DashboardPopulation.ALL_ACTIVE };
    const bounds = this.getBounds(scoped);
    const [metricRows, dayRows] = await Promise.all([
      this.run<MetricRow>(bounds, (p) => this.monitoringQuery(p, scoped)),
      this.run<CallsByDayRow>(bounds, (p) => this.callsByDayQuery(p, scoped)),
    ]);
    const m = this.toMetrics(metricRows);
    const days = this.daysBetween(bounds.fromDate, bounds.toDate);
    const calls = m.calls ?? 0;
    const effectiveCalls = m.effectiveCalls ?? 0;
    const unansweredCalls = m.unansweredCalls ?? 0;
    const remindersSent = m.remindersSent ?? 0;
    const effectiveFollowUpMessages = m.effectiveFollowUpMessages ?? 0;
    const orientationMessages = m.orientationMessages ?? 0;
    const meta = this.meta(
      scoped,
      bounds,
      { populationCount: m.contactedPatients ?? 0, enrolledBeforePeriod: 0 },
      'Monitoreo del call center: intentos de contacto (llamadas y WhatsApp) y recordatorios enviados con fecha dentro del periodo.',
      {
        calls:
          'Contactos totales: llamadas y videollamadas registradas como intentos de seguimiento en el periodo.',
        callsByDay:
          'Llamadas por día (hora de Lima), incluidos los días sin llamadas.',
        avgCallsPerDay:
          'Contactos totales entre el número de días del periodo.',
        effectiveCalls:
          'Llamadas en las que se contactó a la persona. Incluye las llamadas de orientación.',
        orientationCalls:
          'Orientaciones telefónicas a prospectos, incluidas las derivaciones institucionales de seguimientos anteriores.',
        unansweredCalls:
          'Llamadas en las que no contestaron. No incluye WhatsApp.',
        otherFailedCalls:
          'Llamadas a un número equivocado o rechazadas. Contactos totales = efectivas + no respondidas + otras sin éxito.',
        effectiveMessages:
          'Recordatorios enviados + seguimientos efectivos por WhatsApp + mensajes de orientación.',
        remindersSent:
          'Recordatorios enviados en el periodo, por correo o marcados como enviados a mano.',
        effectiveFollowUpMessages:
          'Seguimientos por WhatsApp en los que se contactó a la persona, sin contar los de orientación.',
        orientationMessages:
          'Orientaciones por WhatsApp a prospectos, incluidas las derivaciones institucionales anteriores.',
        ineffectiveMessages:
          'Seguimientos por WhatsApp sin contacto: mensajes sin respuesta y llamadas de WhatsApp no contestadas (se registran en el mismo canal).',
      },
    );
    meta.population =
      'Intentos de contacto y recordatorios con fecha en el periodo; incluye prospectos.';
    return {
      meta,
      calls,
      callsByDay: dayRows.map((row) => ({
        date: row.date,
        count: Number(row.count),
      })),
      avgCallsPerDay: days > 0 ? Number((calls / days).toFixed(2)) : 0,
      effectiveCalls,
      orientationCalls: m.orientationCalls ?? 0,
      unansweredCalls,
      otherFailedCalls: m.otherFailedCalls ?? 0,
      effectiveMessages:
        remindersSent + effectiveFollowUpMessages + orientationMessages,
      remindersSent,
      effectiveFollowUpMessages,
      orientationMessages,
      ineffectiveMessages: m.ineffectiveMessages ?? 0,
    };
  }

  async getSatisfaction(
    query: DashboardIndicatorQueryDto,
  ): Promise<DashboardSatisfactionResponseDto> {
    const bounds = this.getBounds(query);
    const options = { includeInactive: true };
    const [population, rows] = await Promise.all([
      this.population(query, bounds, options),
      this.run<SurveyRow>(bounds, (p) => this.satisfactionQuery(p, query)),
    ]);
    const summary = (type: SurveyType): DashboardSurveySummaryDto => {
      const byRating = new Map<number, number>();
      for (const row of rows)
        if (row.type === type)
          byRating.set(Number(row.rating), Number(row.count));
      let responses = 0;
      let total = 0;
      for (const [rating, count] of byRating) {
        responses += count;
        total += rating * count;
      }
      return {
        average:
          responses === 0 ? null : Number((total / responses).toFixed(2)),
        responses,
        distribution: [1, 2, 3, 4, 5].map((rating) => ({
          label: String(rating),
          count: byRating.get(rating) ?? 0,
        })),
      };
    };

    return {
      meta: this.meta(
        query,
        bounds,
        population,
        'Satisfaccion: encuestas (1 a 5) respondidas dentro del periodo por pacientes de la poblacion, incluidos inactivos. Promedio y distribucion por calificacion.',
        {
          enrollment: 'c1: encuestas ENROLLMENT (llamada de enrolamiento).',
          threeMonths:
            'c2: encuestas THREE_MONTHS (a los 3 meses del enrolamiento).',
          talk: 'c3: encuestas TALK (charlas y talleres).',
          psychooncology: 'c4: encuestas PSYCHOONCOLOGY (sesiones).',
        },
        options,
      ),
      enrollment: summary(SurveyType.ENROLLMENT),
      threeMonths: summary(SurveyType.THREE_MONTHS),
      talk: summary(SurveyType.TALK),
      psychooncology: summary(SurveyType.PSYCHOONCOLOGY),
    };
  }

  /** Patient ids of the population, so the export matches the dashboard. */
  async cohortPatientIds(
    query: DashboardIndicatorQueryDto,
    bounds: IndicatorBounds,
    options: CohortOptions = {},
  ): Promise<string[]> {
    const rows = await this.run<{ patient_id: string }>(
      bounds,
      (p) =>
        `WITH ${this.cohortCtes(p, query, options)} SELECT patient_id FROM cohort`,
    );
    return rows.map((row) => row.patient_id);
  }

  getBounds(query: DashboardIndicatorQueryDto): IndicatorBounds {
    if (query.from || query.to) {
      if (!query.from || !query.to)
        throw new BadRequestException('Completa las dos fechas del rango.');
      if (query.period || query.year || query.month)
        throw new BadRequestException(
          'Elige un periodo o un rango de fechas, no ambos.',
        );
      if (query.from >= query.to)
        throw new BadRequestException(
          'La fecha «Desde» debe ser anterior a «Hasta».',
        );
      return this.boundsFromDates(query.from, query.to);
    }

    if (!query.period || query.year === undefined)
      throw new BadRequestException('Elige un periodo o un rango de fechas.');
    if (query.period === DashboardPeriod.MONTH && query.month === undefined)
      throw new BadRequestException('Elige el mes.');
    if (query.period === DashboardPeriod.YEAR && query.month !== undefined)
      throw new BadRequestException('El mes solo aplica al periodo mensual.');

    const month = query.period === DashboardPeriod.MONTH ? query.month! : 1;
    const fromDate = this.dateString(query.year, month);
    const toDate =
      query.period === DashboardPeriod.MONTH
        ? this.dateString(query.year, month + 1)
        : this.dateString(query.year + 1, 1);
    return this.boundsFromDates(fromDate, toDate);
  }

  boundsFromDates(fromDate: string, toDate: string): IndicatorBounds {
    return {
      fromAt: `${fromDate}T05:00:00.000Z`,
      toAt: `${toDate}T05:00:00.000Z`,
      fromDate,
      toDate,
    };
  }

  private dateString(year: number, month: number): string {
    return new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
  }

  private run<T>(
    bounds: IndicatorBounds,
    build: (params: SqlParams) => string,
  ): Promise<T[]> {
    const params = new SqlParams(bounds);
    const sql = build(params);
    return this.dataSource.query<T[]>(sql, params.values);
  }

  private async population(
    query: DashboardIndicatorQueryDto,
    bounds: IndicatorBounds,
    options: CohortOptions = {},
  ): Promise<PopulationCount> {
    const rows = await this.run<PopulationRow>(
      bounds,
      (p) => `
        WITH ${this.cohortCtes(p, query, options)}
        SELECT
          COUNT(*)::int AS count,
          COUNT(*) FILTER (WHERE enrolled_at < ${p.from})::int AS "enrolledBeforePeriod"
        FROM cohort
      `,
    );
    return {
      populationCount: Number(rows[0]?.count ?? 0),
      enrolledBeforePeriod: Number(rows[0]?.enrolledBeforePeriod ?? 0),
    };
  }

  private meta(
    query: DashboardIndicatorQueryDto,
    bounds: IndicatorBounds,
    population: PopulationCount,
    definition: string,
    definitions: Record<string, string>,
    options: CohortOptions = {},
  ): DashboardIndicatorMetaDto {
    const kind = query.population ?? DashboardPopulation.ALL_ACTIVE;
    const populationCopy =
      options.includeInactive && kind !== DashboardPopulation.ENROLLED_IN_PERIOD
        ? 'Pacientes enrolados antes del fin del periodo, activos o inactivos a esa fecha.'
        : POPULATION_DEFINITIONS[kind];
    return {
      from: bounds.fromDate,
      to: bounds.toDate,
      timezone: TIMEZONE,
      definition,
      definitions,
      population: populationCopy,
      populationCount: population.populationCount,
      enrolledBeforePeriod: population.enrolledBeforePeriod,
    };
  }

  private toDistributions(rows: DistributionRow[], categoryNames: string[]) {
    const categories = new Map<string, DashboardIndicatorDistributionDto>();
    for (const row of rows) {
      let distribution = categories.get(row.category);
      if (!distribution) {
        const known = Number(row.known ?? 0);
        const unknown = Number(row.unknown ?? 0);
        distribution = {
          items: [],
          known,
          unknown,
          population: known + unknown,
          coveragePct: this.coverage(known, unknown),
        };
        categories.set(row.category, distribution);
      }
      distribution.items.push({ label: row.label, count: Number(row.count) });
    }
    const distributions: Record<string, DashboardIndicatorDistributionDto> = {};
    for (const category of categoryNames)
      distributions[category] =
        categories.get(category) ?? this.emptyDistribution();
    return distributions;
  }

  private toMetrics(rows: MetricRow[]): Record<string, number> {
    const metrics: Record<string, number> = {};
    for (const row of rows) {
      if (row.value === null || row.value === undefined) continue;
      const parsed = Number(row.value);
      if (!Number.isNaN(parsed)) metrics[row.metric] = parsed;
    }
    return metrics;
  }

  private toNullableNumber(value: number | undefined): number | null {
    if (value === undefined || Number.isNaN(value)) return null;
    return Number(value.toFixed(2));
  }

  private emptyDistribution(): DashboardIndicatorDistributionDto {
    return { items: [], known: 0, unknown: 0, population: 0, coveragePct: 0 };
  }

  private coverage(known: number, unknown: number): number {
    const population = known + unknown;
    return population === 0
      ? 0
      : Number(((known / population) * 100).toFixed(2));
  }

  /** Shared filters (D3) over `patient` and `details`. */
  private filterPredicate(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
    options: { skipAgent?: boolean } = {},
  ): string {
    return patientFilterPredicate(
      (value, cast) => p.add(value, cast),
      query,
      options,
    );
  }

  /**
   * CTEs ending in `cohort (patient_id, enrolled_at, status_at_close,
   * reason_at_close, status_changed_at)`. The status at the period end is the
   * last patient_activity_events row before it; no event yet means active.
   */
  cohortCtes(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
    options: CohortOptions = {},
  ): string {
    const population = query.population ?? DashboardPopulation.ALL_ACTIVE;
    const conditions: string[] = [`first_enrollment.enrolled_at < ${p.to}`];
    if (population === DashboardPopulation.ENROLLED_IN_PERIOD)
      conditions.push(`first_enrollment.enrolled_at >= ${p.from}`);
    else if (!options.includeInactive)
      conditions.push(
        `COALESCE(activity.status, 'ACTIVE') IN ${ACTIVE_STATUSES}`,
      );
    if (population === DashboardPopulation.ACTIVE_IN_PERIOD)
      conditions.push(`(
        first_enrollment.enrolled_at >= ${p.from}
        OR EXISTS (
          SELECT 1 FROM follow_ups follow_up
          WHERE follow_up.subject_patient_id = patient.id
            AND follow_up.status = 'COMPLETED'
            AND follow_up.completed_at >= ${p.from}
            AND follow_up.completed_at < ${p.to}
        )
        OR EXISTS (
          SELECT 1 FROM psychooncology_appointments psycho
          WHERE psycho.patient_id = patient.id
            AND psycho.status = 'COMPLETED'
            AND COALESCE(psycho.completed_at, psycho.scheduled_at) >= ${p.from}
            AND COALESCE(psycho.completed_at, psycho.scheduled_at) < ${p.to}
        )
      )`);

    return `
      first_enrollment AS (
        SELECT enrollment.patient_id,
          MIN(COALESCE(enrollment.enrolled_on::timestamp AT TIME ZONE '${TIMEZONE}', enrollment.created_at)) AS enrolled_at
        FROM enrollments enrollment
        GROUP BY enrollment.patient_id
      ),
      activity_at_close AS (
        SELECT DISTINCT ON (event.patient_id)
          event.patient_id, event.status, event.reason, event.occurred_at
        FROM patient_activity_events event
        WHERE event.occurred_at < ${p.to}
        ORDER BY event.patient_id, event.occurred_at DESC, event.created_at DESC, event.id DESC
      ),
      cohort AS (
        SELECT
          patient.id AS patient_id,
          first_enrollment.enrolled_at,
          COALESCE(activity.status, 'ACTIVE') AS status_at_close,
          activity.reason AS reason_at_close,
          activity.occurred_at AS status_changed_at
        FROM patients patient
        JOIN first_enrollment ON first_enrollment.patient_id = patient.id
        LEFT JOIN patient_details details ON details.patient_id = patient.id
        LEFT JOIN activity_at_close activity ON activity.patient_id = patient.id
        WHERE patient.role = 'PATIENT'
          AND ${conditions.join('\n          AND ')}
          ${this.filterPredicate(p, query)}
      )
    `;
  }

  private distributionTail(excludeNotApplicable = true): string {
    const excluded = excludeNotApplicable
      ? `('${UNKNOWN_LABEL}', '${NOT_APPLICABLE_LABEL}')`
      : `('${UNKNOWN_LABEL}')`;
    return `
      counts AS (
        SELECT category, label, COUNT(*) AS count
        FROM values
        GROUP BY category, label
      )
      SELECT category, label, count,
        COALESCE(SUM(count) FILTER (WHERE label NOT IN ${excluded}) OVER (PARTITION BY category), 0) AS known,
        COALESCE(SUM(count) FILTER (WHERE label = '${UNKNOWN_LABEL}') OVER (PARTITION BY category), 0) AS unknown
      FROM counts
      ORDER BY category, count DESC, label ASC
    `;
  }

  private demographicsQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    return `
      WITH ${this.cohortCtes(p, query)}, primary_addresses AS (
        SELECT DISTINCT ON (address.patient_id)
          address.patient_id, address.district, address.province, address.department
        FROM patient_addresses address
        JOIN cohort ON cohort.patient_id = address.patient_id
        WHERE address.is_primary = true AND address.is_active = true
        ORDER BY address.patient_id, address.created_at DESC, address.id DESC
      ), current_insurance AS (
        SELECT DISTINCT ON (insurance.patient_id)
          insurance.patient_id, insurance.insurance_type, insurance.eps_provider
        FROM patient_insurance insurance
        JOIN cohort ON cohort.patient_id = insurance.patient_id
        WHERE insurance.is_current = true
        ORDER BY insurance.patient_id, insurance.created_at DESC, insurance.id DESC
      ), entry_insurance AS (
        SELECT DISTINCT ON (insurance.patient_id)
          insurance.patient_id, insurance.insurance_type
        FROM patient_insurance insurance
        JOIN cohort ON cohort.patient_id = insurance.patient_id
        ORDER BY insurance.patient_id, insurance.created_at ASC, insurance.id ASC
      ), patient_values AS (
        SELECT
          patient.birth_date,
          patient.gender,
          details.zone_type,
          details.education_level,
          details.native_language,
          details.requires_translation,
          details.is_working,
          address.district,
          address.province,
          address.department,
          insurance.insurance_type,
          insurance.eps_provider,
          entry.insurance_type AS entry_insurance_type,
          EXTRACT(YEAR FROM age((${p.toDate} - 1)::timestamp, patient.birth_date::timestamp))::integer AS age_years
        FROM cohort
        JOIN patients patient ON patient.id = cohort.patient_id
        LEFT JOIN patient_details details ON details.patient_id = patient.id
        LEFT JOIN primary_addresses address ON address.patient_id = patient.id
        LEFT JOIN current_insurance insurance ON insurance.patient_id = patient.id
        LEFT JOIN entry_insurance entry ON entry.patient_id = patient.id
      ), values AS (
        SELECT 'age' AS category,
          CASE
            WHEN birth_date IS NULL THEN '${UNKNOWN_LABEL}'
            WHEN age_years < 18 THEN 'Menor de 18'
            WHEN age_years BETWEEN 18 AND 29 THEN '18-29'
            WHEN age_years BETWEEN 30 AND 44 THEN '30-44'
            WHEN age_years BETWEEN 45 AND 59 THEN '45-59'
            ELSE '60+'
          END AS label
        FROM patient_values
        UNION ALL SELECT 'gender', COALESCE(NULLIF(BTRIM(gender), ''), '${UNKNOWN_LABEL}') FROM patient_values
        UNION ALL SELECT 'district', COALESCE(NULLIF(BTRIM(district), ''), '${UNKNOWN_LABEL}') FROM patient_values
        UNION ALL SELECT 'province', COALESCE(NULLIF(BTRIM(province), ''), '${UNKNOWN_LABEL}') FROM patient_values
        UNION ALL SELECT 'department', COALESCE(NULLIF(BTRIM(department), ''), '${UNKNOWN_LABEL}') FROM patient_values
        UNION ALL SELECT 'zoneType', COALESCE(NULLIF(BTRIM(zone_type), ''), '${UNKNOWN_LABEL}') FROM patient_values
        UNION ALL SELECT 'educationLevel', COALESCE(NULLIF(BTRIM(education_level), ''), '${UNKNOWN_LABEL}') FROM patient_values
        UNION ALL SELECT 'nativeLanguage', COALESCE(NULLIF(BTRIM(native_language), ''), '${UNKNOWN_LABEL}') FROM patient_values
        UNION ALL SELECT 'requiresTranslation',
          CASE WHEN requires_translation IS NULL THEN '${UNKNOWN_LABEL}' WHEN requires_translation THEN 'Si' ELSE 'No' END
        FROM patient_values
        UNION ALL SELECT 'isWorking',
          CASE WHEN is_working IS NULL THEN '${UNKNOWN_LABEL}' WHEN is_working THEN 'Si' ELSE 'No' END
        FROM patient_values
        UNION ALL SELECT 'insuranceType', COALESCE(NULLIF(BTRIM(insurance_type), ''), '${UNKNOWN_LABEL}') FROM patient_values
        UNION ALL SELECT 'epsProvider',
          CASE
            WHEN insurance_type IS NULL THEN '${UNKNOWN_LABEL}'
            WHEN insurance_type <> 'EPS' THEN '${NOT_APPLICABLE_LABEL}'
            ELSE COALESCE(NULLIF(BTRIM(eps_provider), ''), '${UNKNOWN_LABEL}')
          END
        FROM patient_values
        UNION ALL SELECT 'insuranceTypeAtEnrollment',
          COALESCE(NULLIF(BTRIM(entry_insurance_type), ''), '${UNKNOWN_LABEL}')
        FROM patient_values
      ), ${this.distributionTail()}
    `;
  }

  /** Every current diagnosis and treatment of the cohort (F10). */
  private currentClinicalCtes(): string {
    return `
      current_diagnoses AS (
        SELECT diagnosis.patient_id, diagnosis.id, diagnosis.diagnosis,
          diagnosis.cancer_stage, diagnosis.diagnosis_specialty
        FROM patient_diagnoses diagnosis
        JOIN cohort ON cohort.patient_id = diagnosis.patient_id
        WHERE diagnosis.is_current = true
      ), current_treatments AS (
        SELECT treatment.*
        FROM patient_treatments treatment
        JOIN cohort ON cohort.patient_id = treatment.patient_id
        WHERE treatment.is_current = true
      )
    `;
  }

  private epidemiologyQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    return `
      WITH ${this.cohortCtes(p, query)}, ${this.currentClinicalCtes()},
      current_statuses AS (
        SELECT DISTINCT ON (status.patient_id)
          status.patient_id, status.status
        FROM patient_diagnostic_status_events status
        JOIN cohort ON cohort.patient_id = status.patient_id
        WHERE status.occurred_at < ${p.to}
        ORDER BY status.patient_id, status.occurred_at DESC, status.created_at DESC, status.id DESC
      ), diagnosis_rows AS (
        SELECT diagnosis.diagnosis, diagnosis.cancer_stage
        FROM cohort LEFT JOIN current_diagnoses diagnosis ON diagnosis.patient_id = cohort.patient_id
      ), treatment_rows AS (
        SELECT treatment.treatment_type, treatment.treatment_situation
        FROM cohort LEFT JOIN current_treatments treatment ON treatment.patient_id = cohort.patient_id
      ), values AS (
        SELECT 'currentDiagnoses' AS category, COALESCE(NULLIF(BTRIM(diagnosis), ''), '${UNKNOWN_LABEL}') AS label FROM diagnosis_rows
        UNION ALL SELECT 'currentCancerStages', COALESCE(NULLIF(BTRIM(cancer_stage), ''), '${UNKNOWN_LABEL}') FROM diagnosis_rows
        UNION ALL SELECT 'currentTreatmentTypes', COALESCE(NULLIF(BTRIM(treatment_type), ''), '${UNKNOWN_LABEL}') FROM treatment_rows
        UNION ALL SELECT 'currentTreatmentSituations', COALESCE(NULLIF(BTRIM(treatment_situation), ''), '${UNKNOWN_LABEL}') FROM treatment_rows
        UNION ALL SELECT 'currentDiagnosticStatuses', COALESCE(NULLIF(BTRIM(status.status), ''), '${UNKNOWN_LABEL}')
        FROM cohort LEFT JOIN current_statuses status ON status.patient_id = cohort.patient_id
      ), ${this.distributionTail(false)}
    `;
  }

  private epidemiologyCrossQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    return `
      WITH ${this.cohortCtes(p, query)}, ${this.currentClinicalCtes()},
      primary_addresses AS (
        SELECT DISTINCT ON (address.patient_id) address.patient_id, address.department
        FROM patient_addresses address
        JOIN cohort ON cohort.patient_id = address.patient_id
        WHERE address.is_primary = true AND address.is_active = true
        ORDER BY address.patient_id, address.created_at DESC, address.id DESC
      ), cross_rows AS (
        SELECT 'diagnosisByDepartment' AS category,
          COALESCE(NULLIF(BTRIM(diagnosis.diagnosis), ''), '${UNKNOWN_LABEL}') AS "row",
          COALESCE(NULLIF(BTRIM(address.department), ''), '${UNKNOWN_LABEL}') AS "column"
        FROM current_diagnoses diagnosis
        LEFT JOIN primary_addresses address ON address.patient_id = diagnosis.patient_id
        UNION ALL
        SELECT 'diagnosisByStage',
          COALESCE(NULLIF(BTRIM(diagnosis.diagnosis), ''), '${UNKNOWN_LABEL}'),
          COALESCE(NULLIF(BTRIM(diagnosis.cancer_stage), ''), '${UNKNOWN_LABEL}')
        FROM current_diagnoses diagnosis
      )
      SELECT category, "row", "column", COUNT(*)::int AS count
      FROM cross_rows
      GROUP BY category, "row", "column"
      ORDER BY category, count DESC, "row", "column"
    `;
  }

  private eventsQuery(p: SqlParams, query: DashboardIndicatorQueryDto): string {
    const deathDate = `COALESCE(event.deceased_at, ${limaDate('event.occurred_at')})`;
    return `
      WITH ${this.cohortCtes(p, query, { includeInactive: true })}
      SELECT metric, value FROM (
        SELECT 'deaths' AS metric, COUNT(*)::float AS value
        FROM cohort
        JOIN patients patient ON patient.id = cohort.patient_id
        WHERE (patient.deceased_at >= ${p.fromDate} AND patient.deceased_at < ${p.toDate})
          OR EXISTS (
            SELECT 1 FROM patient_activity_events event
            WHERE event.patient_id = cohort.patient_id
              AND event.reason = 'DECEASED'
              AND ${deathDate} >= ${p.fromDate}
              AND ${deathDate} < ${p.toDate}
          )
        UNION ALL
        SELECT 'diagnosticConfirmed', COUNT(DISTINCT event.patient_id)::float
        FROM patient_diagnostic_status_events event
        JOIN cohort ON cohort.patient_id = event.patient_id
        WHERE event.status = 'CONFIRMED'
          AND event.occurred_at >= ${p.from} AND event.occurred_at < ${p.to}
        UNION ALL
        SELECT 'diagnosticRuledOut', COUNT(DISTINCT event.patient_id)::float
        FROM patient_diagnostic_status_events event
        JOIN cohort ON cohort.patient_id = event.patient_id
        WHERE event.status = 'RULED_OUT'
          AND event.occurred_at >= ${p.from} AND event.occurred_at < ${p.to}
      ) metrics
    `;
  }

  private managementMetricsQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    const sepaStatusEvent = (status: string) => `
      SELECT COUNT(DISTINCT event.patient_id)::float
      FROM patient_diagnostic_status_events event
      JOIN cohort ON cohort.patient_id = event.patient_id
      WHERE event.status = '${status}'
        AND event.supported_by_sepa = true
        AND event.occurred_at >= ${p.from} AND event.occurred_at < ${p.to}
    `;
    return `
      WITH ${this.cohortCtes(p, query)}
      SELECT metric, value FROM (
        SELECT 'sisAffiliatedViaSepa' AS metric,
          COUNT(DISTINCT sis.patient_id)::float AS value
        FROM patient_sis_affiliation sis
        JOIN cohort ON cohort.patient_id = sis.patient_id
        WHERE sis.affiliated_via_sepa = true
          AND (sis.affiliated_at IS NULL OR sis.affiliated_at < ${p.to})
        UNION ALL
        SELECT 'essaludAffiliatedViaSepa',
          COUNT(DISTINCT insurance.patient_id)::float
        FROM patient_insurance insurance
        JOIN cohort ON cohort.patient_id = insurance.patient_id
        WHERE insurance.insurance_type = 'ESSALUD'
          AND insurance.affiliated_via_sepa = true
          AND (insurance.start_date IS NULL OR insurance.start_date < ${p.toDate})
        UNION ALL
        SELECT 'primaryCareViaSepa',
          COUNT(DISTINCT primary_care.patient_id)::float
        FROM (
          SELECT appointment.patient_id
          FROM patient_medical_appointments appointment
          JOIN cohort ON cohort.patient_id = appointment.patient_id
          WHERE appointment.is_current = true
            AND appointment.attended_via_sepa = true
          UNION
          SELECT symptom.patient_id
          FROM patient_symptom_reports symptom
          JOIN cohort ON cohort.patient_id = symptom.patient_id
          WHERE symptom.attended_primary_care_via_sepa = true
        ) primary_care
        UNION ALL
        SELECT 'referredViaSepa',
          COUNT(DISTINCT referred.patient_id)::float
        FROM (
          SELECT appointment.patient_id
          FROM patient_medical_appointments appointment
          JOIN cohort ON cohort.patient_id = appointment.patient_id
          WHERE appointment.is_current = true
            AND appointment.referred_via_sepa = true
          UNION
          SELECT symptom.patient_id
          FROM patient_symptom_reports symptom
          JOIN cohort ON cohort.patient_id = symptom.patient_id
          WHERE symptom.referred_via_sepa = true
        ) referred
        UNION ALL
        SELECT 'diagnosticRuledOutViaSepa', (${sepaStatusEvent('RULED_OUT')})
        UNION ALL
        SELECT 'diagnosticConfirmedViaSepa', (${sepaStatusEvent('CONFIRMED')})
        UNION ALL
        SELECT 'treatmentViaSepa',
          COUNT(DISTINCT treatment.patient_id)::float
        FROM patient_treatments treatment
        JOIN cohort ON cohort.patient_id = treatment.patient_id
        WHERE treatment.treatment_via_sepa = true
          AND (treatment.start_date IS NULL OR treatment.start_date < ${p.toDate})
        UNION ALL
        SELECT 'transportationViaSepa',
          COUNT(DISTINCT details.patient_id)::float
        FROM patient_details details
        JOIN cohort ON cohort.patient_id = details.patient_id
        WHERE details.transportation_via_sepa = true
        UNION ALL
        SELECT 'shelterViaSepa',
          COUNT(DISTINCT details.patient_id)::float
        FROM patient_details details
        JOIN cohort ON cohort.patient_id = details.patient_id
        WHERE details.shelter_via_sepa = true
      ) metrics
    `;
  }

  private managementDistributionsQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    return `
      WITH ${this.cohortCtes(p, query)}, ${this.currentClinicalCtes()},
      values AS (
        SELECT 'specialtyForDiagnosis' AS category,
          COALESCE(NULLIF(BTRIM(diagnosis.diagnosis_specialty), ''), '${UNKNOWN_LABEL}') AS label
        FROM cohort
        LEFT JOIN current_diagnoses diagnosis ON diagnosis.patient_id = cohort.patient_id
        UNION ALL
        SELECT 'transportationSepaProviders',
          CASE
            WHEN details.transportation_via_sepa IS DISTINCT FROM true THEN '${NOT_APPLICABLE_LABEL}'
            ELSE COALESCE(NULLIF(BTRIM(details.transportation_sepa_provider), ''), '${UNKNOWN_LABEL}')
          END
        FROM cohort
        LEFT JOIN patient_details details ON details.patient_id = cohort.patient_id
        UNION ALL
        SELECT 'shelterSepaProviders',
          CASE
            WHEN details.shelter_via_sepa IS DISTINCT FROM true THEN '${NOT_APPLICABLE_LABEL}'
            ELSE COALESCE(NULLIF(BTRIM(details.shelter_sepa_provider), ''), '${UNKNOWN_LABEL}')
          END
        FROM cohort
        LEFT JOIN patient_details details ON details.patient_id = cohort.patient_id
      ), ${this.distributionTail()}
    `;
  }

  private productivityMetricsQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    const milestone = (type: string) => `(
      SELECT patient_id, occurred_on FROM patient_clinical_milestones
      WHERE milestone_type = '${type}' AND occurred_on < ${p.toDate}
    )`;
    return `
      WITH ${this.cohortCtes(p, query)}, sis_days AS (
        SELECT ${limaDate('MIN(sis.affiliated_at)')} - ${limaDate('cohort.enrolled_at')} AS days
        FROM cohort
        JOIN patient_sis_affiliation sis ON sis.patient_id = cohort.patient_id
        WHERE sis.affiliated_via_sepa = true
          AND sis.affiliated_at IS NOT NULL
          AND sis.affiliated_at < ${p.to}
        GROUP BY cohort.patient_id, cohort.enrolled_at
      ), primary_care_days AS (
        SELECT confirmed.occurred_on - first_care.occurred_on AS days
        FROM cohort
        JOIN ${milestone('FIRST_PRIMARY_CARE')} first_care ON first_care.patient_id = cohort.patient_id
        JOIN ${milestone('DIAGNOSIS_CONFIRMED')} confirmed ON confirmed.patient_id = cohort.patient_id
        WHERE EXISTS (
          SELECT 1 FROM patient_health_phase_history phase
          WHERE phase.patient_id = cohort.patient_id
            AND phase.health_phase = 'SIGNS_AND_SYMPTOMS'
        ) OR EXISTS (
          SELECT 1 FROM patient_details details
          WHERE details.patient_id = cohort.patient_id
            AND details.health_phase = 'SIGNS_AND_SYMPTOMS'
        )
      ), treatment_days AS (
        SELECT started.occurred_on - confirmed.occurred_on AS days
        FROM cohort
        JOIN ${milestone('DIAGNOSIS_CONFIRMED')} confirmed ON confirmed.patient_id = cohort.patient_id
        JOIN ${milestone('TREATMENT_STARTED')} started ON started.patient_id = cohort.patient_id
      ), symptoms_days AS (
        SELECT MIN(outcome.occurred_on) - onset.occurred_on AS days
        FROM cohort
        JOIN ${milestone('SYMPTOMS_ONSET')} onset ON onset.patient_id = cohort.patient_id
        JOIN patient_clinical_milestones outcome
          ON outcome.patient_id = cohort.patient_id
         AND outcome.milestone_type IN ('DIAGNOSIS_CONFIRMED', 'DIAGNOSIS_RULED_OUT')
         AND outcome.occurred_on < ${p.toDate}
        GROUP BY cohort.patient_id, onset.occurred_on
      ), search_start AS (
        -- Ingreso en signos y sintomas: el evento SEARCHING se registra con la
        -- fecha del enrolamiento (la real, si es una carga historica). Sin el
        -- evento, el primer paso a SIGNS_AND_SYMPTOMS del historial de fases.
        SELECT entry.patient_id, MIN(entry.started_on) AS started_on
        FROM (
          SELECT event.patient_id, ${limaDate('event.occurred_at')} AS started_on
          FROM patient_diagnostic_status_events event
          WHERE event.status = 'SEARCHING'
          UNION ALL
          SELECT phase.patient_id, ${limaDate('phase.changed_at')}
          FROM patient_health_phase_history phase
          WHERE phase.health_phase = 'SIGNS_AND_SYMPTOMS'
        ) entry
        JOIN cohort ON cohort.patient_id = entry.patient_id
        GROUP BY entry.patient_id
      ), search_results AS (
        -- Solo fechas reales del hecho, nunca la del registro: fecha del hecho
        -- del resultado; para registros previos, la fecha de diagnostico
        -- (encontrado) o la del diagnostico no oncologico (descartado) si no
        -- es el dia en que se guardo, que era su valor por defecto. Sin fecha
        -- real, el resultado no entra en el promedio.
        SELECT event.patient_id, event.status,
          COALESCE(
            event.fact_date,
            CASE WHEN event.status = 'CONFIRMED' THEN diagnosis.diagnosis_date END,
            CASE WHEN event.status = 'RULED_OUT' THEN (
              SELECT MIN(non_oncological.occurred_on)
              FROM patient_non_oncological_follow_ups non_oncological
              WHERE non_oncological.diagnostic_status_event_id = event.id
                AND non_oncological.occurred_on <> ${limaDate('non_oncological.created_at')}
            ) END
          ) AS result_on
        FROM patient_diagnostic_status_events event
        JOIN cohort ON cohort.patient_id = event.patient_id
        LEFT JOIN patient_diagnoses diagnosis ON diagnosis.id = event.diagnosis_id
        WHERE event.status IN ('CONFIRMED', 'RULED_OUT', 'SUSPECTED')
      ), search_days AS (
        SELECT result.status, MIN(result.result_on) - start.started_on AS days
        FROM search_start start
        JOIN search_results result ON result.patient_id = start.patient_id
        WHERE result.result_on < ${p.toDate}
        GROUP BY start.patient_id, start.started_on, result.status
      ), benefits AS (
        SELECT
          EXISTS (
            SELECT 1 FROM follow_ups follow_up
            WHERE follow_up.subject_patient_id = cohort.patient_id
              AND follow_up.status = 'COMPLETED'
              AND follow_up.purpose <> 'ENROLLMENT'
              AND COALESCE(follow_up.completed_at, follow_up.scheduled_at) < ${p.to}
          ) AS has_support,
          EXISTS (
            SELECT 1 FROM psychooncology_appointments psycho
            WHERE psycho.patient_id = cohort.patient_id
              AND psycho.status = 'COMPLETED'
              AND COALESCE(psycho.completed_at, psycho.scheduled_at) < ${p.to}
          ) AS has_psycho,
          (COALESCE(details.attended_educational_talk, false) OR EXISTS (
            SELECT 1 FROM patient_sepa_workshop_responses response
            CROSS JOIN LATERAL jsonb_array_elements(response.workshops) AS workshop(entry)
            WHERE response.patient_id = cohort.patient_id
              AND response.attended
              AND (workshop.entry->>'occurredOn')::date < ${p.toDate}
          )) AS has_talk
        FROM cohort
        LEFT JOIN patient_details details ON details.patient_id = cohort.patient_id
      )
      SELECT metric, value FROM (
        SELECT 'avgDaysEnrollmentToSis' AS metric, AVG(days)::float AS value FROM sis_days WHERE days >= 0
        UNION ALL
        SELECT 'avgDaysPrimaryCareToDiagnosis', AVG(days)::float FROM primary_care_days WHERE days >= 0
        UNION ALL
        SELECT 'avgDaysDiagnosisToTreatment', AVG(days)::float FROM treatment_days WHERE days >= 0
        UNION ALL
        SELECT 'avgDaysSymptomsToDiagnosis', AVG(days)::float FROM symptoms_days WHERE days >= 0
        UNION ALL
        SELECT 'avgDaysSearchToConfirmed', AVG(days)::float FROM search_days WHERE status = 'CONFIRMED' AND days >= 0
        UNION ALL
        SELECT 'searchToConfirmedPatients', COUNT(*)::float FROM search_days WHERE status = 'CONFIRMED' AND days >= 0
        UNION ALL
        SELECT 'avgDaysSearchToRuledOut', AVG(days)::float FROM search_days WHERE status = 'RULED_OUT' AND days >= 0
        UNION ALL
        SELECT 'searchToRuledOutPatients', COUNT(*)::float FROM search_days WHERE status = 'RULED_OUT' AND days >= 0
        UNION ALL
        SELECT 'avgDaysSearchToSuspected', AVG(days)::float FROM search_days WHERE status = 'SUSPECTED' AND days >= 0
        UNION ALL
        SELECT 'searchToSuspectedPatients', COUNT(*)::float FROM search_days WHERE status = 'SUSPECTED' AND days >= 0
        UNION ALL
        SELECT 'activePatients', COUNT(*)::float FROM cohort
        WHERE status_at_close IN ${ACTIVE_STATUSES}
        UNION ALL
        SELECT 'benefitSupport', COUNT(*) FILTER (WHERE has_support)::float FROM benefits
        UNION ALL
        SELECT 'benefitPsychooncology', COUNT(*) FILTER (WHERE has_psycho)::float FROM benefits
        UNION ALL
        SELECT 'benefitEducationalTalks', COUNT(*) FILTER (WHERE has_talk)::float FROM benefits
        UNION ALL
        SELECT 'allThreeBenefits',
          COUNT(*) FILTER (WHERE has_support AND has_psycho AND has_talk)::float
        FROM benefits
      ) metrics
    `;
  }

  private adherenceMetricsQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    return `
      WITH ${this.cohortCtes(p, query)}, ${this.currentClinicalCtes()},
      session_totals AS (
        SELECT
          COALESCE(SUM(completed_sessions), 0)::float AS completed,
          COALESCE(SUM(scheduled_sessions), 0)::float AS scheduled
        FROM current_treatments
        WHERE completed_sessions IS NOT NULL
          AND scheduled_sessions IS NOT NULL
          AND scheduled_sessions > 0
          AND treatment_type IN ${CHEMO_RADIO_TYPES}
      )
      SELECT metric, value FROM (
        SELECT 'chemoRadioCompliancePct' AS metric,
          CASE
            WHEN session_totals.scheduled = 0 THEN 0
            ELSE ROUND(((session_totals.completed / session_totals.scheduled) * 100.0)::numeric, 2)::float
          END AS value
        FROM session_totals
        UNION ALL
        SELECT 'hormonalCompleted', COUNT(DISTINCT patient_id)::float
        FROM current_treatments
        WHERE treatment_type = ${HORMONAL_TYPE} AND hormonal_treatment_completed = true
        UNION ALL
        SELECT 'hormonalPatients', COUNT(DISTINCT patient_id)::float
        FROM current_treatments
        WHERE treatment_type = ${HORMONAL_TYPE}
        UNION ALL
        SELECT 'withAccessBarriers', COUNT(DISTINCT patient_id)::float
        FROM current_treatments
        WHERE access_barrier_code IS NOT NULL
        UNION ALL
        SELECT 'orientedRegardingBarriers', COUNT(DISTINCT patient_id)::float
        FROM current_treatments
        WHERE oriented_regarding_barriers = true
        UNION ALL
        SELECT 'abandonedWithBarriers', COUNT(DISTINCT patient_id)::float
        FROM current_treatments
        WHERE treatment_situation = 'ABANDONADO'
          AND NULLIF(BTRIM(treatment_abandonment_reason), '') IS NOT NULL
        UNION ALL
        SELECT 'interruptedAdverseReaction', COUNT(DISTINCT patient_id)::float
        FROM current_treatments
        WHERE treatment_situation = 'SUSPENDIDO'
          AND interruption_reason = 'ADVERSE_REACTION'
        UNION ALL
        SELECT 'palliativeNoActiveTreatment', COUNT(DISTINCT details.patient_id)::float
        FROM patient_details details
        JOIN cohort ON cohort.patient_id = details.patient_id
        WHERE details.health_subcategory = 'PALLIATIVE_NO_ACTIVE_TREATMENT'
      ) metrics
    `;
  }

  private adherenceDistributionsQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    return `
      WITH ${this.cohortCtes(p, query)}, ${this.currentClinicalCtes()},
      values AS (
        SELECT 'treatmentAbandonmentReasons' AS category,
          COALESCE(NULLIF(BTRIM(treatment_abandonment_reason), ''), '${UNKNOWN_LABEL}') AS label
        FROM current_treatments
        WHERE treatment_situation = 'ABANDONADO'
      ), ${this.distributionTail(false)}
    `;
  }

  private abandonmentMetricsQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    const count = (reason: string) =>
      `COUNT(*) FILTER (WHERE reason_at_close = '${reason}')::float`;
    return `
      WITH ${this.cohortCtes(p, query, { includeInactive: true })},
      dropouts AS (SELECT * FROM cohort WHERE status_at_close = 'INACTIVE')
      SELECT metric, value FROM (
        SELECT 'voluntary' AS metric, ${count('VOLUNTARY')} AS value FROM dropouts
        UNION ALL SELECT 'unlocatable', ${count('UNLOCATABLE')} FROM dropouts
        UNION ALL SELECT 'deceased', ${count('DECEASED')} FROM dropouts
        UNION ALL SELECT 'transferredOut', ${count('TRANSFERRED_OUT')} FROM dropouts
        UNION ALL SELECT 'other', ${count('OTHER')} FROM dropouts
        UNION ALL SELECT 'dropoutsInPeriod',
          COUNT(*) FILTER (WHERE status_changed_at >= ${p.from})::float FROM dropouts
        UNION ALL SELECT 'reenrolledInPeriod', COUNT(DISTINCT r.patient_id)::float
          FROM follow_up_reenrollments r
          JOIN cohort ON cohort.patient_id = r.patient_id
          WHERE r.created_at >= ${p.from} AND r.created_at < ${p.to}
      ) metrics
    `;
  }

  private abandonmentDistributionsQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    return `
      WITH ${this.cohortCtes(p, query, { includeInactive: true })},
      values AS (
        SELECT 'dropoutReasons' AS category,
          COALESCE(NULLIF(BTRIM(reason_at_close), ''), '${UNKNOWN_LABEL}') AS label
        FROM cohort
        WHERE status_at_close = 'INACTIVE'
      ), ${this.distributionTail(false)}
    `;
  }

  private programStatusQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    const active = `status_at_close IN ${ACTIVE_STATUSES}`;
    const phase = (value: string) =>
      `COUNT(*) FILTER (WHERE ${active} AND details.health_phase = '${value}')::float`;
    return `
      WITH ${this.cohortCtes(p, query, { includeInactive: true })}
      SELECT metric, value FROM (
        SELECT
          COUNT(*)::float AS total,
          COUNT(*) FILTER (WHERE ${active})::float AS active,
          ${phase('CANCER_DIAGNOSIS')} AS "cancerDiagnosis",
          ${phase('SIGNS_AND_SYMPTOMS')} AS "signsAndSymptoms",
          ${phase('ANNUAL_CHECKUP')} AS "annualCheckup",
          COUNT(*) FILTER (WHERE ${active} AND details.health_phase IS NULL)::float AS "unknownPhase",
          COUNT(*) FILTER (WHERE status_at_close = 'INACTIVE' AND reason_at_close = 'DECEASED')::float AS deceased,
          COUNT(*) FILTER (WHERE status_at_close = 'INACTIVE' AND reason_at_close IS DISTINCT FROM 'DECEASED')::float AS dropout
        FROM cohort
        LEFT JOIN patient_details details ON details.patient_id = cohort.patient_id
      ) counts
      CROSS JOIN LATERAL (VALUES
        ('total', total), ('active', active),
        ('cancerDiagnosis', "cancerDiagnosis"),
        ('signsAndSymptoms', "signsAndSymptoms"),
        ('annualCheckup', "annualCheckup"),
        ('unknownPhase', "unknownPhase"),
        ('deceased', deceased), ('dropout', dropout)
      ) metrics(metric, value)
    `;
  }

  private daysBetween(fromDate: string, toDate: string): number {
    return Math.round(
      (Date.parse(`${toDate}T00:00:00Z`) -
        Date.parse(`${fromDate}T00:00:00Z`)) /
        86_400_000,
    );
  }

  /**
   * CTE `attempts` (calls and WhatsApp attempts of the period, with the
   * filters of D3). The agent filter applies to the follow-up, not to the
   * generic patient EXISTS. `is_orientation`: prospect (UNENROLLED) whose
   * follow-up has a social referral.
   */
  private monitoringAttemptsCte(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    const agent = query.agentId
      ? `AND follow_up.agent_id = ${p.add(query.agentId, 'uuid')}`
      : '';
    return `
      attempts AS (
        SELECT
          attempt.patient_id,
          attempt.channel,
          attempt.outcome,
          attempt.occurred_at,
          (
            patient.status = 'UNENROLLED'
            AND EXISTS (
              SELECT 1 FROM patient_social_referrals referral
              WHERE referral.follow_up_id = attempt.follow_up_id
            )
          ) AS is_orientation
        FROM follow_up_attempts attempt
        JOIN follow_ups follow_up ON follow_up.id = attempt.follow_up_id
        JOIN patients patient ON patient.id = attempt.patient_id
        LEFT JOIN patient_details details ON details.patient_id = patient.id
        WHERE attempt.occurred_at >= ${p.from}
          AND attempt.occurred_at < ${p.to}
          AND attempt.channel IN ('CALL', 'VIDEO_CALL', 'WHATSAPP')
          AND patient.role = 'PATIENT'
          ${agent}
          ${this.filterPredicate(p, query, { skipAgent: true })}
        UNION ALL
        SELECT coalesce(prospect.patient_id,prospect.id), interaction.channel,
          CASE WHEN interaction.outcome IN ('NO_ANSWER','WRONG_NUMBER','REJECTED')
            THEN interaction.outcome ELSE 'CONTACTED' END,
          interaction.occurred_at, interaction.outcome='ORIENTATION'
        FROM prospect_interactions interaction
        JOIN prospects prospect ON prospect.id=interaction.prospect_id
        LEFT JOIN patients patient ON patient.id=prospect.patient_id
        LEFT JOIN patient_details details ON details.patient_id=patient.id
        WHERE interaction.occurred_at >= ${p.from} AND interaction.occurred_at < ${p.to}
          AND interaction.channel IN ('CALL','VIDEO_CALL','WHATSAPP')
          ${query.agentId ? `AND interaction.agent_id = ${p.add(query.agentId, 'uuid')}` : ''}
          ${this.filterPredicate(p, query, { skipAgent: true })}
      )
    `;
  }

  private monitoringQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    const call = `channel IN ('CALL', 'VIDEO_CALL')`;
    const message = `channel = 'WHATSAPP'`;
    const reminderAgent = query.agentId
      ? `AND reminder.assigned_agent_id = ${p.add(query.agentId, 'uuid')}`
      : '';
    return `
      WITH ${this.monitoringAttemptsCte(p, query)},
      reminders_sent AS (
        SELECT COUNT(*)::float AS total
        FROM reminders reminder
        JOIN patients patient ON patient.id = reminder.subject_patient_id
        LEFT JOIN patient_details details ON details.patient_id = patient.id
        WHERE reminder.sent_at >= ${p.from}
          AND reminder.sent_at < ${p.to}
          AND patient.role = 'PATIENT'
          ${reminderAgent}
          ${this.filterPredicate(p, query, { skipAgent: true })}
      )
      SELECT metric, value FROM (
        SELECT
          COUNT(*) FILTER (WHERE ${call})::float AS calls,
          COUNT(*) FILTER (WHERE ${call} AND outcome = 'CONTACTED')::float AS "effectiveCalls",
          COUNT(*) FILTER (WHERE ${call} AND outcome = 'CONTACTED' AND is_orientation)::float AS "orientationCalls",
          COUNT(*) FILTER (WHERE ${call} AND outcome = 'NO_ANSWER')::float AS "unansweredCalls",
          COUNT(*) FILTER (WHERE ${call} AND outcome IN ('WRONG_NUMBER', 'REJECTED'))::float AS "otherFailedCalls",
          COUNT(*) FILTER (WHERE ${message} AND outcome = 'CONTACTED' AND NOT is_orientation)::float AS "effectiveFollowUpMessages",
          COUNT(*) FILTER (WHERE ${message} AND outcome = 'CONTACTED' AND is_orientation)::float AS "orientationMessages",
          COUNT(*) FILTER (WHERE ${message} AND outcome <> 'CONTACTED')::float AS "ineffectiveMessages",
          COUNT(DISTINCT patient_id)::float AS "contactedPatients",
          (SELECT total FROM reminders_sent) AS "remindersSent"
        FROM attempts
      ) counts
      CROSS JOIN LATERAL (VALUES
        ('calls', calls),
        ('effectiveCalls', "effectiveCalls"),
        ('orientationCalls', "orientationCalls"),
        ('unansweredCalls', "unansweredCalls"),
        ('otherFailedCalls', "otherFailedCalls"),
        ('effectiveFollowUpMessages', "effectiveFollowUpMessages"),
        ('orientationMessages', "orientationMessages"),
        ('ineffectiveMessages', "ineffectiveMessages"),
        ('contactedPatients', "contactedPatients"),
        ('remindersSent', "remindersSent")
      ) metrics(metric, value)
    `;
  }

  private callsByDayQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    return `
      WITH ${this.monitoringAttemptsCte(p, query)},
      per_day AS (
        SELECT ${limaDate('occurred_at')} AS day, COUNT(*)::int AS count
        FROM attempts
        WHERE channel IN ('CALL', 'VIDEO_CALL')
        GROUP BY 1
      )
      SELECT
        TO_CHAR(series.day, 'YYYY-MM-DD') AS date,
        COALESCE(per_day.count, 0)::int AS count
      FROM generate_series(
        ${p.fromDate},
        ${p.toDate} - 1,
        INTERVAL '1 day'
      ) AS series(day)
      LEFT JOIN per_day ON per_day.day = series.day::date
      ORDER BY series.day
    `;
  }

  private satisfactionQuery(
    p: SqlParams,
    query: DashboardIndicatorQueryDto,
  ): string {
    return `
      WITH ${this.cohortCtes(p, query, { includeInactive: true })}
      SELECT survey.type, survey.rating, COUNT(*)::int AS count
      FROM surveys survey
      JOIN cohort ON cohort.patient_id = survey.patient_id
      WHERE survey.answered_at >= ${p.from} AND survey.answered_at < ${p.to}
        AND survey.rating BETWEEN 1 AND 5
        AND survey.hidden_at IS NULL
      GROUP BY survey.type, survey.rating
    `;
  }
}
