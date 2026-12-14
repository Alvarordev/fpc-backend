import {
  historicalMomentOf,
  nextHistoricalMoment,
} from './historical-alert-time';

describe('momento de los hechos históricos de una alerta', () => {
  it('guarda el día informado a mediodía de Lima', () => {
    expect(historicalMomentOf('2026-10-06').toISOString()).toBe(
      '2026-10-06T17:00:00.000Z',
    );
  });

  it('rechaza fechas con otro formato', () => {
    expect(() => historicalMomentOf('06/10/2026')).toThrow(RangeError);
    expect(() => historicalMomentOf('2026-13-40')).toThrow(RangeError);
  });

  it('el primer evento del día queda a mediodía', () => {
    expect(nextHistoricalMoment('2026-10-06', null).toISOString()).toBe(
      '2026-10-06T17:00:00.000Z',
    );
  });

  it('los eventos del mismo día se ordenan segundo a segundo', () => {
    const first = nextHistoricalMoment('2026-10-06', null);
    const second = nextHistoricalMoment('2026-10-06', first);
    const third = nextHistoricalMoment('2026-10-06', second);
    expect(second.getTime() - first.getTime()).toBe(1000);
    expect(third.getTime() - second.getTime()).toBe(1000);
  });

  it('un evento de un día posterior vuelve a mediodía', () => {
    const last = new Date('2026-10-06T17:00:05.000Z');
    expect(nextHistoricalMoment('2026-10-09', last).toISOString()).toBe(
      '2026-10-09T17:00:00.000Z',
    );
  });
});
