import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { FollowUp } from './follow-up.entity';
import { Patient } from './patient.entity';
import { PsychooncologyAppointment } from './psychooncology-appointment.entity';
import { User } from './user.entity';

export enum SurveyType {
  ENROLLMENT = 'ENROLLMENT',
  THREE_MONTHS = 'THREE_MONTHS',
  PSYCHOONCOLOGY = 'PSYCHOONCOLOGY',
  TALK = 'TALK',
  /** AT-007: ¿SEPA le ayudó a navegar el sistema de salud? (ticket #53). */
  SEPA_NAVIGATION = 'SEPA_NAVIGATION',
}

/** Answer of a SEPA_NAVIGATION survey. MUCH and A_LITTLE both count for AT-007. */
export enum SurveyNavigationAnswer {
  MUCH = 'MUCH',
  A_LITTLE = 'A_LITTLE',
  NO = 'NO',
}

export enum SurveyChannel {
  CALL = 'CALL',
  WHATSAPP = 'WHATSAPP',
  VIDEO_CALL = 'VIDEO_CALL',
  EMAIL = 'EMAIL',
  IN_PERSON = 'IN_PERSON',
  FORM = 'FORM',
}

/**
 * A survey answer collected by an agent or imported (EN1): a 1–5 satisfaction
 * rating, or a navigation answer for SEPA_NAVIGATION. Hidden surveys were
 * entered by mistake; they stay for traceability but count nowhere.
 */
@Entity('surveys')
@Index('IDX_surveys_patient_type', ['patientId', 'type'])
@Index('IDX_surveys_answered_at', ['answeredAt'])
export class Survey {
  @PrimaryColumn('uuid', { default: () => 'gen_random_uuid()' }) id!: string;

  @Column({ name: 'patient_id', type: 'uuid' }) patientId!: string;
  @ManyToOne(() => Patient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient!: Patient;

  @Column({ type: 'varchar', length: 20 }) type!: SurveyType;
  /** 0–5; NULL only for SEPA_NAVIGATION. */
  @Column({ type: 'smallint', nullable: true }) rating!: number | null;
  @Column({
    name: 'navigation_answer',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  navigationAnswer!: SurveyNavigationAnswer | null;
  @Column({ type: 'text', nullable: true }) comment!: string | null;
  @Column({ type: 'varchar', length: 20 }) channel!: SurveyChannel;

  @Column({ name: 'answered_at', type: 'timestamptz' }) answeredAt!: Date;

  @Column({ name: 'follow_up_id', type: 'uuid', nullable: true })
  followUpId!: string | null;
  @ManyToOne(() => FollowUp, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'follow_up_id' })
  followUp!: FollowUp | null;

  @Column({
    name: 'psychooncology_appointment_id',
    type: 'uuid',
    nullable: true,
  })
  psychooncologyAppointmentId!: string | null;
  @ManyToOne(() => PsychooncologyAppointment, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'psychooncology_appointment_id' })
  psychooncologyAppointment!: PsychooncologyAppointment | null;

  @Column({ name: 'actor_user_id', type: 'uuid', nullable: true })
  actorUserId!: string | null;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'actor_user_id' })
  actor!: User | null;

  @Column({ name: 'updated_by_user_id', type: 'uuid', nullable: true })
  updatedByUserId!: string | null;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by_user_id' })
  updatedBy!: User | null;

  @Column({ name: 'hidden_at', type: 'timestamptz', nullable: true })
  hiddenAt!: Date | null;
  @Column({ name: 'hidden_by_user_id', type: 'uuid', nullable: true })
  hiddenByUserId!: string | null;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'hidden_by_user_id' })
  hiddenBy!: User | null;
  @Column({ name: 'hidden_reason', type: 'text', nullable: true })
  hiddenReason!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
