import { db, deleteIdea, getIdea, isSaved, listAccessibleIdeas, newId, now, rowToIdea, saveIdea } from './db';
import { publicAiStatus, ensureAiReady, AIError } from './ai-core';
import { generateAiIdeas } from './ai-ideas';
import { aiOptimization, applyOptimization, ruleBasedOptimization } from './optimizer';
import { compareSummaries, DEFAULT_PRIORITIES, type ComparePriorities } from './compare';
import { buildProfile } from './profile';
import { buildChecklist } from './checklist';
import { HttpError, route, type Ctx } from './router';

route('GET', '/api/ai/status', async (ctx: Ctx) => await publicAiStatus(ctx.user.id));

route('GET', '/api/ideas', async (ctx: Ctx) => {
  const ideas = await listAccessibleIdeas(ctx.user.id);
  const savedIds = (await db.query('SELECT idea_id FROM saved_ideas WHERE user_id = ?').all(ctx.user.id) as any[]).map((r) => r.idea_id);
  return { ideas, savedIds };
});

route('GET', '/api/ideas/:id', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  return { idea, profile: buildProfile(idea), saved: await isSaved(ctx.user.id, idea.id) };
});

route('GET', '/api/ideas/:id/profile', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  return { profile: buildProfile(idea) };
});

route('GET', '/api/ideas/:id/checklist', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  return { phases: buildChecklist(idea) };
});

route('DELETE', '/api/ideas/:id', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  if (idea.ownerId === null) throw new HttpError('Catalog opportunities cannot be deleted. You can remove them from Saved Ideas.', 400, 'SEED_IDEA');
  const project = await db.query('SELECT id FROM projects WHERE owner_id = ? AND idea_id = ?').get(ctx.user.id, idea.id);
  if (project) throw new HttpError('This idea has an active project. Delete the project before deleting the idea.', 409, 'IN_USE');
  await db.query('DELETE FROM plans WHERE owner_id = ? AND idea_id = ?').run(ctx.user.id, idea.id);
  await deleteIdea(idea.id, ctx.user.id);
  return { ok: true };
});

route('GET', '/api/saved', async (ctx: Ctx) => {
  const rows = await db.query('SELECT i.data FROM saved_ideas s JOIN ideas i ON i.id = s.idea_id WHERE s.user_id = ? ORDER BY s.created_at DESC').all(ctx.user.id) as any[];
  return { ideas: rows.map(rowToIdea).filter(Boolean) };
});

route('POST', '/api/saved', async (ctx: Ctx) => {
  const b = await ctx.body();
  const idea = await getIdea(String(b.ideaId ?? ''), ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  await db.query('INSERT OR IGNORE INTO saved_ideas (user_id, idea_id, created_at) VALUES (?, ?, ?)').run(ctx.user.id, idea.id, now());
  return { ok: true, saved: true, ideaId: idea.id };
});

route('DELETE', '/api/saved/:ideaId', async (ctx: Ctx) => {
  await db.query('DELETE FROM saved_ideas WHERE user_id = ? AND idea_id = ?').run(ctx.user.id, ctx.params.ideaId);
  return { ok: true, saved: false, ideaId: ctx.params.ideaId };
});

route('DELETE', '/api/saved', async (ctx: Ctx) => {
  const res = await db.query('DELETE FROM saved_ideas WHERE user_id = ?').run(ctx.user.id);
  return { ok: true, removed: res.changes };
});

route('POST', '/api/ai/generate-ideas', async (ctx: Ctx) => {
  await ensureAiReady(ctx.user.id);
  const b = await ctx.body();
  const count = Math.round(Number(b.count) || 5);
  if (count < 1 || count > 10) throw new HttpError('Request between 1 and 10 ideas per call. Run more batches for larger requests.');
  const prompt = String(b.prompt ?? '').slice(0, 3000);
  const mode = ['new', 'more', 'different', 'regenerate'].includes(b.mode) ? b.mode : 'new';
  let reference = null;
  let replaceRow: any = null;
  if (b.referenceId || b.replaceId) {
    const refId = String(b.replaceId || b.referenceId);
    const row = await db.query('SELECT * FROM ideas WHERE id = ?').get(refId) as any;
    if (!row || (row.owner_id && row.owner_id !== ctx.user.id)) throw new HttpError('Reference business not found.', 404, 'NOT_FOUND');
    reference = rowToIdea(row);
    if (b.replaceId) {
      if (row.owner_id !== ctx.user.id || !rowToIdea(row) || rowToIdea(row)!.source !== 'ai') throw new HttpError('Only your own AI-generated ideas can be regenerated.', 400, 'NOT_AI_IDEA');
      const project = await db.query('SELECT id FROM projects WHERE owner_id = ? AND idea_id = ?').get(ctx.user.id, refId);
      if (project) throw new HttpError('This idea has an active project and cannot be regenerated in place. Generate a new idea instead.', 409, 'IN_USE');
      replaceRow = row;
    }
  }
  const batch = replaceRow ? 1 : Math.min(10, count);
  const existingNames = (await listAccessibleIdeas(ctx.user.id)).map((i) => i.name);
  const ideas = await generateAiIdeas(ctx.user.id, {
    count: batch,
    prompt,
    mode,
    reference,
    excludeNames: existingNames,
    signal: ctx.req.signal,
  });
  if (replaceRow) {
    const fresh = ideas[0];
    const replaced = { ...fresh, id: replaceRow.id, createdAt: JSON.parse(replaceRow.data).createdAt ?? replaceRow.created_at };
    await saveIdea(replaced);
    return { ideas: [replaced], replacedId: replaceRow.id, requested: count, generated: 1 };
  }
  for (const idea of ideas) await saveIdea(idea);
  return { ideas, requested: count, generated: ideas.length };
});

route('GET', '/api/ideas/:id/optimize', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  return { result: ruleBasedOptimization(idea) };
});

