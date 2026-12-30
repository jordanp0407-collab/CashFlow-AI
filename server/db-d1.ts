import { initializeDb, normalizeParams, type DbAdapter, type DbStatement } from './db';

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  all(): Promise<{ results?: any[] }>;
  first(): Promise<any>;
  run(): Promise<{ meta?: { changes?: number } }>;
}

interface D1DatabaseLike {
  prepare(sql: string): D1PreparedStatementLike;
  exec(sql: string): Promise<unknown>;
  batch(statements: D1PreparedStatementLike[]): Promise<unknown>;
}

export async function initD1Db(d1: D1DatabaseLike | undefined): Promise<void> {
  if (!d1) throw new Error('Database binding DB is missing. Add D1 storage to this site and deploy again.');
  const adapter: DbAdapter = {
    async exec(sql: string) {
      const statements = sql.split(';').map((part) => part.trim()).filter(Boolean);
      if (statements.length === 0) return;
      await d1.batch(statements.map((statement) => d1.prepare(statement)));
    },
    async all(sql: string, params: unknown[]) {
      const result = await d1.prepare(sql).bind(...normalizeParams(params)).all();
      return (result.results ?? []) as any[];
    },
    async get(sql: string, params: unknown[]) {
      const row = await d1.prepare(sql).bind(...normalizeParams(params)).first();
      return row ?? null;
    },
    async run(sql: string, params: unknown[]) {
      const result = await d1.prepare(sql).bind(...normalizeParams(params)).run();
      return { changes: Number(result.meta?.changes ?? 0) };
    },
    async batch(statements: DbStatement[]) {
      await d1.batch(statements.map((item) => d1.prepare(item.sql).bind(...normalizeParams(item.params ?? []))));
    },
  };
  await initializeDb(adapter);
}
