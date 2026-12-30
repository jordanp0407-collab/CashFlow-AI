import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { db } from './db';
import { initLocalDb } from './db-local';
import { AIError, callAi } from './ai-core';

await initLocalDb();

const TEST_USER_ID = 'test-user-gemini-retry';
const originalFetch = globalThis.fetch;
const ENV_KEYS = ['GEMINI_API_KEY', 'AI_MODEL', 'AI_FALLBACK_MODEL', 'AI_MONTHLY_REQUEST_LIMIT'] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

type FetchCall = { url: string; headers: Record<string, string>; body: any };
let calls: FetchCall[] = [];

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const highDemand = () => json(503, { error: { code: 503, message: 'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.' } });
const geminiOk = (text: string, model: string) => json(200, {
  candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }],
  usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 6 },
  model: `models/${model}`,
});

const modelFromUrl = (url: string) => url.match(/\/models\/([^:]+):generateContent/)?.[1] ?? url;

function mockFetch(handler: (url: string) => Response) {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    let body: any = null;
    try { body = init?.body ? JSON.parse(String(init.body)) : null; } catch { body = null; }
    calls.push({ url, headers: (init?.headers || {}) as Record<string, string>, body });
    return handler(url);
  }) as any;
}

async function clearTestUsage() {
  await db.query('DELETE FROM ai_usage WHERE user_id = ?').run(TEST_USER_ID);
}

beforeEach(async () => {
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  process.env.AI_MODEL = 'gemini-3.5-flash-lite';
  process.env.AI_FALLBACK_MODEL = 'gemini-3.5-flash';
  process.env.AI_MONTHLY_REQUEST_LIMIT = '1000';
  calls = [];
  await clearTestUsage();
});

afterEach(async () => {
  globalThis.fetch = originalFetch;
  await clearTestUsage();
});

afterAll(async () => {
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await clearTestUsage();
});

describe('Gemini retry and fallback', () => {
  test('retries the main model once on high demand and succeeds', async () => {
    let mainAttempts = 0;
    mockFetch((url) => {
      if (modelFromUrl(url) === 'gemini-3.5-flash-lite') {
        mainAttempts++;
        return mainAttempts === 1 ? highDemand() : geminiOk('Recovered on retry', 'gemini-3.5-flash-lite');
      }
      return geminiOk('Unexpected fallback', 'gemini-3.5-flash');
    });

    const started = Date.now();
    const res = await callAi([{ role: 'user', content: 'Say hello.' }], { userId: TEST_USER_ID, feature: 'test_retry' });
    const elapsed = Date.now() - started;

    expect(res.content).toBe('Recovered on retry');
    expect(res.model).toBe('gemini-3.5-flash-lite');
    expect(calls.map((c) => modelFromUrl(c.url))).toEqual(['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite']);
    expect(calls[0].headers['x-goog-api-key']).toBe('test-gemini-key');
    expect(elapsed).toBeGreaterThanOrEqual(600);
  });

  test('falls back to gemini-3.5-flash when the main model stays busy', async () => {
    mockFetch((url) => {
      const model = modelFromUrl(url);
      if (model === 'gemini-3.5-flash-lite') return highDemand();
      if (model === 'gemini-3.5-flash') return geminiOk('Fallback reply', 'gemini-3.5-flash');
      return json(500, { error: { message: 'Unexpected model' } });
    });

    const started = Date.now();
    const res = await callAi([{ role: 'user', content: 'Say hello.' }], { userId: TEST_USER_ID, feature: 'test_fallback' });
    const elapsed = Date.now() - started;

    expect(res.content).toBe('Fallback reply');
    expect(res.model).toBe('gemini-3.5-flash');
    expect(calls.map((c) => modelFromUrl(c.url))).toEqual(['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash']);
    expect(calls[2].headers['x-goog-api-key']).toBe('test-gemini-key');
    expect(elapsed).toBeGreaterThanOrEqual(900);

    const usageRow = await db.query('SELECT model, prompt_tokens, completion_tokens FROM ai_usage WHERE user_id = ? AND feature = ?').get(TEST_USER_ID, 'test_fallback') as any;
    expect(usageRow?.model).toBe('gemini-3.5-flash');
    expect(Number(usageRow?.prompt_tokens)).toBe(5);
    expect(Number(usageRow?.completion_tokens)).toBe(6);
  });

  test('returns AI_BUSY after retry and fallback both stay busy', async () => {
    mockFetch(() => highDemand());

    let error: any = null;
    try {
      await callAi([{ role: 'user', content: 'Say hello.' }], { userId: TEST_USER_ID, feature: 'test_busy' });
    } catch (err) {
      error = err;
    }

    expect(error).toBeInstanceOf(AIError);
    expect(error.status).toBe(503);
    expect(error.code).toBe('AI_BUSY');
    expect(error.message).toContain('gemini-3.5-flash-lite and gemini-3.5-flash');
    expect(calls.map((c) => modelFromUrl(c.url))).toEqual(['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash']);
    const usageCount = await db.query('SELECT COUNT(*) AS n FROM ai_usage WHERE user_id = ? AND feature = ?').get(TEST_USER_ID, 'test_busy') as any;
    expect(Number(usageCount?.n)).toBe(0);
  });

  test('does not retry non-high-demand API errors', async () => {
    mockFetch(() => json(401, { error: { code: 401, message: 'API key not valid. Please pass a valid API key.' } }));

    let error: any = null;
    try {
      await callAi([{ role: 'user', content: 'Say hello.' }], { userId: TEST_USER_ID, feature: 'test_auth' });
    } catch (err) {
      error = err;
    }

    expect(error).toBeInstanceOf(AIError);
    expect(error.code).toBe('AI_AUTH');
    expect(calls).toHaveLength(1);
    expect(modelFromUrl(calls[0].url)).toBe('gemini-3.5-flash-lite');
  });
});
