import { ForbiddenException } from '@nestjs/common';
import type { CatalogItem } from '../../database/entities/catalog-item.entity';
import { UserRole } from '../../database/entities/user-role.enum';
import { CatalogsService } from './catalogs.service';

describe('alert category catalog permissions', () => {
  const items = {
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((value: Partial<CatalogItem>) => value),
    save: jest.fn((value: Partial<CatalogItem>) => Promise.resolve(value)),
  };
  const service = new CatalogsService(
    items as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  beforeEach(() => jest.clearAllMocks());

  it('allows agents to add alert categories', async () => {
    await expect(
      service.create(
        { kind: 'alert_category', code: 'ACCESS', label: 'Acceso' },
        UserRole.AGENT,
      ),
    ).resolves.toMatchObject({
      kind: 'alert_category',
      code: 'ACCESS',
      label: 'Acceso',
    });
    expect(items.save).toHaveBeenCalledTimes(1);
  });

  it('does not allow agents to edit or archive alert categories', async () => {
    items.findOne.mockResolvedValue({
      id: 'item',
      kind: 'alert_category',
      isSystem: false,
    });
    await expect(
      service.update('item', { label: 'Editado' }, UserRole.AGENT),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.archive('item', UserRole.AGENT),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(items.save).not.toHaveBeenCalled();
  });
});
