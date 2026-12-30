import { db, newId, now } from './db';
import { envGet } from './env';

export class AIError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'AI_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface AiMessage { role: 'system' | 'user' | 'assistant'; content: string }
export function aiConfig() {
  const apiKey = envGet('GEMINI_API_KEY') || '';
  return {
    configured: Boolean(apiKey),
    apiKey,
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: envGet('AI_MODEL') || 'gemini-3.5-flash-lite',
    fallbackModel: envGet('AI_FALLBACK_MODEL')?.trim() || 'gemini-3.5-flash',
    researchConfigured: Boolean(envGet('TAVILY_API_KEY')),
    monthlyLimit: Math.max(1, Number(envGet('AI_MONTHLY_REQUEST_LIMIT')) || 500),
  };
}

export async function publicAiStatus(userId?: string) {
  const cfg = aiConfig();
  const usage = userId ? await getMonthlyUsage(userId) : 0;
  return {
    configured: cfg.configured,
    model: cfg.model,
    providerHost: (() => { try { return new URL(cfg.baseUrl).host; } catch { return cfg.baseUrl; } })(),
    researchConfigured: cfg.researchConfigured,
    monthlyLimit: cfg.monthlyLimit,
    monthlyUsed: usage,
    setupMessage: cfg.configured ? null : 'AI is not configured. Add GEMINI_API_KEY to the server settings, then retry.',
  };
}

export async function getMonthlyUsage(userId: string): Promise<number> {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const row = await db.query('SELECT COUNT(*) AS n FROM ai_usage WHERE user_id = ? AND created_at >= ?').get(userId, start.toISOString()) as any;
  return Number(row?.n ?? 0);
}

export async function totalUsage(userId: string) {
  const row = await db.query('SELECT COUNT(*) AS requests, COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens, COALESCE(SUM(completion_tokens), 0) AS completion_tokens FROM ai_usage WHERE user_id = ?').get(userId) as any;
  return { requests: Number(row.requests), promptTokens: Number(row.prompt_tokens), completionTokens: Number(row.completion_tokens) };
}

export async function ensureAiReady(userId: string) {
  const cfg = aiConfig();
  if (!cfg.configured) {
    throw new AIError('AI is not configured. Add GEMINI_API_KEY to the server settings and retry. No request was sent.', 503, 'AI_NOT_CONFIGURED');
  }
  const used = await getMonthlyUsage(userId);
  if (used >= cfg.monthlyLimit) {
    throw new AIError(`Monthly AI request limit reached (${used}/${cfg.monthlyLimit}). Raise AI_MONTHLY_REQUEST_LIMIT or wait until next month.`, 429, 'AI_QUOTA_EXCEEDED');
  }
  return cfg;
}

