import { SetMetadata } from '@nestjs/common';
import { EntityTarget, ObjectLiteral } from 'typeorm';

/** Where an endpoint finds the patient it changes. */
export type PatientWriteSource =
  /** A route param holding the patient id. */
  | { param: string }
  /** A body field holding the patient id; ignored when absent. */
  | { body: string }
  /** A body array whose items hold the patient id in `field`. */
  | { bodyEach: string; field: string }
  /** A record found by the id in a route param; `column` holds the patient id. */
  | { entity: EntityTarget<ObjectLiteral>; param: string; column: string };

export const PATIENT_WRITE_KEY = 'patientWrite';

/**
 * Marks an endpoint that changes a patient. Agents may only call it for
 * patients they are responsible for (see PatientAccessService.canWrite).
 */
export const PatientWrite = (...sources: PatientWriteSource[]) =>
  SetMetadata(PATIENT_WRITE_KEY, sources);
