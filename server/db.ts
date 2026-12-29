import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Idea } from '../src/types';
import { SEED_IDEAS, validateSeedCatalog } from './seed';

const DB_PATH = resolve(process.env.DATABASE_PATH?.trim() || 'data/cashflow.db');
mkdirSync(dirname(DB_PATH), { recursive: true });
export const db = new Database(DB_PATH, { create: true });
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  password_hash TEXT NOT NULL, recovery_hash TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS preferences (
  user_id TEXT PRIMARY KEY, data TEXT NOT NULL, onboarded INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS ideas (
  id TEXT PRIMARY KEY, owner_id TEXT, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ideas_owner ON ideas(owner_id);
CREATE TABLE IF NOT EXISTS saved_ideas (
  user_id TEXT NOT NULL, idea_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, idea_id)
);
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, idea_id TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, idea_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, owner_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, owner_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS revenues (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, owner_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS milestones (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL, owner_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS financial_scenarios (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, idea_id TEXT, name TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS automation_records (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, idea_id TEXT NOT NULL, project_id TEXT, data TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS leverage_plans (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, idea_id TEXT NOT NULL, project_id TEXT, data TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, title TEXT NOT NULL, context_idea_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, owner_id TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, idea_id TEXT, project_id TEXT, type TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_usage (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, feature TEXT NOT NULL, model TEXT NOT NULL, prompt_tokens INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS research (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, idea_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(owner_id, idea_id)
);
CREATE TABLE IF NOT EXISTS validation_experiments (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, idea_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(owner_id, idea_id)
);
CREATE TABLE IF NOT EXISTS dismissed_recommendations (
  user_id TEXT NOT NULL, idea_id TEXT NOT NULL, rec_key TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, idea_id, rec_key)
);
`);

validateSeedCatalog();

export const now = () => new Date().toISOString();
export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;

const upsertSeed = db.prepare(`INSERT INTO ideas (id, owner_id, data, created_at, updated_at) VALUES (?, NULL, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`);
const seedTransaction = db.transaction((ideas: Idea[]) => {
  for (const idea of ideas) upsertSeed.run(idea.id, JSON.stringify(idea), idea.createdAt, idea.updatedAt);
});
seedTransaction(SEED_IDEAS);

export function rowToIdea(row: any): Idea | null {
  if (!row) return null;
  try { return JSON.parse(row.data) as Idea; } catch { return null; }
}

export function getIdea(id: string, userId: string): Idea | null {
  const row = db.query('SELECT * FROM ideas WHERE id = ?').get(id) as any;
  if (!row) return null;
  if (row.owner_id && row.owner_id !== userId) return null;
  return rowToIdea(row);
}

export function listAccessibleIdeas(userId: string): Idea[] {
  const rows = db.query('SELECT * FROM ideas WHERE owner_id IS NULL OR owner_id = ? ORDER BY created_at ASC').all(userId) as any[];
  return rows.map(rowToIdea).filter(Boolean) as Idea[];
}

export function saveIdea(idea: Idea): void {
  db.query(`INSERT INTO ideas (id, owner_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`)
    .run(idea.id, idea.ownerId, JSON.stringify(idea), idea.createdAt, idea.updatedAt);
}

export function deleteIdea(id: string, userId: string): boolean {
  const row = db.query('SELECT owner_id FROM ideas WHERE id = ?').get(id) as any;
  if (!row || row.owner_id !== userId) return false;
  db.query('DELETE FROM ideas WHERE id = ?').run(id);
  db.query('DELETE FROM saved_ideas WHERE idea_id = ?').run(id);
  return true;
}

export function isSaved(userId: string, ideaId: string): boolean {
  return Boolean(db.query('SELECT 1 AS x FROM saved_ideas WHERE user_id = ? AND idea_id = ?').get(userId, ideaId));
}

export function savePlan(ownerId: string, ideaId: string, title: string, sections: any[]): any {
  const existing = db.query('SELECT * FROM plans WHERE owner_id = ? AND idea_id = ? ORDER BY updated_at DESC LIMIT 1').get(ownerId, ideaId) as any;
  const t = now();
  if (existing) {
    const merged = mergeSections(JSON.parse(existing.data), sections);
    db.query('UPDATE plans SET title = ?, data = ?, updated_at = ? WHERE id = ?').run(title, JSON.stringify(merged), t, existing.id);
    return { id: existing.id, ownerId, ideaId, title, sections: merged, createdAt: existing.created_at, updatedAt: t };
  }
  const id = newId('plan');
  db.query('INSERT INTO plans (id, owner_id, idea_id, title, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, ownerId, ideaId, title, JSON.stringify(sections), t, t);
  return { id, ownerId, ideaId, title, sections, createdAt: t, updatedAt: t };
}

function mergeSections(existing: any[], incoming: any[]) {
  const map = new Map<number, any>();
  for (const s of existing) map.set(s.chapterNumber, s);
  for (const s of incoming) map.set(s.chapterNumber, s);
  return [...map.values()].sort((a, b) => a.chapterNumber - b.chapterNumber);
}

export function getPlanRow(id: string, ownerId: string): any {
  return db.query('SELECT * FROM plans WHERE id = ? AND owner_id = ?').get(id, ownerId);
}

export function listPlans(ownerId: string): any[] {
  const rows = db.query('SELECT p.*, i.data AS idea_data FROM plans p LEFT JOIN ideas i ON i.id = p.idea_id WHERE p.owner_id = ? ORDER BY p.updated_at DESC').all(ownerId) as any[];
  return rows.map((r) => {
    const idea = rowToIdea({ data: r.idea_data });
    return { id: r.id, ideaId: r.idea_id, title: r.title, sections: JSON.parse(r.data), ideaName: idea?.name ?? 'Unknown idea', createdAt: r.created_at, updatedAt: r.updated_at };
  });
}

export function deletePlan(id: string, ownerId: string): boolean {
  return db.query('DELETE FROM plans WHERE id = ? AND owner_id = ?').run(id, ownerId).changes > 0;
}

export function demoUserExists(): boolean {
  return Boolean(db.query("SELECT id FROM users WHERE email = 'demo@cashflow.ai'").get());
}
