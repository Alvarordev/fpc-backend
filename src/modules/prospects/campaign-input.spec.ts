import { Logger } from '@nestjs/common';
import { conflict, rejection, validateReferral } from './campaign-input';

const valid = () => ({
  externalReferralId: 'DER-001',
  participant: { id: 'P-045', fullName: 'Ana Pérez', phone: '999999999' },
  campaign: { id: 'C-008', name: 'Jornada' },
  screening: { type: 'Tamizaje', result: 'Requiere orientación' },
  consent: {
    granted: true,
    version: '1',
    signedAt: '2026-01-05T09:00:00-05:00',
    evidenceId: 'DOC-015',
  },
  referredBy: { id: 'U-012' },
  referredAt: '2026-01-05T09:15:00-05:00',
});

type Body = ReturnType<typeof valid> & {
  participant: { documentType?: string; documentNumber?: string };
  screening: { result?: string };
  extra?: number;
};
function errorsOf(body: unknown) {
  try {
    validateReferral(body);
  } catch (e) {
    return (
      e as { getResponse(): { errors: { field: string; message: string }[] } }
    ).getResponse().errors;
  }
  throw new Error('Debía fallar');
}
const byField = (errors: { field: string; message: string }[]) =>
  Object.fromEntries(errors.map((e) => [e.field, e.message]));

describe('validación de derivaciones de Campañas', () => {
  it('acepta una derivación válida', () => {
    expect(() => validateReferral(valid())).not.toThrow();
  });

  it('explica cada campo inválido sin repetir los valores recibidos', () => {
    const body = valid() as Body;
    body.participant.phone = '12345';
    body.participant.documentType = 'PASAPORTE';
    body.participant.documentNumber = '99999999';
    body.campaign.name = 'x'.repeat(300);
    body.consent.granted = false;
    body.consent.signedAt = '2026-01-05';
    delete body.screening.result;
    const fields = byField(errorsOf(body));
    expect(fields['participant.phone']).toBe(
      'Ingresa un celular peruano de nueve dígitos.',
    );
    expect(fields['participant.documentType']).toMatch(
      /^Tipo de documento no admitido\. Usa /,
    );
    expect(fields['campaign.name']).toBe('Admite como máximo 255 caracteres.');
    expect(fields['consent.granted']).toBe(
      'Solo se admiten derivaciones con consentimiento otorgado.',
    );
    expect(fields['consent.signedAt']).toMatch(/zona horaria/);
    expect(fields['screening.result']).toBe('Campo obligatorio.');
    for (const message of Object.values(fields)) {
      expect(message).not.toContain('12345');
      expect(message).not.toContain('PASAPORTE');
    }
  });

  it('pide tipo y número de documento juntos', () => {
    const body = valid() as Body;
    body.participant.documentNumber = '12345678';
    expect(byField(errorsOf(body))['participant.documentNumber']).toBe(
      'Envía el tipo y el número de documento juntos.',
    );
    delete body.participant.documentNumber;
    body.participant.documentType = 'DNI';
    expect(byField(errorsOf(body))['participant.documentNumber']).toBe(
      'Indica el número del documento.',
    );
  });

  it('rechaza campos que el contrato no define', () => {
    const body = valid() as Body;
    body.extra = 1;
    expect(byField(errorsOf(body))['extra']).toBe('Campo no admitido.');
  });
});

describe('registro de rechazos', () => {
  afterEach(() => jest.restoreAllMocks());

  it('registra el código y los identificadores de origen sin datos personales', () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    let thrown: unknown;
    try {
      conflict('AMBIGUOUS_IDENTITY', 'La identidad requiere revisión en SEPA.');
    } catch (e) {
      thrown = e;
    }
    const body = {
      ...valid(),
      participant: {
        id: 'P-045',
        fullName: 'Ana Pérez',
        phone: '999999999',
        documentType: 'DNI',
        documentNumber: '12345678',
      },
    };
    const response = rejection(thrown, 'POST /referrals', body, 3);
    expect(response).toMatchObject({
      status: 409,
      accepted: false,
      code: 'AMBIGUOUS_IDENTITY',
      retryable: false,
    });
    expect(warn).toHaveBeenCalledTimes(1);
    const entry = warn.mock.calls[0][0] as Record<string, unknown>;
    expect(entry).toMatchObject({
      route: 'POST /referrals',
      index: 3,
      code: 'AMBIGUOUS_IDENTITY',
      externalReferralId: 'DER-001',
      externalCampaignId: 'C-008',
      externalParticipantId: 'P-045',
    });
    const text = JSON.stringify(entry);
    for (const secret of ['Ana', '999999999', '12345678'])
      expect(text).not.toContain(secret);
  });

  it('registra con nivel de error los fallos inesperados y los marca reintentables', () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const response = rejection(new Error('db caída'), 'POST /referrals', null);
    expect(response).toMatchObject({
      status: 503,
      code: 'UNAVAILABLE',
      retryable: true,
    });
    expect(response.message).not.toContain('db caída');
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('tolera cuerpos que no son objetos', () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    expect(() => rejection(new Error('x'), 'GET /x', 'texto')).not.toThrow();
  });
});
