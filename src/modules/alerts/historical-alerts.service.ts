import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Agent } from '../../database/entities/agent.entity';
import {
  Alert,
  AlertCategory,
  AlertSeverity,
  AlertStatus,
} from '../../database/entities/alert.entity';
import {
  AlertEvent,
  AlertEventType,
} from '../../database/entities/alert-event.entity';
import { AlertReport } from '../../database/entities/alert-report.entity';
import { FollowUp } from '../../database/entities/follow-up.entity';
import { HealthCenter } from '../../database/entities/health-center.entity';
import { Patient } from '../../database/entities/patient.entity';
import { User } from '../../database/entities/user.entity';
import {
  dateOnlyInLima,
  isNotAfterTodayInLima,
} from '../../shared/date-only/date-only.util';
import { CatalogValueService } from '../catalogs/catalog-value.service';
import {
  CreateHistoricalAlertDto,
  CreateHistoricalAlertEventDto,
  HistoricalAlertAction,
  UpdateHistoricalAlertDto,
} from '../historical-records/dto/historical-alert.dto';
import {
  AlertEventsService,
  RESOLVED_EVENT_TITLE,
  STATUS_CHANGED_EVENT_TITLE,
  createdEventDescription,
  createdEventTitle,
  derivedEventDescription,
  derivedEventTitle,
  resolvedEventDescription,
  statusChangedEventDescription,
} from './alert-events.service';
import { AlertsService } from './alerts.service';
import {
  historicalMomentOf,
  nextHistoricalMoment,
} from './historical-alert-time';

export const HISTORICAL_COMMENT_EVENT_TITLE = 'Avance de gestión';

/**
 * Carga histórica de alertas. Replica el ciclo de vida de una alerta (reporte,
 * revisión, derivación, resolución) con la fecha del hecho original, y no
 * dispara lo que sí hace el flujo en vivo: ni webhooks ni correos.
 */
