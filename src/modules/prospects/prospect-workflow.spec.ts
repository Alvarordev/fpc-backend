import { BadRequestException, ConflictException } from '@nestjs/common';
import { transition, type Origin } from './prospect-workflow';
import type { ProspectAction } from './prospects.dto';
import { validateReferral } from './campaign-input';

const closed: Origin = {
  id: 'r',
  status: 'NOT_ENROLLED',
  closure_reason: 'DECLINED',
  contact_id: null,
  revision: '1',
  scheduled_at: null,
};
const call: ProspectAction = {
  version: 1,
  referralId: 'r',
  action: 'INTERACTION',
  direction: 'INBOUND',
  outcome: 'ORIENTATION',
};
describe('Gestión de prospectos', () => {
  it('la orientación entrante mantiene el cierre incluso con restricción saliente', () => {
    expect(transition(closed, call, true)).toEqual({
      reason: 'DECLINED',
      status: 'NOT_ENROLLED',
      scheduled: null,
    });
  });
  it('impide el contacto saliente y el agendamiento cuando se pidió no llamar', () => {
    const open = { ...closed, status: 'IN_CONTACT', closure_reason: null };
    expect(() =>
      transition(open, { ...call, direction: 'OUTBOUND' }, true),
    ).toThrow(ConflictException);
    expect(() =>
      transition(open, { ...call, action: 'SCHEDULE' }, true),
    ).toThrow(ConflictException);
  });
  it('exige un motivo antes de cerrar y una fecha si se acuerda devolver la llamada', () => {
    const open = { ...closed, status: 'RECEIVED', closure_reason: null };
    expect(() => transition(open, { ...call, action: 'CLOSE' }, false)).toThrow(
      BadRequestException,
    );
    expect(() =>
      transition(open, { ...call, outcome: 'CALL_BACK' }, false),
    ).toThrow(BadRequestException);
  });
  it('la reapertura es explícita y conserva el historial anterior', () => {
    expect(transition(closed, { ...call, action: 'REOPEN' }, false)).toEqual({
      status: 'IN_CONTACT',
      reason: null,
      scheduled: null,
    });
    expect(closed.closure_reason).toBe('DECLINED');
  });
});
describe('Derivación desde Campañas', () => {
  const complete = {
    externalReferralId: 'ref',
    participant: { id: '1', phone: '999999999', fullName: 'Caso' },
    campaign: { name: 'Lima', id: 'c' },
    screening: { type: 'Prueba', result: 'Resultado' },
    consent: {
      granted: true,
      version: '1',
      signedAt: '2025-01-01T12:00:00Z',
      evidenceId: 'e',
    },
    referredAt: '2025-01-02T12:00:00Z',
    referredBy: { id: 'u' },
  };
  it('admite participantes sin documento y valida el DNI informado', () => {
    expect(validateReferral(complete)).toEqual(complete);
    expect(() =>
      validateReferral({
        ...complete,
        participant: {
          ...complete.participant,
          documentType: 'DNI',
          documentNumber: '123',
        },
      }),
    ).toThrow(BadRequestException);
  });
  it('rechaza la ausencia de consentimiento o una firma posterior al envío', () => {
    for (const consent of [
      undefined,
      { ...complete.consent, granted: false },
      { ...complete.consent, signedAt: '2025-01-03T12:00:00Z' },
    ])
      expect(() => validateReferral({ ...complete, consent })).toThrow(
        BadRequestException,
      );
  });
});
