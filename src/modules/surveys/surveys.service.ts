import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, IsNull, Repository } from 'typeorm';
import { Survey, SurveyType } from '../../database/entities/survey.entity';
import { ChangeLog } from '../../database/entities/change-log.entity';
import { Patient } from '../../database/entities/patient.entity';
import { PatientRole } from '../../database/entities/patient-role.enum';
import { FollowUp } from '../../database/entities/follow-up.entity';
import { PsychooncologyAppointment } from '../../database/entities/psychooncology-appointment.entity';
import { PatientDetails } from '../../database/entities/patient-details.entity';
import { PatientHealthPhase } from '../../database/entities/patient-health-phase.enum';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../../database/entities/user-role.enum';
import { Agent } from '../../database/entities/agent.entity';
import { CreateSurveyDto } from './dto/create-survey.dto';
import { ListSurveysDto } from './dto/list-surveys.dto';
import { SurveyScriptQueryDto } from './dto/survey-script-query.dto';
import { UpdateSurveyDto } from './dto/update-survey.dto';
import {
  PatientPendingSurveyDto,
  PendingSurveyDto,
  SurveyHistoryEntryDto,
  SurveyResponseDto,
  PendingThreeMonthSurveyDto,
  SurveyScriptResponseDto,
} from './dto/survey-response.dto';
import { SurveyScriptVariant, surveyScript } from './survey-scripts';

const THREE_MONTHS_DAYS = 90;
const PSYCHOONCOLOGY_SESSIONS = 4;
const SEPA_NAVIGATION_EVERY_DAYS = 90;
const WITH_USERS = { actor: true, updatedBy: true, hiddenBy: true } as const;
/** Bookkeeping columns left out of the history view. */
const HISTORY_NOISE = new Set([
  'updated_at',
  'updated_by_user_id',
  'hidden_by_user_id',
]);

export function toSurveyResponse(survey: Survey): SurveyResponseDto {
  return {
    id: survey.id,
    patientId: survey.patientId,
    type: survey.type,
    rating: survey.rating,
    navigationAnswer: survey.navigationAnswer,
    comment: survey.comment,
    channel: survey.channel,
    answeredAt: survey.answeredAt,
    followUpId: survey.followUpId,
    psychooncologyAppointmentId: survey.psychooncologyAppointmentId,
    actorUserId: survey.actorUserId,
    actorEmail: survey.actor?.email ?? null,
    createdAt: survey.createdAt,
    updatedAt: survey.updatedAt,
    updatedByEmail: survey.updatedBy?.email ?? null,
    hiddenAt: survey.hiddenAt,
    hiddenByEmail: survey.hiddenBy?.email ?? null,
    hiddenReason: survey.hiddenReason,
  };
}

function assertAnswerFitsType(
  type: SurveyType,
  answer: { rating?: number | null; navigationAnswer?: unknown },
) {
  if (type === SurveyType.SEPA_NAVIGATION) {
    if (answer.rating != null)
      throw new BadRequestException(
        'La encuesta de navegación SEPA no lleva calificación del 1 al 5.',
      );
  } else if (answer.navigationAnswer != null) {
    throw new BadRequestException(
      'Solo la encuesta de navegación SEPA lleva respuesta Sí, mucho / Sí, un poco / No.',
    );
  }
}

@Injectable()
export class SurveysService {
  constructor(
    @InjectRepository(Survey) private readonly surveys: Repository<Survey>,
    private readonly dataSource: DataSource,
  ) {}

