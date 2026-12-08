import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { HealthCenter } from './health-center.entity';
import { FollowUp } from './follow-up.entity';
import { MedicalAppointmentStatus } from './medical-appointment-status.enum';
import { Patient } from './patient.entity';
import { PatientDiagnosis } from './patient-diagnosis.entity';
import { Reminder } from './reminder.entity';
import { User } from './user.entity';

@Entity('patient_medical_appointments')
@Check(`"status" IN ('SCHEDULED','COMPLETED','CANCELLED','NO_ANSWER')`)
// UQ_patient_medical_appointments_current: una cita vigente por paciente,
// diagnóstico y especialidad. Es un índice por expresión (COALESCE del
// diagnóstico), así que vive solo en la migración MedicalConsultationsByDiagnosis.
@Index('IDX_patient_medical_appointments_diagnosis_id', ['diagnosisId'])
@Index('IDX_patient_medical_appointments_patient_id', ['patientId'])
@Index('IDX_patient_medical_appointments_follow_up_id', ['followUpId'])
@Index('IDX_patient_medical_appointments_health_center_id', ['healthCenterId'])
@Index('IDX_patient_medical_appointments_referred_health_center_id', [
  'referredHealthCenterId',
])
@Index('IDX_patient_medical_appointments_reminder_id', ['reminderId'])
@Index('IDX_patient_medical_appointments_historical_loaded_by_id', [
  'historicalLoadedById',
])
export class PatientMedicalAppointment {
  @PrimaryColumn('uuid', { default: () => 'gen_random_uuid()' }) id!: string;
  @Column({ name: 'patient_id', type: 'uuid' }) patientId!: string;
  @ManyToOne(() => Patient)
  @JoinColumn({ name: 'patient_id' })
  patient!: Patient;
  @Column({ name: 'follow_up_id', type: 'uuid' }) followUpId!: string;
  @ManyToOne(() => FollowUp)
  @JoinColumn({ name: 'follow_up_id' })
  followUp!: FollowUp;
  @Column({ name: 'health_center_id', type: 'uuid', nullable: true })
  healthCenterId!: string | null;
  @ManyToOne(() => HealthCenter)
  @JoinColumn({ name: 'health_center_id' })
  healthCenter!: HealthCenter | null;
  @Column({ name: 'referred_health_center_id', type: 'uuid', nullable: true })
  referredHealthCenterId!: string | null;
  @ManyToOne(() => HealthCenter)
  @JoinColumn({ name: 'referred_health_center_id' })
  referredHealthCenter!: HealthCenter | null;
  /** Diagnóstico por el que se atiende; null si no se sabe o no hay. */
  @Column({ name: 'diagnosis_id', type: 'uuid', nullable: true })
  diagnosisId!: string | null;
  @ManyToOne(() => PatientDiagnosis, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'diagnosis_id' })
  diagnosis?: PatientDiagnosis | null;
  @Column({ type: 'varchar', length: 255 }) specialty!: string;
  @Column({ name: 'specialty_other', type: 'text', nullable: true })
  specialtyOther!: string | null;
  @Column({ name: 'appointment_date', type: 'date', nullable: true })
  appointmentDate!: string | null;
  @Column({ name: 'appointment_time', type: 'time', nullable: true })
  appointmentTime!: string | null;
  @Column({ name: 'next_appointment_date', type: 'date', nullable: true })
  nextAppointmentDate!: string | null;
  @Column({
    name: 'next_appointment_specialty',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  nextAppointmentSpecialty!: string | null;
  @Column({
    name: 'next_appointment_specialty_other',
    type: 'text',
    nullable: true,
  })
  nextAppointmentSpecialtyOther!: string | null;
  @Column({ name: 'has_referral_sheet', type: 'boolean', nullable: true })
  hasReferralSheet!: boolean | null;
  @Column({ name: 'referred_to', type: 'text', nullable: true })
  referredTo!: string | null;
  @Column({
    name: 'referral_not_provided_reason',
    type: 'text',
    nullable: true,
  })
  referralNotProvidedReason!: string | null;
  @Column({ type: 'text', nullable: true }) difficulties!: string | null;
  @Column({ name: 'is_first_consultation', type: 'boolean', default: false })
  isFirstConsultation!: boolean;
  @Column({
    type: 'varchar',
    length: 20,
    default: MedicalAppointmentStatus.SCHEDULED,
  })
  status!: MedicalAppointmentStatus;
  @Column({ name: 'reminder_id', type: 'uuid', nullable: true })
  reminderId!: string | null;
  @ManyToOne(() => Reminder, { nullable: true })
  @JoinColumn({ name: 'reminder_id' })
  reminder!: Reminder | null;
  @Column({ name: 'attended_via_sepa', type: 'boolean', nullable: true })
  attendedViaSepa!: boolean | null;
  @Column({ name: 'referred_via_sepa', type: 'boolean', nullable: true })
  referredViaSepa!: boolean | null;
  @Column({ name: 'is_current', type: 'boolean' }) isCurrent!: boolean;
  @Column({ name: 'is_historical', type: 'boolean', default: false })
  isHistorical!: boolean;
  @Column({ name: 'historical_loaded_by_id', type: 'uuid', nullable: true })
  historicalLoadedById!: string | null;
  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'historical_loaded_by_id' })
  historicalLoadedBy!: User | null;
  @Column({ name: 'change_reason', type: 'text', nullable: true })
  changeReason!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
