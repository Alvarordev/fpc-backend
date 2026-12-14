import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { Patient } from '../../database/entities/patient.entity';
import type { ProspectAction } from './prospects.dto';

export interface CaseRow {
  id: string;
  patient_id: string | null;
  version: number;
  do_not_contact: boolean;
  document_number: string | null;
  agent_id: string | null;
}
export interface Origin {
  id: string;
  status: string;
  closure_reason: string | null;
  contact_id: string | null;
  revision: string | null;
  scheduled_at: Date | null;
}
export const active = (s: string) => s === 'RECEIVED' || s === 'IN_CONTACT';
export async function lockCase(m: EntityManager, id: string, version?: number) {
  const [p] = await m.query<CaseRow[]>(
    'SELECT * FROM prospects WHERE id=$1 FOR UPDATE',
    [id],
  );
  if (!p) throw new NotFoundException('Prospecto no encontrado.');
  if (version !== undefined && p.version !== version)
    throw new ConflictException(
      'La ficha cambió. Actualiza antes de continuar.',
    );
  return p;
}
export async function origin(m: EntityManager, id: string, rid: string) {
  const [r] = await m.query<Origin[]>(
    'SELECT * FROM prospect_referrals WHERE prospect_id=$1 AND id=$2',
    [id, rid],
  );
  if (!r) throw new NotFoundException('Derivación no encontrada.');
  return r;
}
export async function record(
  m: EntityManager,
  id: string,
  rid: string,
  actor: string | null,
  action: string,
  previous: string | null,
  reason?: string | null,
  external?: string,
) {
  await m.query(
    `INSERT INTO prospect_status_history(prospect_id,referral_id,actor_id,action,previous_status,status,reason,external_actor)
 SELECT prospect_id,id,$3,$4,$5,status,$6,$7 FROM prospect_referrals WHERE prospect_id=$1 AND id=$2`,
    [id, rid, actor, action, previous, reason, external],
  );
  await m.query(
    'UPDATE prospects SET version=version+1,updated_at=clock_timestamp() WHERE id=$1',
    [id],
  );
}
export function transition(r: Origin, a: ProspectAction, blocked: boolean) {
  let status = r.status,
    reason = r.closure_reason,
    scheduled = r.scheduled_at;
  if (a.action === 'REOPEN') {
    if (status !== 'NOT_ENROLLED' || blocked)
      throw new ConflictException('No se puede reabrir esta gestión.');
    status = 'IN_CONTACT';
    reason = null;
  } else if (a.action === 'CANCEL' || a.action === 'CLOSE') {
    if (
      !active(status) &&
      !(a.action === 'CANCEL' && status === 'NOT_ENROLLED')
    )
      throw new ConflictException('La gestión ya está cerrada.');
    if (a.action === 'CANCEL' && !a.notes?.trim())
      throw new BadRequestException('Indica el motivo de anulación.');
    if (
      a.action === 'CLOSE' &&
      (!a.reason || (a.reason === 'OTHER' && !a.notes?.trim()))
    )
      throw new BadRequestException('Indica el motivo de cierre.');
    status = a.action === 'CANCEL' ? 'CANCELLED' : 'NOT_ENROLLED';
    reason = a.action === 'CLOSE' ? a.reason! : null;
    scheduled = null;
  } else if (a.action === 'INTERACTION') {
    if (
      status === 'CANCELLED' ||
      status === 'ENROLLED' ||
      status === 'ALREADY_ENROLLED'
    )
      throw new ConflictException('Selecciona una gestión válida.');
    if (a.direction === 'OUTBOUND' && (!active(status) || blocked))
      throw new ConflictException('No se permite el contacto saliente.');
    if (active(status)) status = 'IN_CONTACT';
    if (a.direction === 'OUTBOUND') scheduled = null;
    if (a.outcome === 'CALL_BACK' && !a.scheduledAt)
      throw new BadRequestException('Indica cuándo volver a llamar.');
    if (a.outcome === 'DO_NOT_CALL') {
      status = 'NOT_ENROLLED';
      reason = 'DO_NOT_CONTACT';
      scheduled = null;
    }
  }
  if (a.scheduledAt && !['SCHEDULE', 'INTERACTION'].includes(a.action))
    throw new BadRequestException('Acción inválida para agendar.');
  if (a.action === 'SCHEDULE' || a.scheduledAt) {
    if (!active(status) || blocked)
      throw new ConflictException('No se puede agendar el contacto.');
    scheduled = a.scheduledAt ? new Date(a.scheduledAt) : null;
  }
  return { status, reason, scheduled };
}

export async function linkEnrollment(
  m: EntityManager,
  patient: Patient,
  actor: string,
  rid?: string,
) {
  const [row] = await m.query<{ id: string }[]>(
    rid
      ? 'SELECT prospect_id id FROM prospect_referrals WHERE id=$1'
      : 'SELECT id FROM prospects WHERE patient_id=$1 OR (patient_id IS NULL AND document_type=$2 AND document_number=$3) ORDER BY patient_id NULLS LAST LIMIT 1',
    rid ? [rid] : [patient.id, patient.documentType, patient.dni],
  );
  if (!row) {
    if (rid) throw new NotFoundException('Derivación no encontrada.');
    return;
  }
  const p = await lockCase(m, row.id);
  if (
    (p.patient_id && p.patient_id !== patient.id) ||
    (p.document_number && p.document_number !== patient.dni)
  )
    throw new ConflictException(
      'Verifica la identidad del prospecto antes de enrolar.',
    );
  const refs = await m.query<Origin[]>(
    'SELECT * FROM prospect_referrals WHERE prospect_id=$1 ORDER BY received_at DESC',
    [p.id],
  );
  const selected = rid
    ? refs.find((r) => r.id === rid)
    : refs.find((r) => active(r.status));
  if (rid && (!selected || !active(selected.status)))
    throw new ConflictException('La derivación ya no está abierta.');
  await m.query(
    `UPDATE prospects SET patient_id=$2,full_name=$3,document_number=$4,document_type=$5,version=version+1,updated_at=now() WHERE id=$1`,
    [p.id, patient.id, patient.fullName, patient.dni, patient.documentType],
  );
  for (const r of refs.filter((r) => active(r.status))) {
    const status = r.id === selected?.id ? 'ENROLLED' : 'ALREADY_ENROLLED';
    await m.query(
      'UPDATE prospect_referrals SET status=$2,scheduled_at=NULL WHERE id=$1',
      [r.id, status],
    );
    await record(m, p.id, r.id, actor, 'ENROLL', r.status);
  }
}
