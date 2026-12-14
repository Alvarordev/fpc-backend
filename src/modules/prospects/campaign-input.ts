import * as Joi from 'joi';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Logger,
} from '@nestjs/common';
import { IDENTITY_DOCUMENT_DIGITS } from '../../shared/identity-document/identity-document.validator';
import type { IdentityDocumentType } from '../../database/entities/identity-document-type.enum';

const text = Joi.string().trim().max(255).required();
const phone = Joi.string()
  .pattern(/^(?:\+51)?9\d{8}$/)
  .required()
  .messages({
    'string.pattern.base': 'Ingresa un celular peruano de nueve dígitos.',
  });
const instant = Joi.string()
  .isoDate()
  .pattern(/T.*(Z|[+-]\d\d:\d\d)$/)
  .required()
  .messages({
    'string.isoDate': 'Usa fecha y hora ISO 8601 con zona horaria.',
    'string.pattern.base':
      'Incluye hora y zona horaria, por ejemplo 2026-01-05T09:00:00-05:00.',
  });
export interface CampaignInput {
  externalReferralId: string;
  participant: {
    id: string;
    fullName: string;
    phone: string;
    documentType?: IdentityDocumentType;
    documentNumber?: string;
  };
  campaign: { id: string; name: string; healthCenter?: string };
  screening: {
    type: string;
    result: string;
    performedAt?: string;
    priority?: string;
    notes?: string;
  };
  consent: {
    granted: true;
    version: string;
    signedAt: string;
    evidenceId: string;
  };
  referredBy: { id: string; name?: string };
  referredAt: string;
}
export const referralSchema = Joi.object({
  externalReferralId: text,
  participant: Joi.object({
    id: text,
    fullName: text,
    phone,
    documentType: Joi.string()
      .valid(...Object.keys(IDENTITY_DOCUMENT_DIGITS))
      .messages({
        'any.only':
          'Tipo de documento no admitido. Usa ' +
          Object.keys(IDENTITY_DOCUMENT_DIGITS).join(', ') +
          '.',
      }),
    documentNumber: Joi.string()
      .messages({
        'any.unknown': 'Envía el tipo y el número de documento juntos.',
        'any.required': 'Indica el número del documento.',
      })
      .when('documentType', {
        is: Joi.exist(),
        then: Joi.required(),
        otherwise: Joi.forbidden(),
      }),
  }).required(),
  campaign: Joi.object({
    id: text,
    name: text,
    healthCenter: text.optional(),
  }).required(),
  screening: Joi.object({
    type: text,
    result: text,
    priority: text.optional(),
    performedAt: Joi.string()
      .isoDate()
      .pattern(/^\d{4}-\d{2}-\d{2}(?:T.+(?:Z|[+-]\d{2}:\d{2}))?$/),
    notes: text.max(4000).optional(),
  }).required(),
  consent: Joi.object({
    granted: Joi.boolean().valid(true).required().messages({
      'any.only': 'Solo se admiten derivaciones con consentimiento otorgado.',
    }),
    version: text,
    signedAt: instant,
    evidenceId: text,
  }).required(),
  referredBy: Joi.object({ id: text, name: text.optional() }).required(),
  referredAt: instant,
}).required();
export interface Correction {
  actorId: string;
  revision: string;
  phone?: string;
  reason?: string;
}
// Solo se muestran los tipos de error conocidos. El resto cae en un texto genérico para no
// filtrar los valores recibidos ni mensajes internos de Joi.
const MESSAGES: Record<string, string> = {
  'any.required': 'Campo obligatorio.',
  'any.unknown': 'Campo no admitido.',
  'any.only': 'Valor no admitido.',
  'any.invalid': 'Valor fuera de rango.',
  'object.base': 'Debe ser un objeto.',
  'object.unknown': 'Campo no admitido.',
  'array.base': 'Debe ser una lista.',
  'array.min': 'Incluye al menos {#limit} elemento.',
  'array.max': 'Admite como máximo {#limit} elementos.',
  'boolean.base': 'Debe ser verdadero o falso.',
  'string.base': 'Debe ser texto.',
  'string.empty': 'No puede estar vacío.',
  'string.max': 'Admite como máximo {#limit} caracteres.',
  'string.pattern.base': 'El formato no es válido.',
  'string.isoDate': 'Usa una fecha ISO 8601.',
};
export function parse<T>(schema: Joi.Schema, body: unknown): T {
  const result = schema.validate(body, {
    abortEarly: false,
    convert: false,
    messages: MESSAGES,
  });
  const error = result.error;
  if (error)
    throw new BadRequestException({
      message: 'Revisa los campos indicados.',
      errors: error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.type in MESSAGES ? d.message : 'Valor inválido.',
      })),
    });
  return result.value as T;
}
export function validateReferral(body: unknown) {
  const v = parse<CampaignInput>(referralSchema, body);
  const p = v.participant;
  if (
    p.documentType &&
    !new RegExp('^\\d{' + IDENTITY_DOCUMENT_DIGITS[p.documentType] + '}$').test(
      p.documentNumber!,
    )
  )
    throw new BadRequestException({
      message: 'Documento inválido.',
      errors: [
        {
          field: 'participant.documentNumber',
          message: 'Número inválido para ' + p.documentType,
        },
      ],
    });
  if (
    Date.parse(v.consent.signedAt) > Date.parse(v.referredAt) ||
    Date.parse(v.referredAt) > Date.now()
  )
    throw new BadRequestException({
      message: 'Revisa las fechas de consentimiento y envío.',
      errors: [
        {
          field: 'referredAt',
          message:
            'Debe ser posterior al consentimiento y no estar en el futuro.',
        },
      ],
    });
  return v;
}
export const revisionSchema = Joi.string()
  .pattern(/^\d{1,19}$/)
  .custom((value: string, helpers) =>
    BigInt(value) <= 9223372036854775807n
      ? value
      : helpers.error('any.invalid'),
  )
  .required();

