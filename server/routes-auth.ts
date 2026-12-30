import { db, newId, now, saveIdea } from './db';
import { DEFAULT_WEIGHTS } from '../src/lib/scoring';
import { buildChecklist } from './checklist';
import { getIdea } from './db';
import { SESSION_COOKIE, hashToken, jsonResponse, parseCookies, route, HttpError, type Ctx } from './router';
import { hashPassword, verifyPassword, randomHex, newRecoveryCode as makeRecoveryCode } from './crypto';

export const DEFAULT_PREFERENCES = {
  budgetMax: 1000,
  budgetMin: 0,
  overheadMax: 250,
  revenueTarget: 10000,
  profitTarget: 5000,
  hoursMax: 10,
  businessTypes: ['Online', 'Service-based', 'Digital products', 'SaaS', 'Subscription business', 'AI-Powered'],
  automationPreference: 'High',
  delegationPreference: 'High',
  riskTolerance: 'Moderate',
  skills: 'Beginner',
  launchTimeline: '2 weeks',
  recurringPriority: 'High',
  inventoryPreference: 'No inventory',
  locationPreference: 'Remote only',
  ownerInvolvement: 'Under 10 hours per week after establishment',
  scalabilityPriority: 'High',
  notes: '',
  weights: { ...DEFAULT_WEIGHTS },
  savedFilters: null,
};

