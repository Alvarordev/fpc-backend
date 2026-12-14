export enum PatientDiagnosticStatus {
  SEARCHING = 'SEARCHING',
  CONFIRMED = 'CONFIRMED',
  RULED_OUT = 'RULED_OUT',
  /** Descarte parcial: no hay cáncer confirmado, pero queda una sospecha. */
  SUSPECTED = 'SUSPECTED',
}