  async create(input: CreateSurveyDto, user: User): Promise<SurveyResponseDto> {
    assertAnswerFitsType(input.type, input);
    const id = await this.dataSource.transaction(async (manager) => {
      const patient = await manager
        .getRepository(Patient)
        .findOne({ where: { id: input.patientId } });
      if (!patient || patient.role !== PatientRole.PATIENT)
        throw new NotFoundException('No se encontró el paciente.');
      if (
        input.followUpId &&
        !(await manager.getRepository(FollowUp).existsBy({
          id: input.followUpId,
          subjectPatientId: input.patientId,
        }))
      )
        throw new NotFoundException('No se encontró el seguimiento.');
      if (input.psychooncologyAppointmentId) {
        if (input.type !== SurveyType.PSYCHOONCOLOGY)
          throw new BadRequestException(
            'La sesión solo se vincula a encuestas de psicooncología.',
          );
        if (
          !(await manager.getRepository(PsychooncologyAppointment).existsBy({
            id: input.psychooncologyAppointmentId,
            patientId: input.patientId,
          }))
        )
          throw new NotFoundException(
            'No se encontró la cita de psicooncología.',
          );
        if (
          await manager.getRepository(Survey).existsBy({
            psychooncologyAppointmentId: input.psychooncologyAppointmentId,
          })
        )
          throw new BadRequestException(
            'Esta sesión de psicooncología ya tiene encuesta.',
          );
      }
      const repository = manager.getRepository(Survey);
      const saved = await repository.save(
        repository.create({
          patientId: input.patientId,
          type: input.type,
          rating:
            input.type === SurveyType.SEPA_NAVIGATION
              ? null
              : (input.rating ?? null),
          navigationAnswer:
            input.type === SurveyType.SEPA_NAVIGATION
              ? (input.navigationAnswer ?? null)
              : null,
          comment: input.comment?.trim() || null,
          channel: input.channel,
          answeredAt: input.answeredAt
            ? new Date(input.answeredAt)
            : new Date(),
          followUpId: input.followUpId ?? null,
          psychooncologyAppointmentId:
            input.psychooncologyAppointmentId ?? null,
          actorUserId: user.id,
        }),
      );
      return saved.id;
    });
    return this.findOneResponse(id);
  }

  /** Corrects a survey entered with a wrong answer, channel or date. */
  async update(
    id: string,
    input: UpdateSurveyDto,
    user: User,
  ): Promise<SurveyResponseDto> {
    const survey = await this.findVisible(id);
    assertAnswerFitsType(survey.type, input);
    const changes: Partial<Survey> = {};
    if (input.rating !== undefined) changes.rating = input.rating;
    if (input.navigationAnswer !== undefined)
      changes.navigationAnswer = input.navigationAnswer;
    if (input.comment !== undefined)
      changes.comment = input.comment?.trim() || null;
    if (input.channel !== undefined) changes.channel = input.channel;
    if (input.answeredAt !== undefined)
      changes.answeredAt = new Date(input.answeredAt);
    if (Object.keys(changes).length > 0)
      // In a transaction so the audit trigger stamps the actor.
      await this.dataSource.transaction((manager) =>
        manager.update(
          Survey,
          { id },
          { ...changes, updatedByUserId: user.id },
        ),
      );
    return this.findOneResponse(id);
  }

  /**
   * Hides a survey entered by mistake. The row stays (with who hid it and
   * why) but no longer counts in pending lists, the dashboard or exports.
   */
  async hide(
    id: string,
    reason: string | undefined,
    user: User,
  ): Promise<SurveyResponseDto> {
    await this.findVisible(id);
    await this.dataSource.transaction((manager) =>
      manager.update(
        Survey,
        { id },
        {
          hiddenAt: new Date(),
          hiddenByUserId: user.id,
          hiddenReason: reason?.trim() || null,
        },
      ),
    );
    return this.findOneResponse(id);
  }

