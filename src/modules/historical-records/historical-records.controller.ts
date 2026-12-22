import { interlocutorIdOf } from '../follow-ups/follow-ups.service';
import {
  AuditContext,
  AuditContextKind,
} from '../../shared/audit/audit-context';
import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Enrollment } from '../../database/entities/enrollment.entity';
import { FollowUp } from '../../database/entities/follow-up.entity';
import { PsychooncologyAppointment } from '../../database/entities/psychooncology-appointment.entity';
import { Reminder } from '../../database/entities/reminder.entity';
import { toReminderResponse } from '../reminders/reminder-response.mapper';
import { User } from '../../database/entities/user.entity';
import { UserRole } from '../../database/entities/user-role.enum';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { Roles } from '../../shared/decorators/roles.decorator';
import { ApiErrorResponseDto } from '../../shared/filters/api-error-response.dto';
import { EnrollmentResponseDto } from '../enrollments/dto/enrollment-response.dto';
import { FollowUpResponseDto } from '../follow-ups/dto/follow-up-response.dto';
import { ReminderResponseDto } from '../reminders/dto/reminder-response.dto';
import { PatientMedicalAppointmentResponseDto } from '../patients/clinical/medical-appointments/dto/patient-medical-appointment-response.dto';
import { PsychooncologyAppointmentResponseDto } from '../psychooncology-appointments/dto/psychooncology-appointment-response.dto';
import { AlertResponseDto } from '../alerts/dto/alert-response.dto';
import { toAlertResponse } from '../alerts/alert-response.mapper';
import {
  CreateHistoricalAlertDto,
  CreateHistoricalAlertEventDto,
  UpdateHistoricalAlertDto,
} from './dto/historical-alert.dto';
import { CreateHistoricalEnrollmentDto } from './dto/create-historical-enrollment.dto';
import {
  CreateHistoricalFollowUpDto,
  UpdateHistoricalFollowUpDto,
} from './dto/create-historical-follow-up.dto';
import { CreateHistoricalMedicalAppointmentDto } from './dto/create-historical-medical-appointment.dto';
import { CreateHistoricalPsychooncologyAppointmentDto } from './dto/create-historical-psychooncology-appointment.dto';
import {
  CreateHistoricalReminderDto,
  UpdateHistoricalReminderDto,
} from './dto/create-historical-reminder.dto';
import { UpdateHistoricalPsychooncologyAppointmentDto } from './dto/update-historical-psychooncology-appointment.dto';
import { HistoricalRecordsService } from './historical-records.service';

@Controller('historical-records')
@ApiTags('historical-records')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@AuditContext(AuditContextKind.HISTORICAL_LOAD)
@ApiUnauthorizedResponse({ description: 'JWT missing, invalid, or expired' })
export class HistoricalRecordsController {
  constructor(private readonly service: HistoricalRecordsService) {}

  @Post('enrollments')
  @ApiOperation({ summary: 'Create a historical enrollment' })
  @ApiCreatedResponse({ type: EnrollmentResponseDto })
  @ApiBadRequestResponse({
    description: 'Historical enrollment is invalid',
    type: ApiErrorResponseDto,
  })
  @ApiConflictResponse({
    description:
      'Patient is already enrolled, the DNI already exists, or enrollment data conflicts',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'A referenced record was not found' })
  createEnrollment(
    @Body() input: CreateHistoricalEnrollmentDto,
    @CurrentUser() user: User,
  ) {
    return this.service
      .createEnrollment(input, user)
      .then(this.toEnrollmentResponse);
  }

