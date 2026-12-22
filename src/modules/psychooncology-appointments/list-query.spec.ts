import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ProspectQuery } from '../prospects/prospects.dto';
import { FindPsychooncologyAppointmentsQueryDto } from './dto/list-psychooncology-appointments.dto';

const invalidFields = <T extends object>(
  dto: new () => T,
  query: Record<string, string>,
) => validateSync(plainToInstance(dto, query)).map((error) => error.property);

describe('paginación de listados', () => {
  it('acepta limit y offset de sesiones de psicooncología dentro del rango', () => {
    expect(
      invalidFields(FindPsychooncologyAppointmentsQueryDto, {
        limit: '6',
        offset: '100',
        from: '2026-12-22T18:00:00.000Z',
      }),
    ).toEqual([]);
  });

  it('rechaza limit fuera de 1 a 100, offset negativo y from inválido en sesiones', () => {
    expect(
      invalidFields(FindPsychooncologyAppointmentsQueryDto, {
        limit: '101',
        offset: '-1',
        from: 'mañana',
      }).sort(),
    ).toEqual(['from', 'limit', 'offset']);
    expect(
      invalidFields(FindPsychooncologyAppointmentsQueryDto, { limit: '0' }),
    ).toEqual(['limit']);
  });

  it('valida limit de prospectos entre 1 y 100', () => {
    expect(invalidFields(ProspectQuery, { limit: '30', offset: '30' })).toEqual(
      [],
    );
    expect(invalidFields(ProspectQuery, { limit: '101' })).toEqual(['limit']);
    expect(invalidFields(ProspectQuery, { limit: '0' })).toEqual(['limit']);
  });
});
