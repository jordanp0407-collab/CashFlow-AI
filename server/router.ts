import { db } from './db';
import { sha256Hex } from './crypto';

export interface AuthUser { id: string; email: string; name: string }
export interface Ctx {
  req: Request;
  url: URL;
  params: Record<string, string>;
  query: URLSearchParams;
  user: AuthUser;
  body: () => Promise<any>;
}
type Handler = (ctx: Ctx) => Promise<any> | any;
interface RouteDef { method: string; segments: string[]; handler: Handler; auth: boolean }

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = 'BAD_REQUEST') { super(message); this.status = status; this.code = code; }
}

const routes: RouteDef[] = [];
export function route(method: string, pattern: string, handler: Handler, opts: { auth?: boolean } = {}) {
  routes.push({ method: method.toUpperCase(), segments: pattern.split('/').filter(Boolean), handler, auth: opts.auth !== false });
}

export function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
}

export function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.get('cookie') || '';
  const out: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) { const value = part.slice(idx + 1).trim(); try { out[part.slice(0, idx).trim()] = decodeURIComponent(value); } catch { out[part.slice(0, idx).trim()] = value; } }
  }
  return out;
}

export const SESSION_COOKIE = 'cf_session';

export async function hashToken(token: string): Promise<string> {
  return sha256Hex(token);
}

export async function getAuthUser(req: Request): Promise<AuthUser | null> {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const tokenHash = await hashToken(token);
  const row = await db.query(`SELECT u.id, u.email, u.name, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`).get(tokenHash) as any;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await db.query('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return { id: row.id, email: row.email, name: row.name };
}

export async function dispatch(req: Request): Promise<Response> {
  const url = new URL(req.url);
  let pathSegs: string[];
  try { pathSegs = url.pathname.split('/').filter(Boolean).map(decodeURIComponent); }
  catch { return jsonResponse({ error: 'Invalid URL encoding.', code: 'BAD_REQUEST' }, 400); }
  if (!url.pathname.startsWith('/api/')) return jsonResponse({ error: 'Not found' }, 404);
  try {
    for (const r of routes) {
      if (r.method !== req.method.toUpperCase() || r.segments.length !== pathSegs.length) continue;
      const params: Record<string, string> = {};
      let matched = true;
      for (let i = 0; i < r.segments.length; i++) {
        const seg = r.segments[i];
        if (seg.startsWith(':')) params[seg.slice(1)] = pathSegs[i];
        else if (seg !== pathSegs[i]) { matched = false; break; }
      }
      if (!matched) continue;
      const user = await getAuthUser(req);
      if (r.auth && !user) throw new HttpError('Please log in to continue.', 401, 'UNAUTHENTICATED');
      let cachedBody: any;
      const ctx: Ctx = {
        req, url, params, query: url.searchParams, user: user as AuthUser,
        body: async () => {
          if (cachedBody !== undefined) return cachedBody;
          try { cachedBody = await req.json(); } catch { cachedBody = {}; }
          return cachedBody;
        },
      };
      const result = await r.handler(ctx);
      if (result instanceof Response) return result;
      return jsonResponse(result ?? { ok: true });
    }
    throw new HttpError('API route not found.', 404, 'NOT_FOUND');
  } catch (err: any) {
    if (err instanceof HttpError) return jsonResponse({ error: err.message, code: err.code }, err.status);
    if (err?.name === 'AIError' || (typeof err?.status === 'number' && typeof err?.code === 'string' && typeof err?.message === 'string')) {
      const status = err.status === 499 ? 499 : err.status;
      if (status === 499) return jsonResponse({ error: 'Generation cancelled.', code: 'AI_CANCELLED' }, 499);
      return jsonResponse({ error: err.message, code: err.code }, status);
    }
    console.error('API error:', err);
    return jsonResponse({ error: err?.message || 'Unexpected server error.', code: 'SERVER_ERROR' }, 500);
  }
}