export async function recordAiUsage(userId: string, feature: string, model: string, usage?: { prompt_tokens?: number; completion_tokens?: number }) {
  await db.query('INSERT INTO ai_usage (id, user_id, feature, model, prompt_tokens, completion_tokens, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(newId('use'), userId, feature, model, Number(usage?.prompt_tokens ?? 0), Number(usage?.completion_tokens ?? 0), now());
}

function isTemporaryHighDemand(status: number, message: string) {
  return status === 503 || ((status === 500 || status === 429) && /high demand|spikes in demand|overloaded/i.test(message));
}

export async function callAi(
  messages: AiMessage[],
  options: { maxTokens?: number; temperature?: number; json?: boolean; signal?: AbortSignal; userId: string; feature: string; model?: string },
): Promise<{ content: string; model: string; usage: { prompt_tokens?: number; completion_tokens?: number } }> {
  const cfg = await ensureAiReady(options.userId);
  const model = options.model || cfg.model;
  const fallbackModel = cfg.fallbackModel && cfg.fallbackModel !== model ? cfg.fallbackModel : '';
  const attempts: { model: string; delayMs: number }[] = [{ model, delayMs: 0 }, { model, delayMs: 700 }];
  if (fallbackModel) attempts.push({ model: fallbackModel, delayMs: 300 });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('timeout')), 120000);
  const onAbort = () => controller.abort();
  if (options.signal) options.signal.addEventListener('abort', onAbort, { once: true });
  try {
    const systemText = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
    const contents = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
    let success: { body: any; model: string } | null = null;
    for (let i = 0; i < attempts.length; i++) {
      const attempt = attempts[i];
      if (attempt.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
        if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      }
      const endpoint = `${cfg.baseUrl}/models/${encodeURIComponent(attempt.model)}:generateContent`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey },
        body: JSON.stringify({
          ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
          contents,
          generationConfig: {
            temperature: options.temperature ?? 0.6,
            maxOutputTokens: options.maxTokens ?? 1800,
            ...(options.json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
        signal: controller.signal,
      });
      const text = await res.text();
      let body: any = null;
      try { body = JSON.parse(text); } catch { body = null; }
      if (!res.ok) {
        const providerMessage = body?.error?.message || text.slice(0, 300) || `HTTP ${res.status}`;
        if (isTemporaryHighDemand(res.status, providerMessage)) {
          if (i < attempts.length - 1) continue;
          const tried = [...new Set(attempts.map((a) => a.model))].join(' and ');
          throw new AIError(`Google Gemini is busy right now (high demand). Tried ${tried}. Retry in a moment.`, 503, 'AI_BUSY');
        }
        if (res.status === 401 || res.status === 403 || (res.status === 400 && /API_KEY_INVALID|api key not valid/i.test(providerMessage))) throw new AIError(`Google Gemini rejected the API key. Check GEMINI_API_KEY on the server. Provider message: ${providerMessage}`, 502, 'AI_AUTH');
        if (res.status === 429) throw new AIError('Google Gemini rate-limited the request. Wait a moment and retry.', 429, 'AI_RATE_LIMIT');
        if ((res.status === 400 || res.status === 404) && /model/i.test(providerMessage)) throw new AIError(`Google Gemini rejected the model "${attempt.model}". Check AI_MODEL in settings. Provider message: ${providerMessage}`, 502, 'AI_MODEL');
        throw new AIError(`Google Gemini error (${res.status}): ${providerMessage}`, 502, 'AI_PROVIDER');
      }
      success = { body, model: attempt.model };
      break;
    }
    if (!success) throw new AIError('Google Gemini returned no response. Retry the request.', 502, 'AI_EMPTY');
    const { body } = success;
    const parts = body?.candidates?.[0]?.content?.parts;
    const content = Array.isArray(parts) ? parts.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('') : '';
    if (!content.trim()) {
      const finishReason = body?.candidates?.[0]?.finishReason;
      throw new AIError(finishReason ? `Google Gemini returned no text (finish reason: ${finishReason}). Retry the request.` : 'Google Gemini returned an empty response. Retry the request.', 502, 'AI_EMPTY');
    }
    const usage = { prompt_tokens: body?.usageMetadata?.promptTokenCount ?? 0, completion_tokens: body?.usageMetadata?.candidatesTokenCount ?? 0 };
    const responseModel = String(body?.model || success.model).replace(/^models\//, '');
    await recordAiUsage(options.userId, options.feature, responseModel, usage);
    return { content, model: responseModel, usage };
  } catch (err: any) {
    if (err instanceof AIError) throw err;
    if (err?.name === 'AbortError' || controller.signal.aborted) {
      if (controller.signal.reason?.message === 'timeout') throw new AIError('The AI request timed out after 120 seconds. Retry or try a shorter request.', 504, 'AI_TIMEOUT');
      throw new AIError('Generation was cancelled.', 499, 'AI_CANCELLED');
    }
    throw new AIError(`Could not reach Google Gemini at ${cfg.baseUrl}. Check the server network. ${err?.message ?? ''}`.trim(), 502, 'AI_NETWORK');
  } finally {
    clearTimeout(timer);
    if (options.signal) options.signal.removeEventListener('abort', onAbort);
  }
}

export function parseJsonObject(content: string): any {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(cleaned); } catch { /* find object */ }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { /* ignore */ }
  }
  throw new AIError('The AI response was not valid JSON. Retry the request.', 502, 'AI_BAD_JSON');
}

export async function callAiJson(messages: AiMessage[], options: { maxTokens?: number; temperature?: number; signal?: AbortSignal; userId: string; feature: string }): Promise<{ data: any; model: string }> {
  const res = await callAi(messages, { ...options, json: true });
  return { data: parseJsonObject(res.content), model: res.model };
}
