import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  AddReferral,
  NewProspect,
  ProspectAction,
  ProspectDetail,
  ProspectPage,
  ProspectQuery,
  ReferralInput,
} from './prospects.dto';
import { lockCase, origin, record, transition } from './prospect-workflow';

const rows = `SELECT p.id,p.version,p.patient_id,p.agent_id,p.do_not_contact,a.full_name agent,c.full_name,c.phone,
 latest.source,latest.entry_date::text,summary.scheduled_at,attempts.attempts,attempts.last_contact,
 CASE WHEN patient.status='ENROLLED' THEN 'ENROLLED' WHEN summary.started THEN 'IN_CONTACT'
 WHEN summary.open THEN 'RECEIVED' WHEN summary.closed THEN 'NOT_ENROLLED' ELSE 'CANCELLED' END status
 FROM prospects p JOIN prospect_contacts c ON c.prospect_id=p.id AND c.is_primary
 LEFT JOIN agents a ON a.id=p.agent_id LEFT JOIN patients patient ON patient.id=p.patient_id
 CROSS JOIN LATERAL (SELECT COALESCE(campaign_name,source) source,entry_date FROM prospect_referrals WHERE prospect_id=p.id
 ORDER BY scheduled_at NULLS LAST,received_at DESC LIMIT 1) latest
 CROSS JOIN LATERAL (SELECT min(scheduled_at) scheduled_at,bool_or(status='IN_CONTACT') started,bool_or(status='RECEIVED') open,
 bool_or(status='NOT_ENROLLED') closed FROM prospect_referrals WHERE prospect_id=p.id) summary
 CROSS JOIN LATERAL (SELECT count(*) FILTER(WHERE direction='OUTBOUND')::int attempts,max(occurred_at) last_contact
 FROM prospect_interactions WHERE prospect_id=p.id) attempts`;

async function assign(m: EntityManager, id: string, agent?: string) {
  if (!agent) throw new BadRequestException('Selecciona un agente.');
  const [found] = await m.query<{ id: string }[]>(
    'SELECT a.id FROM agents a JOIN users u ON a.user_id=u.id WHERE a.id=$1 AND u.is_active',
    [agent],
  );
  if (!found) throw new BadRequestException('El agente no está disponible.');
  await m.query('UPDATE prospects SET agent_id=$2 WHERE id=$1', [id, agent]);
}

async function addOrigin(
  m: EntityManager,
  id: string,
  input: ReferralInput,
  actor: string,
) {
  const [r] = await m.query<{ id: string }[]>(
    `INSERT INTO prospect_referrals(prospect_id,entry_date,source,notes,scheduled_at)
 VALUES($1,$2,$3,$4,$5) RETURNING id`,
    [
      id,
      input.entryDate,
      input.source.trim(),
      input.notes?.trim(),
      input.scheduledAt,
    ],
  );
  await record(m, id, r.id, actor, 'CREATE', null);
  return { id };
}