const hash = (value: string) => hashPassword(value);
const verify = (value: string, h: string) => verifyPassword(value, h);
const newRecoveryCode = () => makeRecoveryCode();
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const DEMO_EMAIL = 'demo@cashflow.ai';
const isSecureReq = (req: Request) => req.url.startsWith('https:') || (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim() === 'https';

const PREF_NUM_KEYS = ['budgetMax', 'budgetMin', 'overheadMax', 'revenueTarget', 'profitTarget', 'hoursMax'] as const;
const PREF_ENUMS: Record<string, string[]> = {
  automationPreference: ['Low', 'Moderate', 'High', 'Very high'],
  delegationPreference: ['Low', 'Moderate', 'High', 'Very high'],
  riskTolerance: ['Low', 'Moderate', 'High'],
  skills: ['No experience required', 'Beginner', 'Intermediate', 'Advanced'],
  launchTimeline: ['1 week', '2 weeks', '30 days', '60 days', '90 days', 'Flexible'],
  recurringPriority: ['Low', 'Moderate', 'High'],
  inventoryPreference: ['No inventory', 'Low inventory', 'Any'],
  locationPreference: ['Remote only', 'Local only', 'Either'],
  scalabilityPriority: ['Low', 'Moderate', 'High'],
  ownerInvolvement: ['Under 10 hours per week after establishment', '10–20 hours per week', '20–35 hours per week', 'Flexible'],
};
const PREF_BUSINESS_TYPES = ['AI-Powered', 'Online', 'Local', 'Brick and mortar', 'Mobile service', 'Digital products', 'SaaS', 'Subscription business', 'Agency', 'E-commerce', 'Service-based', 'Marketplace', 'Lead generation', 'Affiliate marketing', 'Educational products', 'Membership business', 'Licensing', 'Hybrid business'];
const FILTER_STR_KEYS = ['query', 'budgetKey', 'overheadKey', 'revenueTarget', 'profitTarget', 'businessType', 'automationLevel', 'ownerHoursKey', 'risk', 'skill', 'launchKey', 'sort'];
const FILTER_NUM_KEYS = ['budgetMin', 'overheadCustom', 'revenueCustom', 'profitCustom', 'ownerHoursCustom'];

function sanitizePreferencesPatch(incoming: any): any {
  const out: any = {};
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return out;
  for (const key of PREF_NUM_KEYS) if (incoming[key] !== undefined) {
    const n = Number(incoming[key]);
    if (Number.isFinite(n) && n >= 0) out[key] = Math.min(key === 'hoursMax' ? 168 : 1_000_000_000, n);
  }
  if (Array.isArray(incoming.businessTypes)) out.businessTypes = incoming.businessTypes.filter((t: any) => typeof t === 'string' && PREF_BUSINESS_TYPES.includes(t)).slice(0, 30);
  for (const [key, allowed] of Object.entries(PREF_ENUMS)) if (typeof incoming[key] === 'string' && allowed.includes(incoming[key])) out[key] = incoming[key];
  if (typeof incoming.notes === 'string') out.notes = incoming.notes.slice(0, 5000);
  if (incoming.weights && typeof incoming.weights === 'object' && !Array.isArray(incoming.weights)) {
    const weights: any = {};
    for (const key of Object.keys(DEFAULT_WEIGHTS)) if (incoming.weights[key] !== undefined) {
      const n = Number(incoming.weights[key]);
      if (Number.isFinite(n) && n >= 0) weights[key] = Math.min(100, n);
    }
    if (Object.keys(weights).length > 0) out.weights = weights;
  }
  if (incoming.savedFilters === null) out.savedFilters = null;
  else if (incoming.savedFilters && typeof incoming.savedFilters === 'object' && !Array.isArray(incoming.savedFilters) && incoming.savedFilters.filters && typeof incoming.savedFilters.filters === 'object' && !Array.isArray(incoming.savedFilters.filters)) {
    const raw = incoming.savedFilters.filters; const filters: any = {};
    for (const key of FILTER_STR_KEYS) if (typeof raw[key] === 'string') filters[key] = raw[key].slice(0, 200);
    for (const key of FILTER_NUM_KEYS) if (raw[key] !== undefined) { const n = Number(raw[key]); if (Number.isFinite(n) && n >= 0) filters[key] = n; }
    if (raw.budgetMax === null) filters.budgetMax = null;
    else if (raw.budgetMax !== undefined) { const n = Number(raw.budgetMax); if (Number.isFinite(n) && n >= 0) filters.budgetMax = n; }
    filters.features = Array.isArray(raw.features) ? raw.features.filter((x: any) => typeof x === 'string').slice(0, 50) : [];
    out.savedFilters = { filters, savedAt: typeof incoming.savedFilters.savedAt === 'string' ? incoming.savedFilters.savedAt.slice(0, 40) : new Date().toISOString() };
  }
  return out;
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
function checkRate(key: string) { const rec = loginAttempts.get(key); if (rec && rec.resetAt > Date.now() && rec.count >= 10) throw new HttpError('Too many failed attempts. Wait 15 minutes and try again.', 429, 'RATE_LIMITED'); }
function recordFailure(key: string) { if (loginAttempts.size > 5000) loginAttempts.clear(); const nowMs = Date.now(); const rec = loginAttempts.get(key); if (!rec || rec.resetAt <= nowMs) loginAttempts.set(key, { count: 1, resetAt: nowMs + 15 * 60 * 1000 }); else rec.count++; }

function publicUser(u: any) { return { id: u.id, email: u.email, name: u.name, createdAt: u.created_at }; }

async function createSession(userId: string, secure = false): Promise<string> {
  const token = randomHex(32);
  const expires = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  await db.query('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(await hashToken(token), userId, expires, now());
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 24 * 3600}${secure ? '; Secure' : ''}`;
}

async function getPrefs(userId: string) {
  const row = await db.query('SELECT data, onboarded FROM preferences WHERE user_id = ?').get(userId) as any;
  let data: any = {};
  try { data = JSON.parse(row?.data ?? '{}'); } catch { data = {}; }
  const clean = sanitizePreferencesPatch(data);
  return { prefs: { ...DEFAULT_PREFERENCES, ...clean, weights: { ...DEFAULT_WEIGHTS, ...(clean.weights ?? {}) } }, onboarded: Boolean(row?.onboarded) };
}

route('POST', '/api/auth/signup', async (ctx: Ctx) => {
  const b = await ctx.body();
  const name = String(b.name ?? '').trim().slice(0, 80);
  const email = String(b.email ?? '').trim().toLowerCase();
  const password = String(b.password ?? '');
  if (name.length < 2) throw new HttpError('Enter your name (at least 2 characters).');
  if (!emailOk(email)) throw new HttpError('Enter a valid email address.');
  if (password.length < 8) throw new HttpError('Password must be at least 8 characters.');
  const existing = await db.query('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) throw new HttpError('An account with this email already exists. Log in instead.', 409, 'EMAIL_EXISTS');
  const id = newId('user');
  const recoveryCode = newRecoveryCode();
  const t = now();
  await db.query('INSERT INTO users (id, email, name, password_hash, recovery_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, email, name, await hash(password), await hash(recoveryCode), t);
  await db.query('INSERT INTO preferences (user_id, data, onboarded, updated_at) VALUES (?, ?, 0, ?)').run(id, JSON.stringify(DEFAULT_PREFERENCES), t);
  const user = { id, email, name, created_at: t };
  return jsonResponse({ user: publicUser(user), onboarded: false, preferences: DEFAULT_PREFERENCES, recoveryCode }, 201, { 'Set-Cookie': await createSession(id, isSecureReq(ctx.req)) });
}, { auth: false });

route('POST', '/api/auth/login', async (ctx: Ctx) => {
  const b = await ctx.body();
  const email = String(b.email ?? '').trim().toLowerCase();
  const password = String(b.password ?? '');
  const rateKey = `login:${email}`;
  checkRate(rateKey);
  const user = await db.query('SELECT * FROM users WHERE email = ?').get(email) as any;
  if (!user || !(await verify(password, user.password_hash))) { recordFailure(rateKey); throw new HttpError('Email or password is not correct.', 401, 'LOGIN_FAILED'); }
  loginAttempts.delete(rateKey);
  const p = await getPrefs(user.id);
  return jsonResponse({ user: publicUser(user), onboarded: p.onboarded, preferences: p.prefs }, 200, { 'Set-Cookie': await createSession(user.id, isSecureReq(ctx.req)) });
}, { auth: false });

route('POST', '/api/auth/logout', async (ctx: Ctx) => {
  const token = parseCookies(ctx.req)[SESSION_COOKIE];
  if (token) await db.query('DELETE FROM sessions WHERE token_hash = ?').run(await hashToken(token));
  return jsonResponse({ ok: true }, 200, { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` });
});

