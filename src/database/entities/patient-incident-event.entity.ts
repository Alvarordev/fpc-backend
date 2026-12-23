import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { FollowUp } from './follow-up.entity';
import {
  PatientIncident,
  PatientIncidentStatus,
} from './patient-incident.entity';
import { User } from './user.entity';

@Entity('patient_incident_events')
@Check(
  'CHK_patient_incident_events_entry',
  "((body IS NOT NULL AND status IS NULL) OR (body IS NULL AND status IN ('REPORTED', 'IN_REVIEW', 'CLOSED') AND status IS NOT NULL))",
)
@Index('IDX_patient_incident_events_incident_date', [
  'incidentId',
  'createdAt',
  'id',
])
export class PatientIncidentEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid', { name: 'incident_id' })
  incidentId!: string;

  @ManyToOne(() => PatientIncident, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'incident_id' })
  incident!: PatientIncident;

  @Column('uuid', { name: 'follow_up_id', nullable: true })
  followUpId!: string | null;

  @ManyToOne(() => FollowUp, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'follow_up_id' })
  followUp!: FollowUp | null;

  @Column('uuid', { name: 'author_id', nullable: true })
  authorId!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'author_id' })
  author!: User | null;

  @Column('text', { nullable: true })
  body!: string | null;

  @Column('varchar', { length: 20, nullable: true })
  status!: PatientIncidentStatus | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