export const PROSPECTS_DEFAULT_PAGE_SIZE = 30;
@Injectable()
export class ProspectsService {
  constructor(private readonly db: DataSource) {}
  async list(q: ProspectQuery, user: string) {
    const [page] = await this.db.query<ProspectPage[]>(
      `WITH filtered AS (
   SELECT x.* FROM (${rows} WHERE
    ($1::text IS NULL OR EXISTS(SELECT FROM prospect_contacts cc WHERE cc.prospect_id=p.id AND concat_ws(' ',cc.full_name,cc.phone,p.document_number) ILIKE '%'||$1||'%'))
    AND ($2::uuid IS NULL OR p.agent_id=$2)
    AND ($3::text IS NULL OR (summary.scheduled_at IS NOT NULL AND ($3='all' OR a.user_id=$4)))
    AND EXISTS(SELECT FROM prospect_referrals f WHERE f.prospect_id=p.id
      AND ($5::text IS NULL OR concat_ws(' ',f.source,f.campaign_name) ILIKE '%'||$5||'%')
      AND ($6::date IS NULL OR f.entry_date=$6)
      AND ($7::text IS NULL OR f.closure_reason=$7))
   ) x WHERE ($8::text IS NULL OR x.status=$8)
  ) SELECT (SELECT count(*)::int FROM filtered) total,coalesce(json_agg(sub),'[]') items FROM
   (SELECT * FROM filtered ORDER BY scheduled_at NULLS LAST,entry_date DESC,id LIMIT $10 OFFSET $9) sub`,
      [
        q.search,
        q.agentId,
        q.pending,
        user,
        q.source,
        q.date,
        q.reason,
        q.status,
        q.offset ?? 0,
        q.limit ?? PROSPECTS_DEFAULT_PAGE_SIZE,
      ],
    );
    return page;
  }
  async detail(id: string) {
    const [p] = await this.db.query<ProspectDetail[]>(
      `SELECT x.*,profile.full_name patient_name,profile.document_type,profile.document_number,profile.primary_phone,
  (SELECT json_agg(c ORDER BY is_primary DESC) FROM prospect_contacts c WHERE c.prospect_id=x.id) contacts,
  (SELECT json_agg(json_build_object('id',r.id,'source',source,'entry_date',entry_date,'notes',notes,'status',status,'closure_reason',closure_reason,
  'scheduled_at',scheduled_at,'campaign_name',campaign_name,'screening_result',screening_result,'screening_type',screening_type,'health_center',health_center,'contact_id',contact_id,'priority',priority,'screened_on',screened_on) ORDER BY received_at DESC)
   FROM prospect_referrals r WHERE r.prospect_id=x.id) referrals,
  coalesce((SELECT json_agg(to_jsonb(i)||jsonb_build_object('actor',coalesce(a.full_name,u.email)) ORDER BY occurred_at DESC)
   FROM prospect_interactions i JOIN users u ON u.id=i.actor_id LEFT JOIN agents a ON a.user_id=u.id WHERE i.prospect_id=x.id),'[]') interactions,
  (SELECT json_agg(to_jsonb(h)||jsonb_build_object('actor',coalesce(a.full_name,u.email,h.external_actor)) ORDER BY h.created_at DESC)
   FROM prospect_status_history h LEFT JOIN users u ON u.id=h.actor_id LEFT JOIN agents a ON a.user_id=u.id WHERE h.prospect_id=x.id) history
  FROM (${rows} WHERE p.id=$1) x JOIN prospects profile ON profile.id=x.id`,
      [id],
    );
    if (!p) throw new NotFoundException('Prospecto no encontrado.');
    return p;
  }
  create(input: NewProspect, actor: string) {
    return this.db.transaction(async (m) => {
      const [{ id }] = await m.query<{ id: string }[]>(
        'INSERT INTO prospects(agent_id) VALUES((SELECT id FROM agents WHERE user_id=$1)) RETURNING id',
        [actor],
      );
      if (input.agentId) await assign(m, id, input.agentId);
      await m.query(
        'INSERT INTO prospect_contacts(prospect_id,full_name,phone) VALUES($1,$2,$3)',
        [id, input.fullName.trim(), input.phone.trim()],
      );
      return addOrigin(m, id, input, actor);
    });
  }
  add(id: string, input: AddReferral, actor: string) {
    return this.db.transaction(async (m) => {
      const p = await lockCase(m, id, input.version);
      if (p.do_not_contact && input.scheduledAt)
        throw new ConflictException('No se permite agendar llamadas.');
      if (
        p.patient_id &&
        (
          await m.query<unknown[]>(
            "SELECT FROM patients WHERE id=$1 AND status='ENROLLED'",
            [p.patient_id],
          )
        ).length
      )
        throw new ConflictException('La persona ya está enrolada.');
      return addOrigin(m, id, input, actor);
    });
  }
  act(id: string, a: ProspectAction, actor: string) {
    return this.db.transaction(async (m) => {
      const p = await lockCase(m, id, a.version);
      const r = await origin(m, id, a.referralId);
      if (
        p.patient_id &&
        (
          await m.query<unknown[]>(
            "SELECT FROM patients WHERE id=$1 AND (status='ENROLLED' OR deceased_at IS NOT NULL)",
            [p.patient_id],
          )
        ).length
      )
        throw new ConflictException(
          'La ficha ya no admite gestiones de prospecto.',
        );
      const next = transition(r, a, p.do_not_contact);
      if (a.action === 'ASSIGN') await assign(m, id, a.agentId);
      if (a.action === 'ADD_CONTACT' || a.action === 'CONTACT') {
        if (!a.fullName?.trim() || !a.phone)
          throw new BadRequestException('Completa nombre y celular.');
        if (a.action === 'ADD_CONTACT')
          await m.query(
            'INSERT INTO prospect_contacts(prospect_id,full_name,phone,relationship,institution,is_primary) VALUES($1,$2,$3,$4,$5,false)',
            [id, a.fullName.trim(), a.phone, a.relationship, a.institution],
          );
        else {
          const [contact] = await m.query<unknown[]>(
            'WITH changed AS (UPDATE prospect_contacts SET full_name=$3,phone=$4,relationship=$5,institution=$6 WHERE prospect_id=$1 AND id=$2 RETURNING id) SELECT * FROM changed',
            [
              id,
              a.prospectContactId,
              a.fullName.trim(),
              a.phone,
              a.relationship,
              a.institution,
            ],
          );
          if (!contact) throw new BadRequestException('Contacto inválido.');
          const [source] = await m.query<{ id: string; status: string }[]>(
            'SELECT id,status FROM prospect_referrals WHERE prospect_id=$1 AND contact_id=$2',
            [id, a.prospectContactId],
          );
          if (source && source.id !== r.id) {
            await m.query(
              'UPDATE prospect_referrals SET updated_at=now() WHERE id=$1',
              [source.id],
            );
            await record(m, id, source.id, actor, 'CONTACT', source.status);
            return { id };
          }
        }
      }
      if (a.action === 'INTERACTION') {
        if (
          !a.notes?.trim() ||
          !a.direction ||
          !a.channel ||
          !a.outcome ||
          !a.occurredAt ||
          Date.parse(a.occurredAt) > Date.now() ||
          !a.prospectContactId
        )
          throw new BadRequestException(
            'Completa los datos y la nota de la comunicación con una fecha válida.',
          );
        if (a.outcome === 'ORIENTATION' && !a.guidance?.trim())
          throw new BadRequestException('Detalla la orientación brindada.');
        const [saved] = await m.query<unknown[]>(
          `INSERT INTO prospect_interactions(prospect_id,referral_id,contact_id,actor_id,agent_id,direction,channel,notes,guidance,outcome,occurred_at)
    SELECT $1,$2,c.id,$4,(SELECT id FROM agents WHERE user_id=$4),$5,$6,$7,$8,$9,$10 FROM prospect_contacts c WHERE c.prospect_id=$1 AND c.id=$3 RETURNING id`,
          [
            id,
            r.id,
            a.prospectContactId,
            actor,
            a.direction,
            a.channel,
            a.notes.trim(),
            a.guidance?.trim(),
            a.outcome,
            a.occurredAt,
          ],
        );
        if (!saved) throw new BadRequestException('Contacto inválido.');
      }
      if (next.reason === 'DO_NOT_CONTACT' && !p.do_not_contact) {
        await m.query('UPDATE prospects SET do_not_contact=true WHERE id=$1', [
          id,
        ]);
        await m.query(
          'UPDATE prospect_referrals SET scheduled_at=NULL WHERE prospect_id=$1 AND scheduled_at IS NOT NULL',
          [id],
        );
      }
      await m.query(
        'UPDATE prospect_referrals SET status=$2,closure_reason=$3,scheduled_at=$4 WHERE id=$1',
        [r.id, next.status, next.reason, next.scheduled],
      );
      await record(
        m,
        id,
        r.id,
        actor,
        a.action,
        r.status,
        ['CANCEL', 'CLOSE', 'REOPEN'].includes(a.action)
          ? a.notes || next.reason
          : null,
      );
      return { id };
    });
  }
}
