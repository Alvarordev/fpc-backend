import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';
import { FollowUp } from './follow-up.entity';
import { Patient } from './patient.entity';

export enum SepaSupportGroup {
  AURORA = 'AURORA',
  CEREZOS = 'CEREZOS',
}

export enum SepaWhatsAppChannel {
  COMUNIDAD_SEPA = 'COMUNIDAD_SEPA',
  SEPA_PREVENIMOS = 'SEPA_PREVENIMOS',
}

export type SepaWorkshop = { name: string; occurredOn: string };

@Entity('patient_sepa_workshop_responses')
@Index('IDX_patient_sepa_workshops_patient', ['patientId'])
@Check(
  'CHK_patient_sepa_workshops_response',
  'attended = (jsonb_array_length(workshops) > 0)',
)
export class PatientSepaWorkshopResponse {
  @PrimaryColumn('uuid', { name: 'follow_up_id' })
  followUpId!: string;

  @OneToOne(() => FollowUp, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'follow_up_id' })
  followUp!: FollowUp;

  @Column('uuid', { name: 'patient_id' })
  patientId!: string;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient!: Patient;

  @Column('boolean')
  attended!: boolean;

  @Column('jsonb')
  workshops!: SepaWorkshop[];
}