route('GET', '/api/auth/me', async (ctx: Ctx) => {
  const user = await db.query('SELECT * FROM users WHERE id = ?').get(ctx.user.id) as any;
  const p = await getPrefs(ctx.user.id);
  return { user: publicUser(user), onboarded: p.onboarded, preferences: p.prefs };
});

route('POST', '/api/auth/reset', async (ctx: Ctx) => {
  const b = await ctx.body();
  const email = String(b.email ?? '').trim().toLowerCase();
  const recoveryCode = String(b.recoveryCode ?? '').trim().toUpperCase();
  const newPassword = String(b.newPassword ?? '');
  if (newPassword.length < 8) throw new HttpError('New password must be at least 8 characters.');
  const rateKey = `reset:${email}`;
  checkRate(rateKey);
  const user = await db.query('SELECT * FROM users WHERE email = ?').get(email) as any;
  if (user?.email === DEMO_EMAIL) throw new HttpError('The shared demo account password cannot be reset. Create your own account instead.', 403, 'DEMO_PROTECTED');
  if (!user || !recoveryCode || !(await verify(recoveryCode, user.recovery_hash))) { recordFailure(rateKey); throw new HttpError('Email or recovery code is not correct.', 401, 'RESET_FAILED'); }
  loginAttempts.delete(rateKey);
  const nextCode = newRecoveryCode();
  await db.query('UPDATE users SET password_hash = ?, recovery_hash = ? WHERE id = ?').run(await hash(newPassword), await hash(nextCode), user.id);
  await db.query('DELETE FROM sessions WHERE user_id = ?').run(user.id);
  return { ok: true, recoveryCode: nextCode, message: 'Password updated. Log in with your new password. Save the new recovery code.' };
}, { auth: false });

