import { AsyncLocalStorage } from 'node:async_hooks';
import { DataSource, EntityManager, QueryRunner } from 'typeorm';

type AmbientScope = { manager: EntityManager; active: boolean };

const ambient = new AsyncLocalStorage<AmbientScope>();
const installed = new WeakSet<DataSource>();

type AnyFunction = (...args: unknown[]) => unknown;

function isQueryRunner(value: unknown): value is QueryRunner {
  return (
    typeof value === 'object' &&
    value !== null &&
    'release' in value &&
    'startTransaction' in value
  );
}

function managerMethodNames(): string[] {
  return Object.getOwnPropertyNames(EntityManager.prototype).filter(
    (name) =>
      name !== 'constructor' &&
      typeof Object.getOwnPropertyDescriptor(EntityManager.prototype, name)
        ?.value === 'function',
  );
}

export function currentAmbientManager(): EntityManager | undefined {
  const scope = ambient.getStore();
  return scope?.active ? scope.manager : undefined;
}

export function installAmbientTransactions(dataSource: DataSource): void {
  if (installed.has(dataSource)) return;
  installed.add(dataSource);

  const root = dataSource.manager as unknown as Record<string, AnyFunction>;
  for (const name of managerMethodNames()) {
    const original = root[name];
    root[name] = function (this: unknown, ...args: unknown[]) {
      const manager = currentAmbientManager();
      if (!manager || args.some(isQueryRunner))
        return original.apply(this, args);
      if (name === 'transaction') {
        const work = args.find(
          (arg): arg is (m: EntityManager) => unknown =>
            typeof arg === 'function',
        );
        if (!work) return original.apply(this, args);
        return Promise.resolve().then(() => work(manager));
      }
      return (manager as unknown as Record<string, AnyFunction>)[name](...args);
    };
  }

  const source = dataSource as unknown as Record<string, AnyFunction>;
  for (const name of ['query', 'createQueryBuilder']) {
    const original = source[name];
    source[name] = function (this: unknown, ...args: unknown[]) {
      const manager = currentAmbientManager();
      if (!manager || args.some(isQueryRunner))
        return original.apply(this, args);
      return (manager as unknown as Record<string, AnyFunction>)[name](...args);
    };
  }
}

export function runInAmbientTransaction<T>(
  dataSource: DataSource,
  work: (manager: EntityManager) => Promise<T>,
): Promise<T> {
  const existing = currentAmbientManager();
  if (existing) return work(existing);
  return dataSource.transaction(async (manager) => {
    const scope: AmbientScope = { manager, active: true };
    try {
      return await ambient.run(scope, () => work(manager));
    } finally {
      scope.active = false;
    }
  });
}

export async function optionalStep<T>(
  manager: EntityManager,
  name: string,
  work: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  const runner = manager.queryRunner;
  if (!runner) throw new Error('optionalStep needs a transactional manager');
  const savepoint = `optional_${name.replace(/[^a-z0-9_]/gi, '_')}`;
  await runner.query(`SAVEPOINT ${savepoint}`);
  try {
    const value = await work();
    await runner.query(`RELEASE SAVEPOINT ${savepoint}`);
    return { ok: true, value };
  } catch (error) {
    await runner.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
    return { ok: false, error };
  }
}
