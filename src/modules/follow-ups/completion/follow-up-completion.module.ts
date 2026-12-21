import { Module } from '@nestjs/common';
import { AlertsModule } from '../../alerts/alerts.module';
import { EnrollmentsModule } from '../../enrollments/enrollments.module';
import { PatientAccessModule } from '../../patients/access/patient-access.module';
import { PatientsModule } from '../../patients/patients.module';
import { PsychooncologyAppointmentsModule } from '../../psychooncology-appointments/psychooncology-appointments.module';
import { FollowUpsModule } from '../follow-ups.module';
import { FollowUpCompletionController } from './follow-up-completion.controller';
import { FollowUpCompletionService } from './follow-up-completion.service';

@Module({
  imports: [
    FollowUpsModule,
    PatientsModule,
    PatientAccessModule,
    AlertsModule,
    PsychooncologyAppointmentsModule,
    EnrollmentsModule,
  ],
  controllers: [FollowUpCompletionController],
  providers: [FollowUpCompletionService],
})
export class FollowUpCompletionModule {}
