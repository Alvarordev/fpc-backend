import { followUpFilterSql } from './patient-search-filters';

describe('followUpFilterSql', () => {
  it('none matches patients without follow-ups', () => {
    expect(followUpFilterSql('none')).toBe(
      'NOT EXISTS (SELECT 1 FROM follow_ups nf WHERE nf.subject_patient_id = patient.id)',
    );
  });

  it('overdue and scheduled compare the status of the latest follow-up', () => {
    expect(followUpFilterSql('overdue')).toContain("lf2.status = 'OVERDUE'");
    expect(followUpFilterSql('scheduled')).toContain(
      "lf2.status = 'SCHEDULED'",
    );
    for (const filter of ['overdue', 'scheduled'] as const)
      expect(followUpFilterSql(filter)).toContain(
        'WHERE lf.subject_patient_id = patient.id ORDER BY',
      );
  });

  it('stale excludes scheduled and requires 30 days in Lima time', () => {
    const sql = followUpFilterSql('stale');
    expect(sql).toContain("lf2.status <> 'SCHEDULED'");
    expect(sql).toContain("AT TIME ZONE 'America/Lima')::date - 30");
    expect(sql).toContain('COALESCE(lf2.scheduled_at');
  });
});