@Injectable()
export class HistoricalAlertsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly alerts: AlertsService,
    private readonly events: AlertEventsService,
    private readonly catalogValues: CatalogValueService,
  ) {}

  async create(input: CreateHistoricalAlertDto, user: User) {
    this.assertNotFuture(input.reportedOn, 'La fecha del reporte');

    const alertId = await this.dataSource.transaction(async (manager) => {
      if (
        !(await manager
          .getRepository(Patient)
          .existsBy({ id: input.subjectPatientId }))
      )
        throw new NotFoundException('No se encontró el paciente.');
      if (
        !(await manager.getRepository(FollowUp).existsBy({
          id: input.followUpId,
          subjectPatientId: input.subjectPatientId,
        }))
      )
        throw new BadRequestException(
          'El seguimiento de origen debe ser del mismo paciente.',
        );
      const agent = await this.requireAgent(manager, input.agentId);
      await this.requireHealthCenter(manager, input.healthCenterId);
      const category = await this.catalogValues.resolve(
        'alert_category',
        input.category ?? AlertCategory.GENERAL,
        { manager },
      );

      const reportedAt = historicalMomentOf(input.reportedOn);
      const ticketNumber = await this.nextTicketNumber(
        manager,
        input.reportedOn.slice(0, 4),
      );
      const alertRepo = manager.getRepository(Alert);
      const saved = await alertRepo.save(
        alertRepo.create({
          healthCenterId: input.healthCenterId,
          followUpId: input.followUpId,
          createdById: agent.id,
          title: input.title.trim(),
          description: input.description.trim(),
          status: AlertStatus.REPORTED,
          severity: input.severity ?? AlertSeverity.HIGH,
          category: category.code,
          ticketNumber,
          resolvedAt: null,
          resolvedByUserId: null,
          isHistorical: true,
          historicalLoadedById: user.id,
          createdAt: reportedAt,
          updatedAt: reportedAt,
        }),
      );
      const reportRepo = manager.getRepository(AlertReport);
      await reportRepo.save(
        reportRepo.create({
          alertId: saved.id,
          patientId: input.subjectPatientId,
          followUpId: input.followUpId,
          reportedByUserId: user.id,
          patientContext: input.patientContext?.trim() || null,
          reportedAt,
          createdAt: reportedAt,
        }),
      );
      await this.events.record(
        saved.id,
        { agentId: agent.id, userId: user.id, name: agent.fullName },
        AlertEventType.CREATED,
        createdEventTitle(ticketNumber),
        createdEventDescription(agent.fullName, saved.title),
        manager,
        reportedAt,
      );
      return saved.id;
    });
    return this.alerts.findOne(alertId, user);
  }

  async update(id: string, input: UpdateHistoricalAlertDto, user: User) {
    if (input.reportedOn)
      this.assertNotFuture(input.reportedOn, 'La fecha del reporte');

    await this.dataSource.transaction(async (manager) => {
      const alert = await this.lockHistorical(manager, id);
      const alertRepo = manager.getRepository(Alert);
      const createdEvent = await manager
        .getRepository(AlertEvent)
        .findOneBy({ alertId: id, eventType: AlertEventType.CREATED });
      let agentName: string | null = null;

      if (input.title !== undefined) alert.title = input.title.trim();
      if (input.description !== undefined)
        alert.description = input.description.trim();
      if (input.severity !== undefined) alert.severity = input.severity;
      if (input.healthCenterId !== undefined) {
        await this.requireHealthCenter(manager, input.healthCenterId);
        alert.healthCenterId = input.healthCenterId;
      }
      if (input.category !== undefined)
        alert.category = (
          await this.catalogValues.resolve('alert_category', input.category, {
            manager,
          })
        ).code;
      if (input.agentId !== undefined) {
        const agent = await this.requireAgent(manager, input.agentId);
        alert.createdById = agent.id;
        agentName = agent.fullName;
        if (createdEvent) createdEvent.agentId = agent.id;
      }
      if (input.reportedOn !== undefined) {
        const firstAdvance = await manager
          .createQueryBuilder(AlertEvent, 'event')
          .select('MIN(event.created_at)', 'at')
          .where('event.alert_id = :id', { id })
          .andWhere('event.event_type <> :created', {
            created: AlertEventType.CREATED,
          })
          .getRawOne<{ at: Date | null }>();
        if (
          firstAdvance?.at &&
          dateOnlyInLima(new Date(firstAdvance.at)) < input.reportedOn
        )
          throw new BadRequestException(
            'La fecha del reporte no puede ser posterior a un avance ya registrado.',
          );
        const reportedAt = historicalMomentOf(input.reportedOn);
        alert.createdAt = reportedAt;
        if (createdEvent) createdEvent.createdAt = reportedAt;
        await manager
          .getRepository(AlertReport)
          .update(
            { alertId: id, followUpId: alert.followUpId },
            { reportedAt },
          );
      }
      if (input.patientContext !== undefined)
        await manager
          .getRepository(AlertReport)
          .update(
            { alertId: id, followUpId: alert.followUpId },
            { patientContext: input.patientContext.trim() || null },
          );

      await alertRepo.save(alert);
      if (createdEvent && (input.title !== undefined || agentName !== null)) {
        const name =
          agentName ??
          (
            await manager
              .getRepository(Agent)
              .findOneByOrFail({ id: alert.createdById })
          ).fullName;
        createdEvent.description = createdEventDescription(name, alert.title);
      }
      if (createdEvent)
        await manager.getRepository(AlertEvent).save(createdEvent);
    });
    return this.alerts.findOne(id, user);
  }

  async addEvent(id: string, input: CreateHistoricalAlertEventDto, user: User) {
    this.assertNotFuture(input.occurredOn, 'La fecha del avance');

    await this.dataSource.transaction(async (manager) => {
      const alert = await this.lockHistorical(manager, id);
      if (alert.status === AlertStatus.RESOLVED)
        throw new ConflictException('La alerta ya está resuelta.');

      const last = await manager
        .createQueryBuilder(AlertEvent, 'event')
        .select('MAX(event.created_at)', 'at')
        .where('event.alert_id = :id', { id })
        .getRawOne<{ at: Date | null }>();
      const lastAt = last?.at ? new Date(last.at) : null;
      if (lastAt && dateOnlyInLima(lastAt) > input.occurredOn)
        throw new BadRequestException(
          `El avance no puede ser anterior al último registrado (${dateOnlyInLima(lastAt)}).`,
        );

      const actor = await this.events.actorFor(user, manager);
      let cursor = lastAt;
      const slot = () => {
        cursor = nextHistoricalMoment(input.occurredOn, cursor);
        return cursor;
      };
      const notes = input.notes?.trim() ?? '';
      const previousStatus = alert.status;

      switch (input.action) {
        case HistoricalAlertAction.COMMENT: {
          if (!notes) throw new BadRequestException('Escribe el avance.');
          await this.events.record(
            alert.id,
            actor,
            AlertEventType.COMMENT,
            HISTORICAL_COMMENT_EVENT_TITLE,
            notes,
            manager,
            slot(),
          );
          break;
        }
        case HistoricalAlertAction.REVIEW: {
          if (alert.status !== AlertStatus.REPORTED)
            throw new ConflictException('La alerta ya está en revisión.');
          alert.status = AlertStatus.IN_REVIEW;
          await this.events.record(
            alert.id,
            actor,
            AlertEventType.STATUS_CHANGED,
            STATUS_CHANGED_EVENT_TITLE,
            statusChangedEventDescription(previousStatus, alert.status),
            manager,
            slot(),
          );
          break;
        }
        case HistoricalAlertAction.DERIVE: {
          if (!input.entityCode?.trim())
            throw new BadRequestException('Elige la entidad de la derivación.');
          if (!notes)
            throw new BadRequestException('Escribe la nota de la derivación.');
          const entity = await this.catalogValues.resolve(
            'alert_derivation_entity',
            input.entityCode,
            { manager },
          );
          const derivedAt = slot();
          alert.derivedTo = entity.code;
          alert.derivationNotes = notes;
          alert.derivedAt = derivedAt;
          await this.events.record(
            alert.id,
            actor,
            AlertEventType.DERIVED,
            derivedEventTitle(entity.label),
            derivedEventDescription(notes),
            manager,
            derivedAt,
          );
          break;
        }
        case HistoricalAlertAction.RESOLVE: {
          if (!notes)
            throw new BadRequestException(
              'Escribe el procedimiento con el que se resolvió.',
            );
          alert.status = AlertStatus.RESOLVED;
          alert.resolvedAt = slot();
          alert.resolvedByUserId = user.id;
          alert.resolutionNotes = notes;
          await this.events.record(
            alert.id,
            actor,
            AlertEventType.STATUS_CHANGED,
            STATUS_CHANGED_EVENT_TITLE,
            statusChangedEventDescription(previousStatus, alert.status),
            manager,
            alert.resolvedAt,
          );
          await this.events.record(
            alert.id,
            actor,
            AlertEventType.RESOLVED,
            RESOLVED_EVENT_TITLE,
            resolvedEventDescription(actor.name, notes),
            manager,
            slot(),
          );
          break;
        }
      }

      // La alerta queda con la fecha de su último avance, no con la de la carga.
      if (cursor) alert.updatedAt = cursor;
      await manager.getRepository(Alert).save(alert);
    });
    return this.alerts.findOne(id, user);
  }

  private assertNotFuture(dateOnly: string, label: string) {
    if (!isNotAfterTodayInLima(dateOnly))
      throw new BadRequestException(`${label} no puede ser futura.`);
  }

  private async lockHistorical(manager: EntityManager, id: string) {
    const alert = await manager
      .getRepository(Alert)
      .createQueryBuilder('alert')
      .setLock('pessimistic_write')
      .where('alert.id = :id', { id })
      .getOne();
    if (!alert) throw new NotFoundException('No se encontró la alerta.');
    if (!alert.isHistorical)
      throw new BadRequestException(
        'Desde carga histórica solo se editan alertas históricas.',
      );
    return alert;
  }

  private async requireAgent(manager: EntityManager, id: string) {
    const agent = await manager
      .getRepository(Agent)
      .findOne({ where: { id }, select: { id: true, fullName: true } });
    if (!agent) throw new NotFoundException('No se encontró el agente.');
    return agent;
  }

  private async requireHealthCenter(manager: EntityManager, id: string) {
    if (!(await manager.getRepository(HealthCenter).existsBy({ id })))
      throw new NotFoundException('No se encontró el establecimiento.');
  }

  private async nextTicketNumber(manager: EntityManager, year: string) {
    const rows = await manager.query<{ seq: string }[]>(
      `SELECT nextval('alert_ticket_seq') AS seq`,
    );
    return `ALT-${year}-${rows[0].seq}`;
  }
}
