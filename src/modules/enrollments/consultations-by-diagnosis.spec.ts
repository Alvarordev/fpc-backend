import { BadRequestException } from '@nestjs/common';
import {
  assertAppointmentDiagnosisRefs,
  validateConsultationsByDiagnosis,
  withConsultationsByDiagnosis,
} from './consultations-by-diagnosis';

describe('consultas por diagnóstico', () => {
  const center = '00000000-0000-4000-8000-000000000001';

  it('sin respuesta por diagnóstico deja la pregunta general como está', () => {
    const input = {
      diagnoses: [{ clientRef: 'a' }],
      currentlyAttendingConsultations: false,
      notAttendingConsultationsNote: 'No tiene citas',
    };
    expect(withConsultationsByDiagnosis(input)).toBe(input);
  });

  it('deriva la respuesta general: asiste si asiste por algún diagnóstico', () => {
    const result = withConsultationsByDiagnosis({
      diagnoses: [
        {
          clientRef: 'a',
          attendingConsultations: true,
          notAttendingConsultationsNote: 'sobra',
        },
        {
          clientRef: 'b',
          attendingConsultations: false,
          notAttendingConsultationsNote: ' Aún sin cita ',
        },
      ],
    });
    expect(result.currentlyAttendingConsultations).toBe(true);
    expect(result.notAttendingConsultationsNote).toBeUndefined();
    expect(result.diagnoses?.[0].notAttendingConsultationsNote).toBeUndefined();
    expect(result.diagnoses?.[1].notAttendingConsultationsNote).toBe(
      'Aún sin cita',
    );
  });

  it('si no asiste por ninguno, junta las notas', () => {
    const result = withConsultationsByDiagnosis({
      diagnoses: [
        { attendingConsultations: false, notAttendingConsultationsNote: 'Uno' },
        { attendingConsultations: false, notAttendingConsultationsNote: 'Dos' },
      ],
    });
    expect(result.currentlyAttendingConsultations).toBe(false);
    expect(result.notAttendingConsultationsNote).toBe('Uno\nDos');
  });

  it('acepta una consulta por diagnóstico al que asiste', () => {
    expect(() =>
      validateConsultationsByDiagnosis({
        diagnoses: [
          { clientRef: 'a', attendingConsultations: true },
          {
            clientRef: 'b',
            attendingConsultations: false,
            notAttendingConsultationsNote: 'Sin cita',
          },
        ],
        medicalAppointments: [{ diagnosisRef: 'a', healthCenterId: center }],
      }),
    ).not.toThrow();
  });

  it.each([
    [
      'falta la respuesta de un diagnóstico',
      { diagnoses: [{ clientRef: 'a' }] },
    ],
    [
      'asiste sin consulta',
      { diagnoses: [{ clientRef: 'a', attendingConsultations: true }] },
    ],
    [
      'consulta sin establecimiento',
      {
        diagnoses: [{ clientRef: 'a', attendingConsultations: true }],
        medicalAppointments: [{ diagnosisRef: 'a' }],
      },
    ],
    [
      'no asiste pero tiene consulta',
      {
        diagnoses: [
          {
            clientRef: 'a',
            attendingConsultations: false,
            notAttendingConsultationsNote: 'x',
          },
        ],
        medicalAppointments: [{ diagnosisRef: 'a', healthCenterId: center }],
      },
    ],
    [
      'no asiste y no tiene nota',
      { diagnoses: [{ clientRef: 'a', attendingConsultations: false }] },
    ],
  ])('rechaza: %s', (_case, input) => {
    expect(() => validateConsultationsByDiagnosis(input)).toThrow(
      BadRequestException,
    );
  });

  it('rechaza una consulta ligada a un diagnóstico que no existe', () => {
    expect(() =>
      assertAppointmentDiagnosisRefs({
        diagnoses: [{ clientRef: 'a' }],
        medicalAppointments: [{ diagnosisRef: 'b' }],
      }),
    ).toThrow(BadRequestException);
  });
});
