import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { FollowUp } from './follow-up.entity';
import { Patient } from './patient.entity';

export enum PatientIncidentStatus {
  REPORTED = 'REPORTED',
  IN_REVIEW = 'IN_REVIEW',
  CLOSED = 'CLOSED',
}

@Entity('patient_incidents')
@Check(
  'CHK_patient_incidents_status',
  "status IN ('REPORTED', 'IN_REVIEW', 'CLOSED')",
)
@Index('IDX_patient_incidents_patient_updated', [
  'patientId',
  'updatedAt',
  'id',
])
@Index('IDX_patient_incidents_updated', ['updatedAt', 'id'])
export class PatientIncident {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column('uuid', { name: 'patient_id' })
  patientId!: string;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient!: Patient;

  @Column('uuid', { name: 'follow_up_id', nullable: true })
  followUpId!: string | null;

  @ManyToOne(() => FollowUp, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'follow_up_id' })
  followUp!: FollowUp | null;

  @Column('varchar', { length: 20, default: PatientIncidentStatus.REPORTED })
  status!: PatientIncidentStatus;

  @Column('varchar', { name: 'care_center', length: 255 })
  careCenter!: string;

  @Column('varchar', { name: 'medical_record_number', length: 100 })
  medicalRecordNumber!: string;

  @Column('varchar', { name: 'patient_condition', length: 500 })
  patientCondition!: string;

  @Column('varchar', { name: 'last_medical_action', length: 500 })
  lastMedicalAction!: string;

  @Column('text')
  context!: string;

  @Column('text')
  needs!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
