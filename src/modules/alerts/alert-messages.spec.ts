import { Alert } from '../../database/entities/alert.entity';
import {
  affectedPatientsMessage,
  foundationAlertMessage,
} from './alert-messages';

describe('mensajes de alertas y contexto del paciente', () => {
  const context =
    'El paciente requiere la tomografía con contraste por sospecha de lesión';
  const alert = {
    ticketNumber: 'ALT-2026-1001',
    title: 'Tomógrafo malogrado',
    description: 'Desabastecimiento de reactivo para examen de PSA',
    category: 'GENERAL',
    severity: 'HIGH',
    healthCenter: { name: 'Hospital Central' },
    createdBy: { fullName: 'Ana Agente' },
    // Aunque el reporte original tenga contexto, no forma parte de la alerta
    // que reciben los mensajes a los pacientes.
    reports: [{ patientContext: context }],
  } as unknown as Alert;

  it('el aviso a los pacientes del hospital nunca incluye el contexto', () => {
    const message = affectedPatientsMessage(alert, 'Luis Pérez');
    expect(message.text).not.toContain(context);
    expect(message.text).not.toContain('Contexto del paciente');
    expect(message.subject).not.toContain(context);
    expect(message.text).toContain(alert.description);
  });

  it('el correo a la fundación incluye el contexto cuando existe', () => {
    const { text } = foundationAlertMessage(alert, context);
    expect(text).toContain(`Contexto del paciente: ${context}`);
    expect(text.indexOf(alert.description)).toBeLessThan(
      text.indexOf('Contexto del paciente'),
    );
  });

  it('el correo a la fundación omite la línea sin contexto', () => {
    expect(foundationAlertMessage(alert).text).not.toContain(
      'Contexto del paciente',
    );
    expect(foundationAlertMessage(alert, null).text).not.toContain(
      'Contexto del paciente',
    );
  });
});
