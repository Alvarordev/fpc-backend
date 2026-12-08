import { BadRequestException } from '@nestjs/common';

type DiagnosisConsultation = {
  clientRef?: string;
  attendingConsultations?: boolean;
  notAttendingConsultationsNote?: string;
};
type DiagnosisAppointment = { diagnosisRef?: string; healthCenterId?: string };
type ConsultationsInput = {
  diagnoses?: DiagnosisConsultation[];
  medicalAppointments?: DiagnosisAppointment[];
  currentlyAttendingConsultations?: boolean;
  notAttendingConsultationsNote?: string;
};

/**
 * Las consultas se registran por diagnóstico cuando algún diagnóstico dice si
 * el paciente asiste por él. Sin eso (carga histórica legacy) rige la pregunta
 * general del enrolamiento.
 */
export function hasConsultationsByDiagnosis(input: ConsultationsInput) {
  return (input.diagnoses ?? []).some(
    (diagnosis) => diagnosis.attendingConsultations !== undefined,
  );
}

/**
 * Con consultas por diagnóstico, la respuesta general del enrolamiento se
 * deriva: asiste si asiste por algún diagnóstico; si no asiste por ninguno, la
 * nota junta las de cada diagnóstico. Cada diagnóstico guarda su propia nota
 * solo si no asiste.
 */
export function withConsultationsByDiagnosis<T extends ConsultationsInput>(
  input: T,
): T &
  Pick<
    ConsultationsInput,
    'currentlyAttendingConsultations' | 'notAttendingConsultationsNote'
  > {
  if (!hasConsultationsByDiagnosis(input)) return input;
  const diagnoses = (input.diagnoses ?? []).map((diagnosis) => ({
    ...diagnosis,
    notAttendingConsultationsNote:
      diagnosis.attendingConsultations === false
        ? diagnosis.notAttendingConsultationsNote?.trim() || undefined
        : undefined,
  }));
  const attending = diagnoses.some(
    (diagnosis) => diagnosis.attendingConsultations === true,
  );
  const notes = diagnoses
    .map((diagnosis) => diagnosis.notAttendingConsultationsNote)
    .filter((note): note is string => Boolean(note));
  return {
    ...input,
    diagnoses,
    currentlyAttendingConsultations: attending,
    notAttendingConsultationsNote: attending
      ? undefined
      : notes.join('\n') || undefined,
  };
}

/**
 * Cada diagnóstico al que el paciente asiste lleva exactamente una consulta
 * (con establecimiento); al que no asiste, ninguna y una nota.
 */
export function validateConsultationsByDiagnosis(input: ConsultationsInput) {
  const appointments = input.medicalAppointments ?? [];
  for (const diagnosis of input.diagnoses ?? []) {
    if (typeof diagnosis.attendingConsultations !== 'boolean')
      throw new BadRequestException(
        'Indica si el paciente asiste a sus consultas por cada diagnóstico.',
      );
    const own = appointments.filter(
      (appointment) => appointment.diagnosisRef === diagnosis.clientRef,
    );
    if (diagnosis.attendingConsultations) {
      if (own.length !== 1)
        throw new BadRequestException(
          'Registra una consulta por cada diagnóstico al que el paciente asiste.',
        );
      if (!own[0].healthCenterId)
        throw new BadRequestException(
          'Selecciona el establecimiento de cada consulta.',
        );
    } else {
      if (own.length)
        throw new BadRequestException(
          'Si el paciente no asiste a consultas por un diagnóstico, no registres su consulta.',
        );
      if (!diagnosis.notAttendingConsultationsNote?.trim())
        throw new BadRequestException(
          'Agrega una nota por cada diagnóstico al que el paciente no asiste.',
        );
    }
  }
}

/** Una consulta solo puede apuntar a un diagnóstico del mismo enrolamiento. */
export function assertAppointmentDiagnosisRefs(input: ConsultationsInput) {
  const refs = new Set(
    (input.diagnoses ?? []).map((diagnosis) => diagnosis.clientRef),
  );
  for (const appointment of input.medicalAppointments ?? [])
    if (appointment.diagnosisRef && !refs.has(appointment.diagnosisRef))
      throw new BadRequestException(
        'Una consulta está vinculada a un diagnóstico que no existe.',
      );
}