  @Post('follow-ups')
  @ApiOperation({ summary: 'Create a historical follow-up with clinical data' })
  @ApiCreatedResponse({ type: FollowUpResponseDto })
  @ApiBadRequestResponse({ description: 'Historical follow-up is invalid' })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'A referenced record was not found' })
  createFollowUp(
    @Body() input: CreateHistoricalFollowUpDto,
    @CurrentUser() user: User,
  ) {
    return this.service
      .createFollowUp(input, user)
      .then(this.toFollowUpResponse);
  }

  @Patch('follow-ups/:id')
  @ApiOperation({
    summary: 'Update a historical follow-up and its clinical data',
  })
  @ApiOkResponse({ type: FollowUpResponseDto })
  @ApiBadRequestResponse({
    description: 'Historical follow-up update is invalid',
  })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'No se encontró el seguimiento.' })
  updateFollowUp(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateHistoricalFollowUpDto,
    @CurrentUser() user: User,
  ) {
    return this.service
      .updateFollowUp(id, input, user)
      .then(this.toFollowUpResponse);
  }

  @Delete('follow-ups/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Delete a historical follow-up and its clinical data',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    description: 'The follow-up is not historical or belongs to an enrollment',
  })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'No se encontró el seguimiento.' })
  deleteFollowUp(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.deleteFollowUp(id);
  }

  @Post('reminders')
  @ApiOperation({ summary: 'Create a historical reminder' })
  @ApiCreatedResponse({ type: ReminderResponseDto })
  @ApiBadRequestResponse({ description: 'Historical reminder is invalid' })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'A referenced record was not found' })
  createReminder(
    @Body() input: CreateHistoricalReminderDto,
    @CurrentUser() user: User,
  ) {
    return this.service
      .createReminder(input, user)
      .then(this.toReminderResponse);
  }

  @Patch('reminders/:id')
  @ApiOperation({
    summary: 'Update a historical reminder (including closed ones)',
  })
  @ApiOkResponse({ type: ReminderResponseDto })
  @ApiBadRequestResponse({
    description: 'Historical reminder update is invalid',
  })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'No se encontró el recordatorio.' })
  updateReminder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateHistoricalReminderDto,
    @CurrentUser() user: User,
  ) {
    return this.service
      .updateReminder(id, input, user)
      .then(this.toReminderResponse);
  }

  @Post('medical-appointments')
  @ApiOperation({ summary: 'Create a historical medical appointment' })
  @ApiCreatedResponse({ type: PatientMedicalAppointmentResponseDto })
  @ApiBadRequestResponse({ description: 'Historical appointment is invalid' })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'A referenced record was not found' })
  createMedicalAppointment(
    @Body() input: CreateHistoricalMedicalAppointmentDto,
    @CurrentUser() user: User,
  ) {
    return this.service
      .createMedicalAppointment(input, user)
      .then((item) => PatientMedicalAppointmentResponseDto.from(item));
  }

  @Post('psychooncology-appointments')
  @ApiOperation({ summary: 'Create a historical psycho-oncology appointment' })
  @ApiCreatedResponse({ type: PsychooncologyAppointmentResponseDto })
  @ApiBadRequestResponse({ description: 'Historical appointment is invalid' })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'A referenced record was not found' })
  createPsychooncologyAppointment(
    @Body() input: CreateHistoricalPsychooncologyAppointmentDto,
    @CurrentUser() user: User,
  ) {
    return this.service
      .createPsychooncologyAppointment(input, user)
      .then(this.toPsychooncologyResponse);
  }

  @Patch('psychooncology-appointments/:id')
  @ApiOperation({
    summary: 'Update a historical psycho-oncology appointment',
  })
  @ApiOkResponse({ type: PsychooncologyAppointmentResponseDto })
  @ApiBadRequestResponse({
    description: 'Historical appointment update is invalid',
  })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'Appointment not found' })
  updatePsychooncologyAppointment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateHistoricalPsychooncologyAppointmentDto,
    @CurrentUser() user: User,
  ) {
    return this.service
      .updatePsychooncologyAppointment(id, input, user)
      .then(this.toPsychooncologyResponse);
  }

  @Post('alerts')
  @ApiOperation({
    summary: 'Create a historical alert',
    description:
      'Registra una alerta con la fecha del hecho original. No envía correos ni webhooks.',
  })
  @ApiCreatedResponse({ type: AlertResponseDto })
  @ApiBadRequestResponse({
    description:
      "The date is in the future, the follow-up is not the patient's, or the category is not in the catalog",
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'A referenced record was not found' })
  createAlert(
    @Body() input: CreateHistoricalAlertDto,
    @CurrentUser() user: User,
  ) {
    return this.service.createAlert(input, user).then(toAlertResponse);
  }

  @Patch('alerts/:id')
  @ApiOperation({ summary: 'Update the data of a historical alert' })
  @ApiOkResponse({ type: AlertResponseDto })
  @ApiBadRequestResponse({
    description: 'The alert is not historical or the update is invalid',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'No se encontró la alerta.' })
  updateAlert(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateHistoricalAlertDto,
    @CurrentUser() user: User,
  ) {
    return this.service.updateAlert(id, input, user).then(toAlertResponse);
  }

  @Post('alerts/:id/events')
  @ApiOperation({
    summary: 'Register a dated update on a historical alert',
    description:
      'Comenta, pasa a revisión, deriva o resuelve la alerta con la fecha en que ocurrió. Cada avance debe ser de la misma fecha o posterior al último.',
  })
  @ApiCreatedResponse({ type: AlertResponseDto })
  @ApiBadRequestResponse({
    description:
      'The alert is not historical, the date is invalid, or a required field is missing',
    type: ApiErrorResponseDto,
  })
  @ApiConflictResponse({
    description: 'La alerta ya está resuelta o ya está en revisión.',
    type: ApiErrorResponseDto,
  })
  @ApiForbiddenResponse({ description: 'Only administrators may load history' })
  @ApiNotFoundResponse({ description: 'No se encontró la alerta.' })
  addAlertEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CreateHistoricalAlertEventDto,
    @CurrentUser() user: User,
  ) {
    return this.service.addAlertEvent(id, input, user).then(toAlertResponse);
  }

  private toEnrollmentResponse(
    this: void,
    item: Enrollment,
  ): EnrollmentResponseDto {
    return {
      id: item.id,
      patientId: item.patientId,
      followUpId: item.followUpId,
      enrolledOn: item.enrolledOn,
      affiliationType: item.affiliationType,
      companionId: item.companionId,
      currentlyAttendingConsultations: item.currentlyAttendingConsultations,
      currentlyReceivingTreatment: item.currentlyReceivingTreatment,
      notAttendingConsultationsNote: item.notAttendingConsultationsNote,
      notReceivingTreatmentReason: item.notReceivingTreatmentReason,
      firstTreatmentStatus: item.firstTreatmentStatus,
      firstTreatmentDate: item.firstTreatmentDate,
      entrySource: item.entrySource,
      entrySubSource: item.entrySubSource,
      consentToContact: item.consentToContact,
      consentToShareData: item.consentToShareData,
      requiresTransportation: item.requiresTransportation,
      hasMobilityIssues: item.hasMobilityIssues,
      isOncologicalPatient: item.isOncologicalPatient,
      surveyAccepted: item.surveyAccepted,
      caseComments: item.caseComments,
      callStartedAt: item.callStartedAt,
      callEndedAt: item.callEndedAt,
      followUpQualityRating: item.followUpQualityRating,
      isHistorical: item.isHistorical,
      createdAt: item.createdAt,
    };
  }

  private toFollowUpResponse(this: void, item: FollowUp): FollowUpResponseDto {
    return {
      id: item.id,
      subjectPatientId: item.subjectPatientId,
      subjectPatientName: item.subjectPatient?.fullName ?? null,
      interlocutorId: interlocutorIdOf(item),
      agentId: item.agentId,
      type: item.type,
      status: item.status,
      purpose: item.purpose,
      scheduledAt: item.scheduledAt,
      scheduledOn: item.scheduledOn,
      completedAt: item.completedAt,
      completedOn: item.completedOn,
      notes: item.notes,
      nextFollowUpId: item.nextFollowUpId,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      isHistorical: item.isHistorical,
    };
  }

  private toReminderResponse(this: void, item: Reminder): ReminderResponseDto {
    return toReminderResponse(item);
  }

  private toPsychooncologyResponse(
    this: void,
    item: PsychooncologyAppointment,
  ): PsychooncologyAppointmentResponseDto {
    return {
      id: item.id,
      patientId: item.patientId,
      patientFullName: item.patient?.fullName ?? null,
      beneficiaryType: item.beneficiaryType,
      companionId: item.companionId,
      companionFullName: item.companion?.fullName ?? null,
      volunteerId: item.volunteerId,
      volunteerFullName: item.volunteer
        ? `${item.volunteer.firstName} ${item.volunteer.lastName}`
        : 'Voluntario no identificado',
      followUpId: item.followUpId,
      availabilityId: item.availabilityId,
      patientEmail: item.patientEmail,
      zoomLink: item.zoomLink,
      sessionNumber: item.sessionNumber,
      isAdditionalSession: item.isAdditionalSession,
      modality: item.modality,
      status: item.status,
      scheduledAt: item.scheduledAt,
      scheduledOn: item.scheduledOn,
      completedAt: item.completedAt,
      completedOn: item.completedOn,
      topicAddressed: item.topicAddressed,
      sessionDetails: item.sessionDetails,
      additionalObservations: item.additionalObservations,
      recommendations: item.recommendations,
      referral: item.referral,
      schedulingNotes: item.schedulingNotes,
      noAnswerNote: item.noAnswerNote,
      satisfactionRating: item.satisfactionRating,
      satisfactionComment: item.satisfactionComment,
      cycleId: item.cycleId,
      rescheduledToId: item.rescheduledToId,
      needsReassignment: item.needsReassignment,
      reminderMode: item.reminderMode,
      remindAt: item.remindAt,
      reminderSentAt: item.reminderSentAt,
      noShowManagedAt: item.noShowManagedAt,
      noShowManagedById: item.noShowManagedById,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      isHistorical: item.isHistorical,
    };
  }
}
