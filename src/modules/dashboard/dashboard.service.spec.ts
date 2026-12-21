import { DataSource } from 'typeorm';
import { DashboardService } from './dashboard.service';
import { DashboardPeriod } from './dto/dashboard-query.dto';

function capture() {
  const calls: { sql: string; params: unknown[] }[] = [];
  const dataSource = {
    query: (sql: string, params: unknown[]) => {
      calls.push({ sql, params });
      return Promise.resolve([
        {
          enrollmentEvents: 0,
          cohortPatients: 0,
          activePatients: 0,
          inactivePatients: 0,
          deceasedPatients: 0,
          dropoutPatients: 0,
          sessions: 0,
          completedSessions: 0,
        },
      ]);
    },
  } as unknown as DataSource;
  return { calls, service: new DashboardService(dataSource) };
}

function maxPlaceholder(sql: string) {
  return Math.max(0, ...[...sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1])));
}

describe('DashboardService', () => {
  it('uses the custom range and daily trend for short ranges', async () => {
    const { calls, service } = capture();
    const result = await service.getDashboard({
      period: DashboardPeriod.YEAR,
      year: 2026,
      from: '2026-03-01',
      to: '2026-04-01',
    });
    expect(result.meta.granularity).toBe('day');
    expect(result.meta.startsAt).toBe('2026-03-01T05:00:00.000Z');
    expect(result.meta.endsAt).toBe('2026-04-01T05:00:00.000Z');
    expect(calls[1].params.slice(2)).toEqual(['2026-03-01', '2026-03-31']);
  });

  it('groups long ranges by month', async () => {
    const { calls, service } = capture();
    const result = await service.getDashboard({
      period: DashboardPeriod.YEAR,
      year: 2026,
      from: '2025-11-15',
      to: '2026-03-01',
    });
    expect(result.meta.granularity).toBe('month');
    expect(calls[1].params.slice(2)).toEqual(['2025-11-01', '2026-02-01']);
  });

  it('rejects an empty or inverted range', async () => {
    const { service } = capture();
    await expect(
      service.getDashboard({
        period: DashboardPeriod.YEAR,
        year: 2026,
        from: '2026-03-01',
        to: '2026-03-01',
      }),
    ).rejects.toThrow('from must be before to');
  });

  it('numbers filter placeholders after the bounds of every query', async () => {
    const { calls, service } = capture();
    await service.getDashboard({
      period: DashboardPeriod.MONTH,
      year: 2026,
      month: 3,
      department: 'La Libertad',
      agentId: '00000000-0000-4000-8000-000000000001',
    });
    for (const call of calls) {
      expect(maxPlaceholder(call.sql)).toBe(call.params.length);
      expect(call.params).toContain('LA_LIBERTAD');
    }
    expect(calls[1].params.slice(4)).toEqual([
      'LA_LIBERTAD',
      '00000000-0000-4000-8000-000000000001',
    ]);
  });

  it('adds no filter SQL when no filter is set', async () => {
    const { calls, service } = capture();
    await service.getDashboard({ period: DashboardPeriod.YEAR, year: 2026 });
    for (const call of calls) {
      expect(call.sql).not.toContain('WHERE true');
      expect(maxPlaceholder(call.sql)).toBe(call.params.length);
    }
  });
});