  /** Every change of the survey, newest first, from change_log. */
  async history(id: string): Promise<SurveyHistoryEntryDto[]> {
    if (!(await this.surveys.existsBy({ id })))
      throw new NotFoundException('No se encontró la encuesta.');
    const { entities, raw } = await this.dataSource
      .getRepository(ChangeLog)
      .createQueryBuilder('change')
      .leftJoin(User, 'actor', 'actor.id = change.actor_user_id')
      .addSelect('actor.email', 'actor_email')
      .where('change.entity_type = :type AND change.entity_id = :id', {
        type: 'surveys',
        id,
      })
      .orderBy('change.changed_at', 'DESC')
      .addOrderBy('change.id', 'DESC')
      .getRawAndEntities<{ actor_email: string | null }>();
    return entities
      .map((entry, index) => ({
        changedAt: entry.changedAt,
        operation: entry.operation,
        field: entry.field,
        oldValue: entry.oldValue,
        newValue: entry.newValue,
        actorEmail: raw[index]?.actor_email ?? null,
      }))
      .filter((entry) => !entry.field || !HISTORY_NOISE.has(entry.field));
  }

  private async findVisible(id: string): Promise<Survey> {
    const survey = await this.surveys.findOneBy({ id, hiddenAt: IsNull() });
    if (!survey) throw new NotFoundException('No se encontró la encuesta.');
    return survey;
  }

  private async findOneResponse(id: string): Promise<SurveyResponseDto> {
    const survey = await this.surveys.findOne({
      where: { id },
      relations: WITH_USERS,
    });
    if (!survey) throw new NotFoundException('No se encontró la encuesta.');
    return toSurveyResponse(survey);
  }

  async findAll(
    filters: ListSurveysDto,
    onlyType?: SurveyType,
  ): Promise<SurveyResponseDto[]> {
    if (onlyType && filters.type && filters.type !== onlyType) return [];
    const where: FindOptionsWhere<Survey> = {};
    if (!filters.includeHidden) where.hiddenAt = IsNull();
    if (filters.patientId) where.patientId = filters.patientId;
    if (filters.type ?? onlyType) where.type = (filters.type ?? onlyType)!;
    if (filters.psychooncologyAppointmentId)
      where.psychooncologyAppointmentId = filters.psychooncologyAppointmentId;
    const surveys = await this.surveys.find({
      where,
      relations: WITH_USERS,
      order: { answeredAt: 'DESC' },
      take: 500,
    });
    return surveys.map(toSurveyResponse);
  }

  async script(query: SurveyScriptQueryDto): Promise<SurveyScriptResponseDto> {
    let name = '';
    let variant = query.variant ?? null;
    if (query.patientId) {
      const patient = await this.dataSource
        .getRepository(Patient)
        .findOne({ where: { id: query.patientId } });
      if (!patient) throw new NotFoundException('No se encontró el paciente.');
      name = patient.fullName.split(' ')[0] ?? '';
      if (!variant && query.type === SurveyType.ENROLLMENT) {
        const details = await this.dataSource
          .getRepository(PatientDetails)
          .findOne({ where: { patientId: query.patientId } });
        variant =
          details?.healthPhase === PatientHealthPhase.SIGNS_AND_SYMPTOMS
            ? SurveyScriptVariant.SIGNS_AND_SYMPTOMS
            : SurveyScriptVariant.DIAGNOSED;
      }
    }
    if (query.type !== SurveyType.ENROLLMENT) variant = null;
    else variant ??= SurveyScriptVariant.DIAGNOSED;
    return {
      type: query.type,
      variant,
      text: surveyScript(
        query.type,
        variant ?? SurveyScriptVariant.DIAGNOSED,
        name,
      ),
    };
  }

  /** Active patients enrolled 90+ days ago without a THREE_MONTHS survey. */
  async pendingThreeMonths(): Promise<PendingThreeMonthSurveyDto[]> {
    const rows = await this.pendingRows(SurveyType.THREE_MONTHS, null, null);
    return rows.map((row) => ({
      patientId: row.patient_id,
      fullName: row.full_name,
      documentNumber: row.dni,
      primaryPhone: row.primary_phone,
      enrolledOn: row.since!,
      daysSinceEnrollment: Number(row.days),
    }));
  }