route('POST', '/api/auth/change-password', async (ctx: Ctx) => {
  const b = await ctx.body();
  const user = await db.query('SELECT * FROM users WHERE id = ?').get(ctx.user.id) as any;
  if (user?.email === DEMO_EMAIL) throw new HttpError('The shared demo account password cannot be changed. Create your own account instead.', 403, 'DEMO_PROTECTED');
  if (!(await verify(String(b.currentPassword ?? ''), user.password_hash))) throw new HttpError('Current password is not correct.', 401, 'LOGIN_FAILED');
  if (String(b.newPassword ?? '').length < 8) throw new HttpError('New password must be at least 8 characters.');
  await db.query('UPDATE users SET password_hash = ? WHERE id = ?').run(await hash(String(b.newPassword)), ctx.user.id);
  const currentToken = parseCookies(ctx.req)[SESSION_COOKIE] || '';
  const currentHash = currentToken ? await hashToken(currentToken) : '';
  await db.query('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(ctx.user.id, currentHash);
  return { ok: true, message: 'Password changed. Other sessions were signed out.' };
});

route('PUT', '/api/preferences', async (ctx: Ctx) => {
  const b = await ctx.body();
  const current = await getPrefs(ctx.user.id);
  const incoming = b?.data && typeof b.data === 'object' ? b.data : {};
  const patch = sanitizePreferencesPatch(incoming);
  const merged = { ...current.prefs, ...patch, weights: { ...current.prefs.weights, ...(patch.weights ?? {}) } };
  const onboarded = typeof b.onboarded === 'boolean' ? b.onboarded : current.onboarded;
  await db.query(`INSERT INTO preferences (user_id, data, onboarded, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, onboarded = excluded.onboarded, updated_at = excluded.updated_at`)
    .run(ctx.user.id, JSON.stringify(merged), onboarded ? 1 : 0, now());
  return { preferences: merged, onboarded };
});

route('PUT', '/api/profile', async (ctx: Ctx) => {
  const b = await ctx.body();
  const name = String(b.name ?? '').trim();
  if (name.length < 2) throw new HttpError('Name must be at least 2 characters.');
  await db.query('UPDATE users SET name = ? WHERE id = ?').run(name.slice(0, 80), ctx.user.id);
  return { user: { ...ctx.user, name: name.slice(0, 80) } };
});

export async function ensureDemoUser() {
  const email = 'demo@cashflow.ai';
  let user = await db.query('SELECT * FROM users WHERE email = ?').get(email) as any;
  if (!user) {
    const id = newId('user');
    const t = now();
    await db.query('INSERT INTO users (id, email, name, password_hash, recovery_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, email, 'Demo Entrepreneur', await hash('demo1234'), await hash('CF-DEMO-2026'), t);
    // The demo user may have been created by another request in parallel.
    user = await db.query('SELECT * FROM users WHERE email = ?').get(email) as any;
    if (!user) return user;
  }
  const prefRow = await db.query('SELECT user_id FROM preferences WHERE user_id = ?').get(user.id);
  if (!prefRow) {
    const t = now();
    const prefs = { ...DEFAULT_PREFERENCES, notes: 'Demo account. Explore the sample saved ideas and one active project, then create your own.' };
    await db.query('INSERT INTO preferences (user_id, data, onboarded, updated_at) VALUES (?, ?, 1, ?)').run(user.id, JSON.stringify(prefs), t);
    const demoSaves = ['ai-dental-receptionist', 'digital-bike-shop-templates', 'svc-plumbing-dispatch'];
    for (const ideaId of demoSaves) await db.query('INSERT OR IGNORE INTO saved_ideas (user_id, idea_id, created_at) VALUES (?, ?, ?)').run(user.id, ideaId, t);
    const existingProject = await db.query('SELECT id FROM projects WHERE owner_id = ? LIMIT 1').get(user.id);
    const idea = !existingProject ? await getIdea('ai-dental-receptionist', user.id) : null;
    if (idea) {
      const phases = buildChecklist(idea);
      const checklist: Record<string, boolean> = {};
      phases.forEach((p) => p.items.forEach((it, idx) => { checklist[it.id] = p.phase === 1 && idx === 0; }));
      const projectId = newId('proj');
      const projectData = {
        ideaId: idea.id, ideaName: idea.name, name: idea.name, description: idea.description, status: 'Validating', launchDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
        notes: 'Demo project: five dental offices contacted. Two discovery calls booked for next week.', checklist, createdAt: t, updatedAt: t,
      };
      await db.query('INSERT INTO projects (id, owner_id, idea_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(projectId, user.id, idea.id, JSON.stringify(projectData), t, t);
      const tasks = [
        { title: 'Interview five dental office managers', description: 'Ask about missed calls, front-desk workload and current phone handling.', assignee: 'Owner', priority: 'High', status: 'in_progress', dueIn: 2 },
        { title: 'Mystery-shop three AI receptionist providers', description: 'Record price, setup time and what is included. Save public sources.', assignee: 'Owner', priority: 'Medium', status: 'done', dueIn: 1 },
        { title: 'Build a one-page pilot offer for dental offices', description: 'Include outcome, setup, price range and a 14-day pilot.', assignee: 'Owner', priority: 'High', status: 'todo', dueIn: 4 },
        { title: 'Set up lead form, calendar and shared inbox', description: 'Test the full form-to-booking flow from a phone.', assignee: 'Owner', priority: 'Medium', status: 'todo', dueIn: 7 },
        { title: 'Send 20 personalized outreach messages', description: 'Use one specific observation per office and offer a missed-call audit.', assignee: 'Owner', priority: 'High', status: 'todo', dueIn: 10 },
      ];
      for (const task of tasks) {
        const tid = newId('task');
        const data = { id: tid, projectId, title: task.title, description: task.description, assignee: task.assignee, deadline: new Date(Date.now() + task.dueIn * 86400000).toISOString().slice(0, 10), status: task.status, priority: task.priority, createdAt: t };
        await db.query('INSERT INTO tasks (id, project_id, owner_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(tid, projectId, user.id, JSON.stringify(data), t, t);
      }
    }
  }
  return user;
}
