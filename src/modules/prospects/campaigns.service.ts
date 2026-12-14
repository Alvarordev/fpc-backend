import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CampaignInput, Correction, conflict } from './campaign-input';
import { lockCase, origin, record, transition } from './prospect-workflow';

export interface Summary {
  referralId: string;
  prospectId: string;
  revision: string;
  status: string;
}
interface Match {
  id: string;
  patient_id: string | null;
  document_number: string | null;
  do_not_contact: boolean;
}
interface PatientMatch {
  id: string;
  status: string;
  activity_status: string;
  deceased_at: string | null;
  dni: string | null;
}
export interface Receipt {
  accepted: true;
  result: string;
  referralId: string;
  prospectId: string;
  status: string;
  url: string;
}
const summary = `SELECT r.id "referralId",r.prospect_id "prospectId",r.external_referral_id "externalReferralId",
 r.external_campaign_id "externalCampaignId",r.external_participant_id "externalParticipantId",r.status,
 CASE WHEN r.status IN ('ENROLLED','ALREADY_ENROLLED') THEN coalesce(patient.activity_status IN ('ACTIVE','REACTIVE') AND patient.deceased_at IS NULL,false) ELSE false END "activePatient",
 json_build_object(
   'status',(SELECT max(created_at) FROM prospect_status_history WHERE referral_id=r.id AND previous_status IS DISTINCT FROM status),
   'contactAttempts',(SELECT max(created_at) FROM prospect_interactions WHERE referral_id=r.id AND direction='OUTBOUND'),
   'lastContactAttemptAt',(SELECT created_at FROM prospect_interactions WHERE referral_id=r.id AND direction='OUTBOUND' ORDER BY occurred_at DESC LIMIT 1),
   'closureReason',(SELECT max(created_at) FROM prospect_status_history WHERE referral_id=r.id AND previous_status IS DISTINCT FROM status),
   'firstContactAt',(SELECT created_at FROM prospect_interactions WHERE referral_id=r.id AND outcome NOT IN ('WRONG_NUMBER','NO_ANSWER') ORDER BY occurred_at LIMIT 1),
   'contact',(SELECT max(created_at) FROM prospect_status_history WHERE referral_id=r.id AND action IN ('CONTACT','CREATE')),
   'activePatient',r.updated_at
 ) "fieldUpdatedAt",
 r.closure_reason "closureReason",r.received_at "receivedAt",r.updated_at "updatedAt",r.revision::text revision,
 '/prospectos/'||r.prospect_id url,
 (SELECT count(*)::int FROM prospect_interactions i WHERE i.referral_id=r.id AND direction='OUTBOUND') "contactAttempts",
 (SELECT max(occurred_at) FROM prospect_interactions i WHERE i.referral_id=r.id AND direction='OUTBOUND') "lastContactAttemptAt",
 (SELECT min(occurred_at) FROM prospect_interactions i WHERE i.referral_id=r.id AND outcome NOT IN ('WRONG_NUMBER','NO_ANSWER')) "firstContactAt",
 (SELECT max(created_at) FROM prospect_status_history h WHERE h.referral_id=r.id AND action='ENROLL' AND status='ENROLLED') "enrolledAt",
 CASE WHEN r.status IN ('NOT_ENROLLED','CANCELLED') THEN (SELECT max(created_at) FROM prospect_status_history h
 WHERE h.referral_id=r.id AND h.status IN ('NOT_ENROLLED','CANCELLED') AND h.previous_status IS DISTINCT FROM h.status) END "closedAt",
 (SELECT json_agg(json_build_object('status',h.status,'at',h.created_at) ORDER BY h.created_at) FROM prospect_status_history h
 WHERE h.referral_id=r.id AND h.status IS DISTINCT FROM h.previous_status) history,
 (SELECT json_object_agg(action,stamp) FROM (SELECT action,max(created_at) stamp FROM prospect_status_history h WHERE h.referral_id=r.id GROUP BY action) times) "updatedByAction"
 FROM prospect_referrals r JOIN prospects p ON p.id=r.prospect_id LEFT JOIN patients patient ON patient.id=p.patient_id WHERE r.external_referral_id IS NOT NULL`;

