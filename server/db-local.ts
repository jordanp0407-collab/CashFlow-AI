import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { initializeDb, type DbAdapter, type DbStatement } from './db';

export async function initLocalDb(): Promise<Database> {
  const dbPath = resolve(process.env.DATABASE_PATH?.trim() || 'data/cashflow.db');
  mkdirSync(dirname(dbPath), { recursive: true });
  const sqlite = new Database(dbPath, { create: true });
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  const adapter: DbAdapter = {
    async exec(sql: string) {
      sqlite.exec(sql);
    },
    async all(sql: string, params: unknown[]) {
      return sqlite.query(sql).all(...(params as any[])) as any[];
    },
    async get(sql: string, params: unknown[]) {
      return (sqlite.query(sql).get(...(params as any[])) as any) ?? null;
    },
    async run(sql: string, params: unknown[]) {
      const result = sqlite.query(sql).run(...(params as any[]));
      return { changes: Number(result.changes ?? 0) };
    },
    async batch(statements: DbStatement[]) {
      const tx = sqlite.transaction((items: DbStatement[]) => {
        for (const item of items) sqlite.query(item.sql).run(...((item.params ?? []) as any[]));
      });
      tx(statements);
    },
  };
  await initializeDb(adapter);
  return sqlite;
}
