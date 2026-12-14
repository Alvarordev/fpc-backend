import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Agent } from '../../../database/entities/agent.entity';
import { Enrollment } from '../../../database/entities/enrollment.entity';
import { FollowUp } from '../../../database/entities/follow-up.entity';
import { PsychooncologyAppointment } from '../../../database/entities/psychooncology-appointment.entity';
import { Volunteer } from '../../../database/entities/volunteer.entity';
import { Patient } from '../../../database/entities/patient.entity';
import { PatientAccessService } from './patient-access.service';
import { PatientWriteInterceptor } from './patient-write.interceptor';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Patient,
      Volunteer,
      PsychooncologyAppointment,
      Agent,
      Enrollment,
      FollowUp,
    ]),
  ],
  providers: [
    PatientAccessService,
    { provide: APP_INTERCEPTOR, useClass: PatientWriteInterceptor },
  ],
  exports: [PatientAccessService],
})
export class PatientAccessModule {}
