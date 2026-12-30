import { existsSync, statSync } from 'node:fs';
import { join, normalize, extname, sep } from 'node:path';
import { dispatch } from './router';
import { initLocalDb } from './db-local';
import './routes-auth';
import { ensureDemoUser } from './routes-auth';
import './routes-ideas';
import './routes-plans';
import './routes-projects';
import './routes-strategy';
import './routes-ai';
import { aiConfig } from './ai-core';

await initLocalDb();
await ensureDemoUser();

// Hosts set PORT. Local .env uses APP_PORT so the desktop shell PORT cannot clash.
const isProduction = process.env.NODE_ENV === 'production';
const portSetting = isProduction ? (process.env.PORT || process.env.APP_PORT) : (process.env.APP_PORT || process.env.PORT);
const PORT = Number(portSetting) || 3000;
const DIST = join(process.cwd(), 'dist');
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const server = Bun.serve({
  port: PORT,
  hostname: '0.0.0.0',
  idleTimeout: 180,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      const res = await dispatch(req);
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
      res.headers.set('Cache-Control', 'no-store');
      return res;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    let requested: string;
    try { requested = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, ''); }
    catch { return new Response('Bad request', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS } }); }
    let filePath = join(DIST, requested);
    const distPrefix = DIST.endsWith(sep) ? DIST : `${DIST}${sep}`;
    if (filePath !== DIST && !filePath.startsWith(distPrefix)) return new Response('Forbidden', { status: 403 });
    if (!existsSync(filePath) || !statSync(filePath).isFile()) filePath = join(DIST, 'index.html');
    if (!existsSync(filePath)) {
      return new Response('CashFlow AI frontend is not built yet. Run "bun run build" and restart the server.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }
    const file = Bun.file(filePath);
    const ext = extname(filePath).toLowerCase();
    const contentType = filePath === join(DIST, 'manifest.json') ? 'application/manifest+json; charset=utf-8' : (MIME[ext] ?? 'application/octet-stream');
    const headers: Record<string, string> = { 'Content-Type': contentType, ...SECURITY_HEADERS };
    if (filePath.includes(`${join(DIST, 'assets')}`)) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
    else headers['Cache-Control'] = 'no-cache';
    return new Response(req.method === 'HEAD' ? null : file, { headers });
  },
});

const cfg = aiConfig();
console.log(`CashFlow AI running at http://0.0.0.0:${server.port}`);
console.log(`AI: ${cfg.configured ? `configured (${cfg.model}, fallback ${cfg.fallbackModel} via ${cfg.baseUrl})` : 'NOT CONFIGURED - add GEMINI_API_KEY to .env'}`);
console.log(`Live research: ${cfg.researchConfigured ? 'configured (Tavily)' : 'not configured - preliminary research only'}`);
console.log('Demo login: demo@cashflow.ai / demo1234');
