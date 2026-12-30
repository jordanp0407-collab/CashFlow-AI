import { setRuntimeEnv } from './env';
import { initD1Db } from './db-d1';
import './routes-auth';
import { ensureDemoUser } from './routes-auth';
import './routes-ideas';
import './routes-plans';
import './routes-projects';
import './routes-strategy';
import './routes-ai';
import { dispatch } from './router';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

let ready: Promise<void> | null = null;

function ensureReady(env: any): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await initD1Db(env?.DB);
      await ensureDemoUser();
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

export default {
  async fetch(request: Request, env: any): Promise<Response> {
    setRuntimeEnv(env);
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        await ensureReady(env);
      } catch (err: any) {
        console.error('Worker database init failed:', err);
        return new Response(JSON.stringify({ error: `Database is not ready: ${err?.message || 'unknown error'}`, code: 'DB_NOT_READY' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS },
        });
      }
      const res = await dispatch(request);
      for (const [key, value] of Object.entries(SECURITY_HEADERS)) res.headers.set(key, value);
      res.headers.set('Cache-Control', 'no-store');
      return res;
    }
    return env.ASSETS.fetch(request);
  },
};