route('POST', '/api/ai/optimize', async (ctx: Ctx) => {
  await ensureAiReady(ctx.user.id);
  const b = await ctx.body();
  const idea = await getIdea(String(b.ideaId ?? ''), ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  try {
    const result = await aiOptimization(ctx.user.id, idea, ctx.req.signal);
    return { result };
  } catch (err) {
    if (err instanceof AIError) throw err;
    throw new AIError((err as Error).message || 'AI optimization failed. Retry or use the rule-based review.', 502, 'AI_OPTIMIZE');
  }
});

route('POST', '/api/ideas/:id/optimize/apply', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  const b = await ctx.body();
  if (!Array.isArray(b.changes) || b.changes.length === 0) throw new HttpError('Select at least one recommended change to apply.');
  const changes = b.changes.slice(0, 12).filter((c: any) => c && typeof c === 'object' && c.apply && typeof c.apply === 'object');
  if (changes.length === 0) throw new HttpError('No valid changes were selected.');
  const optimized = applyOptimization(idea, changes, ctx.user.id);
  await saveIdea(optimized);
  return { idea: optimized };
});

route('POST', '/api/ai/compare', async (ctx: Ctx) => {
  const b = await ctx.body();
  const ids: string[] = Array.isArray(b.ideaIds) ? b.ideaIds.slice(0, 5).map(String) : [];
  if (ids.length < 2) throw new HttpError('Choose at least two businesses to compare.');
  const ideas = [];
  for (const id of ids) {
    const idea = await getIdea(id, ctx.user.id);
    if (idea) ideas.push(idea);
  }
  if (ideas.length < 2) throw new HttpError('Some selected businesses were not found.', 404, 'NOT_FOUND');
  const rawP = b.priorities && typeof b.priorities === 'object' ? b.priorities : {};
  const priorities = Object.fromEntries(Object.keys(DEFAULT_PRIORITIES).map((k) => [k, Math.max(0, Math.min(10, Number(rawP[k] ?? (DEFAULT_PRIORITIES as any)[k]) || 0))])) as unknown as ComparePriorities;
  const summary = await compareSummaries(ctx.user.id, ideas as any[], priorities, Boolean(b.forceRuleBased), ctx.req.signal);
  return { summary };
});

route('GET', '/api/recommendations/dismissed', async (ctx: Ctx) => {
  const rows = await db.query('SELECT idea_id, rec_key, created_at FROM dismissed_recommendations WHERE user_id = ?').all(ctx.user.id) as any[];
  return { dismissed: rows.map((r) => ({ ideaId: r.idea_id, recKey: r.rec_key, createdAt: r.created_at })) };
});

route('POST', '/api/recommendations/dismiss', async (ctx: Ctx) => {
  const b = await ctx.body();
  const ideaId = String(b.ideaId ?? '');
  const recKey = String(b.recKey ?? '').slice(0, 60);
  if (!recKey) throw new HttpError('Recommendation key is required.');
  if (!(await getIdea(ideaId, ctx.user.id))) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  await db.query('INSERT OR IGNORE INTO dismissed_recommendations (user_id, idea_id, rec_key, created_at) VALUES (?, ?, ?, ?)').run(ctx.user.id, ideaId, recKey, now());
  return { ok: true };
});

route('DELETE', '/api/recommendations/dismissed', async (ctx: Ctx) => {
  const res = await db.query('DELETE FROM dismissed_recommendations WHERE user_id = ?').run(ctx.user.id);
  return { ok: true, removed: res.changes };
});