export function correction(body: unknown, action: string) {
  return parse<Correction>(
    Joi.object({
      actorId: text,
      revision: revisionSchema,
      ...(action === 'CONTACT' ? { phone } : { reason: text }),
    }).required(),
    body,
  );
}
export function conflict(code: string, message: string): never {
  throw new ConflictException({ code, message });
}
export function failure(e: unknown) {
  const status = e instanceof HttpException ? e.getStatus() : 503;
  const response = e instanceof HttpException ? e.getResponse() : null;
  const data =
    typeof response === 'object' && response
      ? (response as { code?: string; errors?: unknown })
      : undefined;
  return {
    status,
    accepted: false,
    code:
      data?.code ??
      (
        {
          400: 'VALIDATION_ERROR',
          401: 'UNAUTHORIZED',
          403: 'FORBIDDEN',
          404: 'NOT_FOUND',
          409: 'CONFLICT',
          429: 'RATE_LIMITED',
        } as Record<number, string>
      )[status] ??
      'UNAVAILABLE',
    message:
      e instanceof HttpException
        ? e.message
        : 'SEPA no está disponible. Reintenta más tarde.',
    errors: data?.errors,
    retryable: status >= 500 || status === 429,
  };
}

const log = new Logger('CampaignsIntegration');
const short = (v: unknown) =>
  typeof v === 'string' ? v.slice(0, 100) : undefined;
/**
 * Convierte el error en la respuesta del contrato y lo registra en el log. Los rechazos no se
 * guardan en el CRM. Solo se registran identificadores de origen y códigos, nunca nombre,
 * teléfono, documento ni credenciales.
 */
export function rejection(
  e: unknown,
  route: string,
  body?: unknown,
  index?: number,
) {
  const error = failure(e);
  const b = (body && typeof body === 'object' ? body : {}) as {
    externalReferralId?: unknown;
    campaign?: { id?: unknown };
    participant?: { id?: unknown };
  };
  const entry = {
    msg: 'Solicitud de Campañas rechazada',
    route,
    index,
    status: error.status,
    code: error.code,
    retryable: error.retryable,
    externalReferralId: short(b.externalReferralId),
    externalCampaignId: short(b.campaign?.id),
    externalParticipantId: short(b.participant?.id),
    fields: (error.errors as { field?: string }[] | undefined)?.map(
      (f) => f.field,
    ),
  };
  if (error.status >= 500)
    log.error({ ...entry, stack: e instanceof Error ? e.stack : undefined });
  else log.warn(entry);
  return error;
}
