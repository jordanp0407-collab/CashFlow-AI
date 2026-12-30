import { db, getIdea, getPlanRow, newId, now, rowToIdea, savePlan } from './db';
import { chapterTitle, templateChapter, templatePlan } from './plan-template';
import { PLAN_CHAPTERS } from './plan-core';
import { generatePlanChapter } from './ai-plan';
import { ensureAiReady, AIError } from './ai-core';
import { HttpError, route, type Ctx } from './router';

function shapePlan(row: any, idea: any) {
  let sections: any[] = [];
  try { sections = JSON.parse(row.data); } catch { sections = []; }
  return { id: row.id, ideaId: row.idea_id, title: row.title, sections, ideaName: idea?.name ?? 'Unknown business', idea, createdAt: row.created_at, updatedAt: row.updated_at };
}

async function getPlanWithIdea(id: string, userId: string) {
  const row = await getPlanRow(id, userId) as any;
  if (!row) throw new HttpError('Business plan not found.', 404, 'NOT_FOUND');
  const idea = await getIdea(row.idea_id, userId);
  return { row, idea, plan: shapePlan(row, idea) };
}

route('GET', '/api/plans', async (ctx: Ctx) => {
  const rows = await db.query('SELECT p.id, p.idea_id, p.title, p.created_at, p.updated_at, p.data, i.data AS idea_data FROM plans p LEFT JOIN ideas i ON i.id = p.idea_id WHERE p.owner_id = ? ORDER BY p.updated_at DESC').all(ctx.user.id) as any[];
  return {
    plans: rows.map((r) => {
      const sections = JSON.parse(r.data);
      const idea = rowToIdea({ data: r.idea_data });
      return { id: r.id, ideaId: r.idea_id, title: r.title, ideaName: idea?.name ?? 'Unknown business', sectionCount: sections.length, totalChapters: PLAN_CHAPTERS.length, updatedAt: r.updated_at, createdAt: r.created_at, sources: [...new Set(sections.map((s: any) => s.source))] };
    }),
  };
});

route('GET', '/api/plans/:id', async (ctx: Ctx) => {
  const { plan } = await getPlanWithIdea(ctx.params.id, ctx.user.id);
  return { plan };
});

route('POST', '/api/plans', async (ctx: Ctx) => {
  const b = await ctx.body();
  const idea = await getIdea(String(b.ideaId ?? ''), ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  const mode = b.mode === 'template' ? 'template' : 'ai';
  const existing = await db.query('SELECT * FROM plans WHERE owner_id = ? AND idea_id = ? ORDER BY updated_at DESC LIMIT 1').get(ctx.user.id, idea.id) as any;
  if (existing && !(mode === 'template' && b.overwrite === true)) {
    return { plan: shapePlan(existing, idea), existing: true };
  }
  let sections: any[] = [];
  if (mode === 'template') {
    sections = templatePlan(idea);
  } else if (existing) {
    sections = JSON.parse(existing.data);
  }
  const plan = await savePlan(ctx.user.id, idea.id, `${idea.name} — Business Plan`, sections);
  const row = await getPlanRow(plan.id, ctx.user.id) as any;
  return { plan: shapePlan(row, idea), existing: false };
});

route('POST', '/api/plans/:id/generate-template', async (ctx: Ctx) => {
  const { idea, plan } = await getPlanWithIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('The linked business no longer exists.', 404, 'NOT_FOUND');
  const sections = templatePlan(idea);
  const saved = await savePlan(ctx.user.id, idea.id, plan.title, sections.map((s) => ({ ...s, updatedAt: now() })));
  const row = await getPlanRow(saved.id, ctx.user.id) as any;
  return { plan: shapePlan(row, idea) };
});

route('POST', '/api/plans/:id/generate-chapter', async (ctx: Ctx) => {
  await ensureAiReady(ctx.user.id);
  const { idea, plan } = await getPlanWithIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('The linked business no longer exists.', 404, 'NOT_FOUND');
  const b = await ctx.body();
  const chapterNumber = Math.round(Number(b.chapterNumber));
  if (!Number.isFinite(chapterNumber) || chapterNumber < 1 || chapterNumber > PLAN_CHAPTERS.length) throw new HttpError('Invalid chapter number.');
  const prev = [...plan.sections].reverse().find((s: any) => s.chapterNumber === chapterNumber - 1)?.content ?? '';
  let content: string;
  try {
    content = await generatePlanChapter(ctx.user.id, idea, chapterNumber, prev, ctx.req.signal);
  } catch (err) {
    if (err instanceof AIError) throw err;
    throw new AIError((err as Error).message || 'Could not generate this chapter. Retry.', 502, 'AI_PLAN');
  }
  const sections = [...plan.sections.filter((s: any) => s.chapterNumber !== chapterNumber), { chapterNumber, title: chapterTitle(chapterNumber), content, source: 'ai', updatedAt: now() }];
  const saved = await savePlan(ctx.user.id, idea.id, plan.title, sections);
  const row = await getPlanRow(saved.id, ctx.user.id) as any;
  return { plan: shapePlan(row, idea), chapterNumber };
});

route('PATCH', '/api/plans/:id', async (ctx: Ctx) => {
  const { idea, plan, row } = await getPlanWithIdea(ctx.params.id, ctx.user.id);
  const b = await ctx.body();
  const title = b.title ? String(b.title).slice(0, 180) : plan.title;
  let sections = plan.sections;
  if (Array.isArray(b.sections)) {
    const edits = new Map<number, string>();
    for (const s of b.sections.slice(0, PLAN_CHAPTERS.length)) {
      const n = Number(s.chapterNumber);
      if (Number.isFinite(n) && n >= 1 && n <= PLAN_CHAPTERS.length) edits.set(Math.round(n), String(s.content ?? '').slice(0, 200_000));
    }
    sections = PLAN_CHAPTERS.map((c) => {
      const existing = plan.sections.find((x: any) => x.chapterNumber === c.chapterNumber);
      if (edits.has(c.chapterNumber) && edits.get(c.chapterNumber) !== existing?.content) {
        return { chapterNumber: c.chapterNumber, title: c.title, content: edits.get(c.chapterNumber) ?? '', source: 'edited', updatedAt: now() };
      }
      return existing ?? { chapterNumber: c.chapterNumber, title: c.title, content: '', source: 'template', updatedAt: now() };
    }).filter((s) => s.content.trim().length > 0);
  }
  await db.query('UPDATE plans SET title = ?, data = ?, updated_at = ? WHERE id = ? AND owner_id = ?').run(title, JSON.stringify(sections), now(), row.id, ctx.user.id);
  const fresh = await getPlanWithIdea(row.id, ctx.user.id);
  return { plan: fresh.plan };
});

route('DELETE', '/api/plans/:id', async (ctx: Ctx) => {
  const res = await db.query('DELETE FROM plans WHERE id = ? AND owner_id = ?').run(ctx.params.id, ctx.user.id);
  if (res.changes === 0) throw new HttpError('Business plan not found.', 404, 'NOT_FOUND');
  return { ok: true };
});

route('GET', '/api/plan-chapters', async () => ({ chapters: PLAN_CHAPTERS }));
