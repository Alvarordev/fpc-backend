import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { firstValueFrom, of } from 'rxjs';
import { DataSource } from 'typeorm';
import { FollowUp } from '../../../database/entities/follow-up.entity';
import { UserRole } from '../../../database/entities/user-role.enum';
import { User } from '../../../database/entities/user.entity';
import { PatientAccessService } from './patient-access.service';
import {
  PATIENT_WRITE_KEY,
  PatientWriteSource,
} from './patient-write.decorator';
import { PatientWriteInterceptor } from './patient-write.interceptor';

const PATIENT = '11111111-1111-4111-8111-111111111111';
const OTHER_PATIENT = '22222222-2222-4222-8222-222222222222';
const FOLLOW_UP = '33333333-3333-4333-8333-333333333333';
const TANIA = { id: 'agent-tania', userId: 'user-tania', fullName: 'Tania' };
const ALISSON = { id: 'agent-alisson', userId: 'user-alisson' };

function user(role: UserRole, id = 'user-x'): User {
  return { id, role } as User;
}

/**
 * PatientAccessService with in-memory repositories: PATIENT was enrolled by
 * Tania; OTHER_PATIENT was never enrolled.
 */
function accessService(options: { pendingFor?: string; followUpOf?: string }) {
  const agents = {
    findOne: jest.fn(({ where }: { where: { userId: string } }) =>
      Promise.resolve(
        [TANIA, ALISSON].find((agent) => agent.userId === where.userId) ?? null,
      ),
    ),
  };
  const enrollments = {
    findOne: jest.fn(({ where }: { where: { patientId: string } }) =>
      Promise.resolve(
        where.patientId === PATIENT ? { followUp: { agent: TANIA } } : null,
      ),
    ),
  };
  const followUps = {
    existsBy: jest.fn((where: Record<string, unknown>) =>
      Promise.resolve(
        'status' in where
          ? where.agentId === options.pendingFor
          : where.agentId === options.followUpOf,
      ),
    ),
  };
  return new PatientAccessService(
    {} as never,
    {} as never,
    {} as never,
    agents as never,
    enrollments as never,
    followUps as never,
  );
}

function run(
  service: PatientAccessService,
  current: User,
  sources: PatientWriteSource[],
  request: { params?: Record<string, string>; body?: unknown },
  dataSource: Partial<DataSource> = {},
) {
  const reflector = {
    get: jest.fn((key: string) =>
      key === PATIENT_WRITE_KEY ? sources : undefined,
    ),
  } as unknown as Reflector;
  const interceptor = new PatientWriteInterceptor(
    reflector,
    service,
    dataSource as DataSource,
  );
  const context = {
    getType: () => 'http',
    getHandler: () => () => undefined,
    switchToHttp: () => ({
      getRequest: () => ({ ...request, user: current }),
    }),
  } as unknown as ExecutionContext;
  const handle = jest.fn(() => of('done'));
  return {
    handle,
    result: firstValueFrom(interceptor.intercept(context, { handle })),
  };
}

describe('PatientWriteInterceptor', () => {
  it('lets the responsible agent change the patient', async () => {
    const { result } = run(
      accessService({}),
      user(UserRole.AGENT, TANIA.userId),
      [{ param: 'patientId' }],
      { params: { patientId: PATIENT } },
    );
    await expect(result).resolves.toBe('done');
  });

  it('stops another agent and names the responsible one', async () => {
    const { result, handle } = run(
      accessService({}),
      user(UserRole.AGENT, ALISSON.userId),
      [{ body: 'subjectPatientId' }],
      { body: { subjectPatientId: PATIENT } },
    );
    await expect(result).rejects.toThrow(
      new ForbiddenException(
        'Solo Tania puede hacer cambios en este paciente.',
      ),
    );
    expect(handle).not.toHaveBeenCalled();
  });

  it('checks every patient of a batch', async () => {
    const { result } = run(
      accessService({}),
      user(UserRole.AGENT, ALISSON.userId),
      [{ bodyEach: 'followUps', field: 'subjectPatientId' }],
      {
        body: {
          followUps: [
            { subjectPatientId: OTHER_PATIENT },
            { subjectPatientId: PATIENT },
          ],
        },
      },
    );
    await expect(result).rejects.toThrow(ForbiddenException);
  });

  it('lets an agent who was handed a pending follow-up work the patient', async () => {
    const { result } = run(
      accessService({ pendingFor: ALISSON.id }),
      user(UserRole.AGENT, ALISSON.userId),
      [{ param: 'patientId' }],
      { params: { patientId: PATIENT } },
    );
    await expect(result).resolves.toBe('done');
  });

  it('lets an agent record a change in a follow-up of theirs', async () => {
    const { result } = run(
      accessService({ followUpOf: ALISSON.id }),
      user(UserRole.AGENT, ALISSON.userId),
      [{ param: 'patientId' }],
      { params: { patientId: PATIENT }, body: { followUpId: FOLLOW_UP } },
    );
    await expect(result).resolves.toBe('done');
  });

  it('leaves patients who were never enrolled open to any agent', async () => {
    const { result } = run(
      accessService({}),
      user(UserRole.AGENT, ALISSON.userId),
      [{ body: 'patientId' }],
      { body: { patientId: OTHER_PATIENT } },
    );
    await expect(result).resolves.toBe('done');
  });

  it.each([UserRole.ADMIN, UserRole.FOUNDATION])(
    'does not restrict %s',
    async (role) => {
      const { result } = run(accessService({}), user(role), [{ param: 'id' }], {
        params: { id: PATIENT },
      });
      await expect(result).resolves.toBe('done');
    },
  );

  it('finds the patient through the record in the route', async () => {
    const findOne = jest.fn().mockResolvedValue({ patientId: PATIENT });
    const { result } = run(
      accessService({}),
      user(UserRole.AGENT, ALISSON.userId),
      [{ entity: FollowUp, param: 'id', column: 'patientId' }],
      { params: { id: FOLLOW_UP } },
      { getRepository: jest.fn(() => ({ findOne })) as never },
    );
    await expect(result).rejects.toThrow(ForbiddenException);
    expect(findOne).toHaveBeenCalledWith({
      where: { id: FOLLOW_UP },
      select: { id: true, patientId: true },
    });
  });
});
