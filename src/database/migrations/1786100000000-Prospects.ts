import { MigrationInterface, QueryRunner } from 'typeorm';

export class Prospects1786100000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`
      CREATE TABLE prospects (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        patient_id uuid UNIQUE REFERENCES patients(id) ON DELETE SET NULL,
        full_name text, document_type text, document_number text, birth_date date, primary_phone text, email text,
        agent_id uuid REFERENCES agents(id),
        do_not_contact boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1
      );
      CREATE UNIQUE INDEX prospects_identity ON prospects(document_type,document_number);
      CREATE TABLE prospect_contacts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        prospect_id uuid NOT NULL REFERENCES prospects(id),
        full_name text NOT NULL, phone text, relationship text, institution text, is_primary boolean NOT NULL DEFAULT true,
        UNIQUE(prospect_id,id)
      );
      CREATE UNIQUE INDEX prospect_primary ON prospect_contacts(prospect_id) WHERE is_primary;
      CREATE TABLE prospect_referrals (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        prospect_id uuid NOT NULL REFERENCES prospects(id),
        request_hash text, initial_response jsonb, contact_id uuid, revision bigint,
        FOREIGN KEY(prospect_id,contact_id) REFERENCES prospect_contacts(prospect_id,id),
        source text NOT NULL, entry_date date NOT NULL, notes text,
        external_referral_id text, external_campaign_id text, external_participant_id text, campaign_name text,
        health_center text, screened_on date, referrer_name text, screening_type text, screening_result text, priority text,
        consent_granted boolean, consent_version text, consented_at timestamptz, consent_evidence_id text,
        referred_by text, referred_at timestamptz,
        status text NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED','IN_CONTACT','NOT_ENROLLED','ENROLLED','CANCELLED','ALREADY_ENROLLED')),
        closure_reason text, scheduled_at timestamptz,
        received_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE(prospect_id,id), UNIQUE(source,external_referral_id),
        CHECK(scheduled_at IS NULL OR status IN ('RECEIVED','IN_CONTACT'))
      );
      -- Transactional cursor: concurrent writers cannot commit a later
      -- revision while an earlier one is still invisible to the reader.
      CREATE TABLE campaign_cursor (singleton boolean PRIMARY KEY CHECK(singleton), value bigint NOT NULL);
      INSERT INTO campaign_cursor VALUES(true,0);
      CREATE FUNCTION campaign_revision() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        NEW.updated_at=clock_timestamp();
        IF NEW.external_referral_id IS NOT NULL THEN
          UPDATE campaign_cursor SET value=value+1 RETURNING value INTO NEW.revision;
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER campaign_change BEFORE INSERT OR UPDATE ON prospect_referrals
        FOR EACH ROW EXECUTE FUNCTION campaign_revision();
      CREATE INDEX campaign_changes ON prospect_referrals(revision) WHERE revision IS NOT NULL;
      CREATE INDEX campaign_participant ON prospect_referrals(external_participant_id);
      CREATE INDEX prospect_due ON prospect_referrals(scheduled_at) WHERE scheduled_at IS NOT NULL;
      CREATE TABLE prospect_interactions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), prospect_id uuid NOT NULL REFERENCES prospects(id),
        referral_id uuid NOT NULL, contact_id uuid NOT NULL,
        actor_id uuid NOT NULL REFERENCES users(id), agent_id uuid REFERENCES agents(id),
        direction text NOT NULL CHECK(direction IN ('INBOUND','OUTBOUND')), channel text NOT NULL,
        notes text NOT NULL, guidance text, outcome text NOT NULL, occurred_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY(prospect_id,referral_id) REFERENCES prospect_referrals(prospect_id,id),
        FOREIGN KEY(prospect_id,contact_id) REFERENCES prospect_contacts(prospect_id,id)
      );
      CREATE INDEX prospect_attempts ON prospect_interactions(prospect_id,occurred_at);
      CREATE INDEX prospect_attempt_period ON prospect_interactions(occurred_at);
      CREATE TABLE prospect_status_history (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), prospect_id uuid NOT NULL REFERENCES prospects(id),
        referral_id uuid NOT NULL, actor_id uuid REFERENCES users(id),
        external_actor text, action text NOT NULL, previous_status text, status text NOT NULL, reason text,
        created_at timestamptz NOT NULL DEFAULT now(),
        FOREIGN KEY(prospect_id,referral_id) REFERENCES prospect_referrals(prospect_id,id)
      );
      CREATE INDEX prospect_events ON prospect_status_history(prospect_id,created_at);

      CREATE INDEX prospect_referral_attempts ON prospect_interactions(referral_id,occurred_at);
      CREATE INDEX prospect_referral_events ON prospect_status_history(referral_id,created_at);
      CREATE FUNCTION notify_campaign_activity() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        UPDATE prospect_referrals SET updated_at=clock_timestamp()
        WHERE prospect_id=(SELECT id FROM prospects WHERE patient_id=NEW.id)
          AND external_referral_id IS NOT NULL AND status IN ('ENROLLED','ALREADY_ENROLLED');
        RETURN NULL;
      END $$;
      CREATE TRIGGER campaign_patient_change AFTER UPDATE OF activity_status,deceased_at ON patients
        FOR EACH ROW WHEN (OLD.activity_status IS DISTINCT FROM NEW.activity_status OR OLD.deceased_at IS DISTINCT FROM NEW.deceased_at)
        EXECUTE FUNCTION notify_campaign_activity();

      -- Preserve the existing patient key and clinical history. The legacy
      -- companion conversion path can still create unenrolled patients.
      CREATE FUNCTION import_sepa_contact(pid uuid) RETURNS void LANGUAGE plpgsql AS $$
      DECLARE p patients%ROWTYPE; prospect uuid; referral uuid;
      BEGIN
        SELECT * INTO p FROM patients WHERE id=pid AND status='UNENROLLED';
        IF NOT FOUND THEN RETURN; END IF;
        IF p.dni IS NOT NULL AND p.document_type IS NOT NULL THEN
          UPDATE prospects SET patient_id=pid,version=version+1,updated_at=now()
            WHERE document_type=p.document_type AND document_number=p.dni AND patient_id IS NULL;
          IF FOUND THEN RETURN; END IF;
        END IF;
        INSERT INTO prospects(patient_id,full_name,document_type,document_number,birth_date,primary_phone,email,created_at,do_not_contact)
          VALUES(pid,p.full_name,p.document_type,p.dni,p.birth_date,p.primary_phone,p.email,p.created_at,p.deceased_at IS NOT NULL)
          ON CONFLICT(patient_id) DO NOTHING RETURNING id INTO prospect;
        IF prospect IS NULL THEN RETURN; END IF;
        INSERT INTO prospect_contacts(prospect_id,full_name,phone) VALUES(prospect,p.full_name,p.primary_phone);
        INSERT INTO prospect_referrals(prospect_id,source,entry_date,received_at)
          VALUES(prospect,'Registro anterior',(p.created_at AT TIME ZONE 'America/Lima')::date,p.created_at) RETURNING id INTO referral;
        INSERT INTO prospect_status_history(prospect_id,referral_id,action,status,created_at)
          VALUES(prospect,referral,'IMPORT','RECEIVED',p.created_at);
      END $$;
      CREATE FUNCTION sync_sepa_contact() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        PERFORM import_sepa_contact(NEW.id);
        RETURN NULL;
      END $$;
      CREATE CONSTRAINT TRIGGER import_unenrolled AFTER INSERT ON patients
        DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.status='UNENROLLED') EXECUTE FUNCTION sync_sepa_contact();
      SELECT import_sepa_contact(id) FROM patients WHERE status='UNENROLLED';
    `);
  }
  async down(q: QueryRunner) {
    await q.query(`
      DROP TRIGGER campaign_patient_change ON patients;
      DROP FUNCTION notify_campaign_activity();
      DROP TRIGGER campaign_change ON prospect_referrals;
      DROP FUNCTION campaign_revision();
      DROP TABLE campaign_cursor;
      DROP TRIGGER import_unenrolled ON patients;
      DROP FUNCTION sync_sepa_contact();
      DROP FUNCTION import_sepa_contact(uuid);
      DROP TABLE prospect_status_history,prospect_interactions,prospect_referrals,prospect_contacts,prospects;
    `);
  }
}