  /** Patients pending a survey of `type`, oldest trigger first. */
  async pending(type: SurveyType, user: User): Promise<PendingSurveyDto[]> {
    let agentId: string | null = null;
    if (type === SurveyType.ENROLLMENT && user.role === UserRole.AGENT) {
      const agent = await this.dataSource
        .getRepository(Agent)
        .findOne({ where: { userId: user.id } });
      if (!agent) return [];
      agentId = agent.id;
    }
    const rows = await this.pendingRows(type, agentId, null);
    return rows.map((row) => ({
      patientId: row.patient_id,
      fullName: row.full_name,
      documentNumber: row.dni,
      primaryPhone: row.primary_phone,
      since: row.since,
      detail: row.detail,
    }));
  }

  /** Survey types the patient is due for, in the order of SurveyType. */
  async pendingForPatient(
    patientId: string,
  ): Promise<PatientPendingSurveyDto[]> {
    if (
      !(await this.dataSource
        .getRepository(Patient)
        .existsBy({ id: patientId, role: PatientRole.PATIENT }))
    )
      throw new NotFoundException('No se encontró el paciente.');
    const result: PatientPendingSurveyDto[] = [];
    for (const type of Object.values(SurveyType)) {
      const [row] = await this.pendingRows(type, null, patientId);
      if (row) result.push({ type, since: row.since, detail: row.detail });
    }
    return result;
  }

