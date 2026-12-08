import { DashboardIndicatorsService } from './dashboard-indicators.service';
import { DashboardIndicatorQueryDto } from './dto/dashboard-indicator-query.dto';
import { DashboardPeriod } from './dto/dashboard-query.dto';

const AGENT = '00000000-0000-4000-8000-000000000009';

function build(
  metrics: Record<string, number>,
  days: { date: string; count: number | string }[],
) {
  const query = jest.fn((sql: string, _params?: unknown[]) =>
    Promise.resolve(
      sql.includes('generate_series')
        ? days
        : Object.entries(metrics).map(([metric, value]) => ({ metric, value })),
    ),
  );
  const service = new DashboardIndicatorsService({ query } as never);
  return { service, query };
}

function month(extra: Partial<DashboardIndicatorQueryDto> = {}) {
  return Object.assign(new DashboardIndicatorQueryDto(), {
    period: DashboardPeriod.MONTH,
    year: 2026,
    month: 2,
    ...extra,
  });
}

describe('monitoreo del call center', () => {
  it('mapea las métricas y suma los mensajes efectivos', async () => {
    const { service } = build(
      {
        calls: 56,
        effectiveCalls: 40,
        orientationCalls: 6,
        unansweredCalls: 10,
        otherFailedCalls: 6,
        remindersSent: 5,
        effectiveFollowUpMessages: 7,
        orientationMessages: 2,
        ineffectiveMessages: 4,
        contactedPatients: 30,
      },
      [
        { date: '2026-02-01', count: 0 },
        { date: '2026-02-02', count: '8' },
      ],
    );
    const result = await service.getMonitoring(month());
    expect(result.calls).toBe(56);
    expect(result.avgCallsPerDay).toBe(2); // 56 / 28 días
    expect(
      result.effectiveCalls + result.unansweredCalls + result.otherFailedCalls,
    ).toBe(result.calls);
    expect(result.orientationCalls).toBe(6);
    expect(result.effectiveMessages).toBe(14);
    expect(result.ineffectiveMessages).toBe(4);
    expect(result.callsByDay).toEqual([
      { date: '2026-02-01', count: 0 },
      { date: '2026-02-02', count: 8 },
    ]);
    expect(result.meta.populationCount).toBe(30);
    expect(result.meta.population).toContain('prospectos');
    expect(result.meta.definitions.calls).toBeDefined();
  });

  it('devuelve ceros cuando no hay actividad', async () => {
    const { service } = build({}, []);
    const result = await service.getMonitoring(month());
    expect(result).toMatchObject({
      calls: 0,
      avgCallsPerDay: 0,
      effectiveMessages: 0,
      ineffectiveMessages: 0,
      callsByDay: [],
    });
  });

  it('aplica el agente al seguimiento y no al EXISTS genérico', async () => {
    const { service, query } = build({}, []);
    await service.getMonitoring(month({ agentId: AGENT }));
    for (const [sql, params] of query.mock.calls) {
      expect(params).toContain(AGENT);
      expect(sql).not.toContain('agent_follow_up');
    }
    const metricsSql = query.mock.calls[0][0];
    expect(metricsSql).toContain('follow_up.agent_id');
    expect(metricsSql).toContain('reminder.assigned_agent_id');
  });
});
