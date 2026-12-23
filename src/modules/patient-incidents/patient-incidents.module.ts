import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PatientIncidentEvent } from '../../database/entities/patient-incident-event.entity';
import { PatientIncident } from '../../database/entities/patient-incident.entity';
import { PatientIncidentsController } from './patient-incidents.controller';
import { PatientIncidentsService } from './patient-incidents.service';

@Module({
  imports: [TypeOrmModule.forFeature([PatientIncident, PatientIncidentEvent])],
  controllers: [PatientIncidentsController],
  providers: [PatientIncidentsService],
  exports: [PatientIncidentsService],
})
export class PatientIncidentsModule {}