  /**
   * One row per patient pending a survey of `type`. Hidden surveys do not
   * count as answered. `agentId` scopes ENROLLMENT to the enrolling agent;
   * `patientId` restricts the result to one patient.
   */
  private async pendingRows(
    type: SurveyType,
    agentId: string | null,
    patientId: string | null,
  ): Promise<PendingRow[]> {
    const today = `(now() AT TIME ZONE 'America/Lima')::date`;
    const noSurvey = (alias: string) => `
      NOT EXISTS (
        SELECT 1 FROM surveys survey
        WHERE survey.patient_id = ${alias}.id AND survey.type = '${type}'
          AND survey.hidden_at IS NULL
      )`;
    const firstEnrollment = `
      first_enrollment AS (
        SELECT patient_id,
          MIN(COALESCE(enrolled_on, (created_at AT TIME ZONE 'America/Lima')::date)) AS enrolled_on
        FROM enrollments
        GROUP BY patient_id
      )`;
    // $1 is always the patient filter.
    const params: unknown[] = [patientId];
    const onePatient = `($1::uuid IS NULL OR patient.id = $1::uuid)`;
    let sql: string;

    if (type === SurveyType.ENROLLMENT) {
      params.push(agentId);
      sql = `
        SELECT DISTINCT ON (patient.id)
          patient.id AS patient_id, patient.full_name, patient.dni, patient.primary_phone,
          enrollment.enrolled_on::text AS since, NULL::int AS days,
          'Enrolado el ' || to_char(enrollment.enrolled_on, 'DD/MM/YYYY') AS detail
        FROM enrollments enrollment
        JOIN follow_ups follow_up ON follow_up.id = enrollment.follow_up_id
        JOIN patients patient ON patient.id = enrollment.patient_id
        WHERE patient.role = 'PATIENT'
          AND ${onePatient}
          AND enrollment.is_historical = false
          AND enrollment.follow_up_quality_rating IS NULL
          AND ($2::uuid IS NULL OR follow_up.agent_id = $2::uuid)
          AND ${noSurvey('patient')}
        ORDER BY patient.id, enrollment.enrolled_on DESC`;
    } else if (type === SurveyType.THREE_MONTHS) {
      params.push(THREE_MONTHS_DAYS);
      sql = `
        WITH ${firstEnrollment}
        SELECT patient.id AS patient_id, patient.full_name, patient.dni, patient.primary_phone,
          first_enrollment.enrolled_on::text AS since,
          (${today} - first_enrollment.enrolled_on)::int AS days,
          (${today} - first_enrollment.enrolled_on)::int || ' días en el programa' AS detail
        FROM patients patient
        JOIN first_enrollment ON first_enrollment.patient_id = patient.id
        WHERE patient.role = 'PATIENT'
          AND ${onePatient}
          AND patient.activity_status IN ('ACTIVE', 'REACTIVE')
          AND first_enrollment.enrolled_on <= ${today} - $2::int
          AND ${noSurvey('patient')}`;
    } else if (type === SurveyType.SEPA_NAVIGATION) {
      // Periodic: due 90 days after enrolling, then 90 days after each answer.
      params.push(SEPA_NAVIGATION_EVERY_DAYS);
      sql = `
        WITH ${firstEnrollment},
        last_answer AS (
          SELECT patient_id,
            MAX((answered_at AT TIME ZONE 'America/Lima')::date) AS answered_on
          FROM surveys
          WHERE type = 'SEPA_NAVIGATION' AND hidden_at IS NULL
          GROUP BY patient_id
        )
        SELECT patient.id AS patient_id, patient.full_name, patient.dni, patient.primary_phone,
          (COALESCE(last_answer.answered_on, first_enrollment.enrolled_on) + $2::int)::text AS since,
          NULL::int AS days,
          CASE WHEN last_answer.answered_on IS NULL
            THEN 'Nunca respondida; enrolado el ' || to_char(first_enrollment.enrolled_on, 'DD/MM/YYYY')
            ELSE 'Última respuesta el ' || to_char(last_answer.answered_on, 'DD/MM/YYYY')
          END AS detail
        FROM patients patient
        JOIN first_enrollment ON first_enrollment.patient_id = patient.id
        LEFT JOIN last_answer ON last_answer.patient_id = patient.id
        WHERE patient.role = 'PATIENT'
          AND ${onePatient}
          AND patient.activity_status IN ('ACTIVE', 'REACTIVE')
          AND COALESCE(last_answer.answered_on, first_enrollment.enrolled_on) <= ${today} - $2::int`;
    } else if (type === SurveyType.PSYCHOONCOLOGY) {
      params.push(PSYCHOONCOLOGY_SESSIONS);
      sql = `
        WITH sessions AS (
          SELECT patient_id,
            COUNT(*)::int AS total,
            (ARRAY_AGG(COALESCE(completed_on, (completed_at AT TIME ZONE 'America/Lima')::date, scheduled_on)
              ORDER BY COALESCE(completed_at, scheduled_at) ASC NULLS LAST))[$2::int] AS reached_on
          FROM psychooncology_appointments
          WHERE status = 'COMPLETED'
          GROUP BY patient_id
        )
        SELECT patient.id AS patient_id, patient.full_name, patient.dni, patient.primary_phone,
          sessions.reached_on::text AS since, NULL::int AS days,
          sessions.total || ' sesiones completadas' AS detail
        FROM patients patient
        JOIN sessions ON sessions.patient_id = patient.id
        WHERE patient.role = 'PATIENT'
          AND ${onePatient}
          AND sessions.total >= $2::int
          AND ${noSurvey('patient')}`;
    } else {
      sql = `
        SELECT patient.id AS patient_id, patient.full_name, patient.dni, patient.primary_phone,
          details.attended_educational_talk_at::text AS since, NULL::int AS days,
          'Asistió a una charla de FPC' AS detail
        FROM patients patient
        JOIN patient_details details ON details.patient_id = patient.id
        WHERE patient.role = 'PATIENT'
          AND ${onePatient}
          AND details.attended_educational_talk = true
          AND ${noSurvey('patient')}`;
    }

    return this.dataSource.query<PendingRow[]>(
      `SELECT * FROM (${sql}) pending ORDER BY since ASC NULLS LAST, full_name ASC`,
      params,
    );
  }
}

type PendingRow = {
  patient_id: string;
  full_name: string;
  dni: string | null;
  primary_phone: string | null;
  since: string | null;
  days: number | null;
  detail: string;
};
