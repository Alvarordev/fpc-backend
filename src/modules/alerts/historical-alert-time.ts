import {
  DATE_ONLY_PATTERN,
  dateOnlyInLima,
} from '../../shared/date-only/date-only.util';

// Lima no tiene horario de verano: siempre UTC-5.
const LIMA_NOON_UTC_HOUR = 17;
const ONE_SECOND_MS = 1000;

/**
 * Momento con el que se guarda un hecho histórico del que solo se conoce el
 * día: mediodía en Lima, para que ninguna zona horaria lo corra de día.
 */
export function historicalMomentOf(dateOnly: string): Date {
  if (!DATE_ONLY_PATTERN.test(dateOnly))
    throw new RangeError(`Fecha inválida: ${dateOnly}`);
  const moment = new Date(`${dateOnly}T${LIMA_NOON_UTC_HOUR}:00:00.000Z`);
  if (Number.isNaN(moment.getTime()))
    throw new RangeError(`Fecha inválida: ${dateOnly}`);
  return moment;
}

/**
 * Los eventos de una alerta se ordenan por su momento. Varios del mismo día
 * comparten el mediodía; cada uno se corre un segundo después del anterior para
 * que la línea de tiempo respete el orden en que se registraron.
 */
export function nextHistoricalMoment(
  dateOnly: string,
  lastEventAt: Date | null,
): Date {
  const base = historicalMomentOf(dateOnly);
  if (!lastEventAt) return base;
  const afterLast = new Date(lastEventAt.getTime() + ONE_SECOND_MS);
  return afterLast > base && dateOnlyInLima(lastEventAt) === dateOnly
    ? afterLast
    : base;
}
