import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource, ObjectLiteral } from 'typeorm';
import { from, Observable, switchMap } from 'rxjs';
import { UserRole } from '../../../database/entities/user-role.enum';
import { User } from '../../../database/entities/user.entity';
import { PatientAccessService } from './patient-access.service';
import {
  PATIENT_WRITE_KEY,
  PatientWriteSource,
} from './patient-write.decorator';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Body fields that tie a change to a follow-up. */
const FOLLOW_UP_FIELDS = ['followUpId', 'createdFromFollowUpId'];

type Request = {
  user?: User;
  params?: Record<string, string>;
  body?: unknown;
};

/**
 * Runs after the auth guards, so `request.user` is set. The body is still the
 * raw JSON here: values that are not UUIDs are skipped and left to validation.
 */
@Injectable()
export class PatientWriteInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: PatientAccessService,
    private readonly dataSource: DataSource,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const sources = this.reflector.get<PatientWriteSource[] | undefined>(
      PATIENT_WRITE_KEY,
      context.getHandler(),
    );
    if (!sources || context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<Request>();
    if (request.user?.role !== UserRole.AGENT) return next.handle();
    const user = request.user;

    return from(this.check(sources, request, user)).pipe(
      switchMap(() => next.handle()),
    );
  }

  private async check(
    sources: PatientWriteSource[],
    request: Request,
    user: User,
  ): Promise<void> {
    const body = isRecord(request.body) ? request.body : {};
    const patientIds: string[] = [];
    for (const source of sources)
      patientIds.push(...(await this.resolve(source, request, body)));
    const followUpIds = FOLLOW_UP_FIELDS.map((field) => body[field]).filter(
      isUuid,
    );
    await this.access.assertCanWrite(patientIds, user, followUpIds);
  }

  private async resolve(
    source: PatientWriteSource,
    request: Request,
    body: Record<string, unknown>,
  ): Promise<string[]> {
    if ('entity' in source) {
      const id = request.params?.[source.param];
      if (!isUuid(id)) return [];
      const row: ObjectLiteral | null = await this.dataSource
        .getRepository(source.entity)
        .findOne({
          where: { id },
          select: { id: true, [source.column]: true },
        });
      const patientId: unknown = row?.[source.column];
      return isUuid(patientId) ? [patientId] : [];
    }
    if ('param' in source) {
      const id = request.params?.[source.param];
      return isUuid(id) ? [id] : [];
    }
    if ('bodyEach' in source) {
      const items = body[source.bodyEach];
      if (!Array.isArray(items)) return [];
      return items
        .map((item) => (isRecord(item) ? item[source.field] : undefined))
        .filter(isUuid);
    }
    const id = body[source.body];
    return isUuid(id) ? [id] : [];
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}
