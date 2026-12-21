import { DataSource, EntityManager } from 'typeorm';
import {
  currentAmbientManager,
  installAmbientTransactions,
  runInAmbientTransaction,
} from './ambient-transaction';

function fakeDataSource() {
  const txManager = { name: 'tx' } as unknown as EntityManager;
  const root = {
    transaction: jest.fn(
      (
        first: unknown,
        second?: (manager: EntityManager) => Promise<unknown>,
      ) => {
        const work = (typeof first === 'function' ? first : second) as (
          manager: EntityManager,
        ) => Promise<unknown>;
        return work(txManager);
      },
    ),
  };
  const dataSource = {
    manager: root,
    transaction: (...args: unknown[]) =>
      (root.transaction as (...a: unknown[]) => unknown)(...args),
    query: jest.fn(),
    createQueryBuilder: jest.fn(),
  } as unknown as DataSource;
  return { dataSource, root, txManager };
}

describe('ambient transactions', () => {
  it('joins nested transactions into the ambient one', async () => {
    const { dataSource, root, txManager } = fakeDataSource();
    Object.setPrototypeOf(root, EntityManager.prototype);
    installAmbientTransactions(dataSource);

    const seen = await runInAmbientTransaction(dataSource, async () =>
      dataSource.transaction((manager) => Promise.resolve(manager)),
    );

    expect(seen).toBe(txManager);
    expect(currentAmbientManager()).toBeUndefined();
  });
});
