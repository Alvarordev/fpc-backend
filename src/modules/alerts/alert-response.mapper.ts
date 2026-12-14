import { Alert } from '../../database/entities/alert.entity';
import { AlertEvent } from '../../database/entities/alert-event.entity';
import { alertResolverName } from './alert-messages';
import { AlertResponseDto } from './dto/alert-response.dto';
import { AlertEventResponseDto } from './dto/alert-event-response.dto';

export function toAlertResponse(alert: Alert): AlertResponseDto {
  return {
    id: alert.id,
    ticketNumber: alert.ticketNumber,
    healthCenterId: alert.healthCenterId,
    healthCenterName: alert.healthCenter.name,
    followUpId: alert.followUpId,
    createdById: alert.createdById,
    createdByName: alert.createdBy.fullName,
    patientId: alert.followUp.subjectPatientId,
    patientFullName: alert.followUp.subjectPatient.fullName,
    patientDni: alert.followUp.subjectPatient.dni,
    patientPhone: alert.followUp.subjectPatient.primaryPhone,
    title: alert.title,
    description: alert.description,
    status: alert.status,
    severity: alert.severity,
    category: alert.category,
    categoryLabel: alert.categoryItem?.label ?? null,
    derivedTo: alert.derivedTo,
    derivedToLabel: alert.derivedToItem?.label ?? alert.derivedTo,
    derivationNotes: alert.derivationNotes,
    derivedAt: alert.derivedAt,
    resolutionNotes: alert.resolutionNotes,
    reportsCount: alert.reportsCount ?? 0,
    aiSummary: alert.aiSummary,
    resolvedAt: alert.resolvedAt,
    resolvedByUserId: alert.resolvedByUserId,
    resolvedByName: alertResolverName(alert),
    isHistorical: alert.isHistorical,
    createdAt: alert.createdAt,
    updatedAt: alert.updatedAt,
  };
}

export function toAlertEventResponse(event: AlertEvent): AlertEventResponseDto {
  return {
    id: event.id,
    alertId: event.alertId,
    agentId: event.agentId,
    agentName: event.agent?.fullName ?? null,
    actorUserId: event.actorUserId,
    actorName: event.agent?.fullName ?? event.actorUser?.email ?? null,
    eventType: event.eventType,
    title: event.title,
    description: event.description,
    createdAt: event.createdAt,
  };
}