@Injectable()
export class CampaignsService {
  constructor(private readonly db: DataSource) {}
  async health() {
    await this.db.query('SELECT 1');
    return { available: true };
  }
  async detail(id: string, m = this.db.manager) {
    const [row] = await m.query<Summary[]>(summary + ' AND r.id=$1', [id]);
    if (!row) throw new NotFoundException('Derivación no encontrada.');
    return row;
  }
  async changes(cursor: string) {
    const items = await this.db.query<Summary[]>(
      summary + ' AND r.revision>$1::bigint ORDER BY r.revision LIMIT 101',
      [cursor],
    );
    const page = items.slice(0, 100);
    return {
      items: page,
      nextCursor: page.at(-1)?.revision ?? cursor,
      hasMore: items.length > 100,
    };
  }
  receive(v: CampaignInput) {
    return this.db.transaction(async (m) => {
      const {
        participant: p,
        campaign: c,
        screening: s,
        consent: k,
        externalReferralId: key,
      } = v;
      // Serialize retries and identity resolution, including simultaneous first referrals.
      for (const label of [
        'ref:' + key,
        'participant:' + p.id,
        ...(p.documentNumber ? ['doc:' + p.documentNumber] : []),
      ])
        await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
          label,
        ]);
      const [{ hash }] = await m.query<{ hash: string }[]>(
        "SELECT encode(sha256(convert_to($1::jsonb::text,'UTF8')),'hex') hash",
        [JSON.stringify(v)],
      );
      const [old] = await m.query<
        { request_hash: string; initial_response: Receipt }[]
      >(
        'SELECT request_hash,initial_response FROM prospect_referrals WHERE external_referral_id=$1',
        [key],
      );
      if (old) {
        if (old.request_hash !== hash)
          conflict(
            'DUPLICATE',
            'Ya existe una derivación distinta con esa referencia.',
          );
        return old.initial_response;
      }
      const [patient] = await m.query<PatientMatch[]>(
        'SELECT id,status,activity_status,deceased_at,dni FROM patients WHERE dni=$1 FOR UPDATE',
        [p.documentNumber],
      );
      const matches = await m.query<Match[]>(
        `SELECT * FROM prospects WHERE patient_id=$1 OR (document_type=$2 AND document_number=$3)
    OR id IN (SELECT prospect_id FROM prospect_referrals WHERE external_participant_id=$4) ORDER BY id FOR UPDATE`,
        [patient?.id, p.documentType, p.documentNumber, p.id],
      );
      const existing = matches[0];
      if (
        matches.length > 1 ||
        (existing?.document_number &&
          p.documentNumber &&
          existing.document_number !== p.documentNumber) ||
        (patient && existing?.patient_id && patient.id !== existing.patient_id)
      )
        conflict(
          'AMBIGUOUS_IDENTITY',
          'La identidad requiere revisión en SEPA.',
        );
      const linked =
        patient ??
        (existing?.patient_id
          ? (
              await m.query<PatientMatch[]>(
                'SELECT id,status,activity_status,deceased_at,dni FROM patients WHERE id=$1',
                [existing.patient_id],
              )
            )[0]
          : undefined);
      if (linked?.dni && p.documentNumber && linked.dni !== p.documentNumber)
        conflict(
          'AMBIGUOUS_IDENTITY',
          'El documento requiere revisión en SEPA.',
        );
      if (linked?.deceased_at || linked?.activity_status === 'INACTIVE')
        conflict(
          'REVIEW_REQUIRED',
          'La ficha requiere revisión en SEPA antes de iniciar contacto.',
        );
      const enrolled = linked?.status === 'ENROLLED';
      const id =
        existing?.id ??
        (
          await m.query<{ id: string }[]>(
            `INSERT INTO prospects(full_name,primary_phone,document_type,document_number,patient_id)
    VALUES($1,$2,$3,$4,$5) RETURNING id`,
            [p.fullName, p.phone, p.documentType, p.documentNumber, linked?.id],
          )
        )[0].id;
      if (existing)
        await m.query(
          'UPDATE prospects SET document_type=coalesce(document_type,$2),document_number=coalesce(document_number,$3),patient_id=coalesce(patient_id,$4) WHERE id=$1',
          [id, p.documentType, p.documentNumber, linked?.id],
        );
      // Keep each source's phone separate: a correction must not overwrite a verified contact.
      const [contact] = await m.query<{ id: string }[]>(
        'INSERT INTO prospect_contacts(prospect_id,full_name,phone,is_primary) VALUES($1,$2,$3,$4) RETURNING id',
        [id, p.fullName, p.phone, !existing],
      );
      const status = enrolled
        ? 'ALREADY_ENROLLED'
        : existing?.do_not_contact
          ? 'NOT_ENROLLED'
          : 'RECEIVED';
      const [r] = await m.query<{ id: string }[]>(
        `INSERT INTO prospect_referrals(prospect_id,source,entry_date,notes,external_referral_id,external_campaign_id,external_participant_id,campaign_name,health_center,screening_type,screening_result,priority,consent_granted,consent_version,consented_at,consent_evidence_id,referred_by,referred_at,status,closure_reason,request_hash,contact_id,screened_on,referrer_name)
   VALUES($1,'Campaña',($2::timestamptz AT TIME ZONE 'America/Lima')::date,$3,$4,$5,$6,$7,$8,$9,$10,$11,true,$12,$13,$14,$15,$2,$16,$17,$18,$19,$20,$21) RETURNING id`,
        [
          id,
          v.referredAt,
          s.notes,
          key,
          c.id,
          p.id,
          c.name,
          c.healthCenter,
          s.type,
          s.result,
          s.priority,
          k.version,
          k.signedAt,
          k.evidenceId,
          v.referredBy.id,
          status,
          status === 'NOT_ENROLLED' ? 'DO_NOT_CONTACT' : null,
          hash,
          contact.id,
          s.performedAt?.slice(0, 10),
          v.referredBy.name,
        ],
      );
      await record(m, id, r.id, null, 'CREATE', null, null, v.referredBy.id);
      const receipt = {
        accepted: true as const,
        result: enrolled
          ? 'ALREADY_ENROLLED'
          : existing
            ? 'EXISTING_PROSPECT'
            : 'CREATED',
        referralId: r.id,
        prospectId: id,
        status,
        url: '/prospectos/' + id,
      };
      await m.query(
        'UPDATE prospect_referrals SET initial_response=$2 WHERE id=$1',
        [r.id, receipt],
      );
      return receipt;
    });
  }
  modify(id: string, action: 'CANCEL' | 'CONTACT' | 'REOPEN', v: Correction) {
    return this.db.transaction(async (m) => {
      const { prospectId } = await this.detail(id, m);
      const p = await lockCase(m, prospectId);
      const r = await origin(m, p.id, id);
      if (
        p.patient_id &&
        (
          await m.query<unknown[]>(
            "SELECT FROM patients WHERE id=$1 AND (status='ENROLLED' OR deceased_at IS NOT NULL)",
            [p.patient_id],
          )
        ).length
      )
        conflict('CLOSED', 'La persona ya no admite cambios de captación.');
      if (r.revision !== v.revision)
        conflict('STALE', 'Actualiza la derivación antes de modificarla.');
      if (['ENROLLED', 'ALREADY_ENROLLED', 'CANCELLED'].includes(r.status))
        conflict('CLOSED', 'La derivación ya no admite modificaciones.');
      if (action === 'CONTACT') {
        const [verified] = await m.query<unknown[]>(
          `SELECT FROM prospect_status_history WHERE referral_id=$1 AND actor_id IS NOT NULL AND action='CONTACT'`,
          [id],
        );
        if (verified)
          conflict(
            'VERIFIED_CONTACT',
            'El contacto fue corregido en SEPA. Solicita revisión.',
          );
        await m.query(
          'UPDATE prospect_contacts SET phone=$1 WHERE id=$2 AND prospect_id=$3',
          [v.phone, r.contact_id, p.id],
        );
      }
      if (action === 'REOPEN') {
        if (r.closure_reason !== 'INVALID_DATA' || p.do_not_contact)
          conflict(
            'NOT_REOPENABLE',
            'Solo se reabren casos cerrados por datos erróneos.',
          );
        const [corrected] = await m.query<unknown[]>(
          `SELECT FROM prospect_status_history WHERE referral_id=$1 AND action='CONTACT'
     AND created_at>(SELECT max(created_at) FROM prospect_status_history WHERE referral_id=$1 AND action='CLOSE')`,
          [id],
        );
        if (!corrected)
          conflict(
            'CORRECTION_REQUIRED',
            'Corrige el contacto antes de reabrir.',
          );
      }
      const next = transition(
        r,
        { action, version: p.version, referralId: id, notes: v.reason },
        p.do_not_contact,
      );
      await m.query(
        'UPDATE prospect_referrals SET status=$2,closure_reason=$3,scheduled_at=$4 WHERE id=$1',
        [id, next.status, next.reason, next.scheduled],
      );
      await record(m, p.id, id, null, action, r.status, v.reason, v.actorId);
      return this.detail(id, m);
    });
  }
}
