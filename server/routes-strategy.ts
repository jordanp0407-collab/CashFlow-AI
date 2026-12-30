import { db, getIdea, newId, now } from './db';
import { buildAutomationTasks } from './automation-templates';
import { buildRoles } from './role-templates';
import { buildLeverageDoc, LEVERAGE_DOC_TYPES } from './leverage-docs';
import { generateMarketingAsset, MARKETING_TYPES, MARKETING_TONES } from './marketing';
import { publicAiStatus, totalUsage } from './ai-core';
import { envGet } from './env';
import { HttpError, route, type Ctx } from './router';

const AUTO_STATUSES = ['Planned', 'In Progress', 'Implemented', 'Testing', 'Active', 'Needs Improvement'];

function safeHttpUrl(value: unknown): string | null {
  try { const u = new URL(String(value ?? '')); return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null; } catch { return null; }
}

async function ensureAutomationRecords(ideaId: string, userId: string, projectId?: string | null) {
  const idea = await getIdea(ideaId, userId);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  let rows = await db.query('SELECT * FROM automation_records WHERE owner_id = ? AND idea_id = ? ORDER BY created_at ASC').all(userId, idea.id) as any[];
  if (rows.length === 0) {
    const t = now();
    const tasks = buildAutomationTasks(idea);
    for (const [idx, task] of tasks.entries()) {
      const id = newId('auto');
      const data = { ...task, id, projectId: projectId || null, status: 'Planned', order: idx };
      await db.query('INSERT INTO automation_records (id, owner_id, idea_id, project_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, userId, idea.id, projectId || null, JSON.stringify(data), t, t);
    }
    rows = await db.query('SELECT * FROM automation_records WHERE owner_id = ? AND idea_id = ? ORDER BY created_at ASC').all(userId, idea.id) as any[];
  }
  return rows.map((r) => { try { return JSON.parse(r.data); } catch { return null; } }).filter(Boolean).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

route('GET', '/api/ideas/:id/automations', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  return { records: await ensureAutomationRecords(idea.id, ctx.user.id, ctx.query.get('projectId')), ideaName: idea.name };
});

route('PATCH', '/api/automations/:id', async (ctx: Ctx) => {
  const row = await db.query('SELECT * FROM automation_records WHERE id = ? AND owner_id = ?').get(ctx.params.id, ctx.user.id) as any;
  if (!row) throw new HttpError('Automation not found.', 404, 'NOT_FOUND');
  const b = await ctx.body();
  const data = JSON.parse(row.data);
  if (b.status !== undefined) {
    if (!AUTO_STATUSES.includes(b.status)) throw new HttpError('Invalid automation status.');
    data.status = b.status;
  }
  for (const key of ['task', 'manualWorkflow', 'automatedWorkflow', 'trigger', 'financialBenefit', 'humanApproval', 'failureHandling', 'maintenance']) {
    if (typeof b[key] === 'string') data[key] = b[key].slice(0, 2000);
  }
  for (const key of ['setupCost', 'monthlyCost', 'hoursSaved']) {
    if (b[key] !== undefined) { const n = Number(b[key]); if (Number.isFinite(n) && n >= 0) data[key] = n; }
  }
  for (const key of ['tools', 'integrations', 'setupSteps', 'steps']) {
    if (Array.isArray(b[key])) data[key] = b[key].map((x: any) => String(x).slice(0, 300)).slice(0, 20);
  }
  data.updatedAt = now();
  await db.query('UPDATE automation_records SET data = ?, updated_at = ? WHERE id = ? AND owner_id = ?').run(JSON.stringify(data), data.updatedAt, row.id, ctx.user.id);
  return { record: data, note: data.status === 'Active' ? 'Status saved as Active. Only mark Active after the workflow is connected and has passed a real test.' : 'Status saved.' };
});

route('GET', '/api/ideas/:id/leverage', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  const row = await db.query('SELECT data FROM leverage_plans WHERE owner_id = ? AND idea_id = ?').get(ctx.user.id, idea.id) as any;
  let notes = '';
  try { notes = row ? (JSON.parse(row.data).notes ?? '') : ''; } catch { notes = ''; }
  return { roles: buildRoles(idea), notes, docTypes: LEVERAGE_DOC_TYPES, ideaName: idea.name, ideaSource: idea.source };
});

route('PUT', '/api/ideas/:id/leverage', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  const b = await ctx.body();
  const notes = String(b.notes ?? '').slice(0, 20_000);
  const row = await db.query('SELECT id FROM leverage_plans WHERE owner_id = ? AND idea_id = ?').get(ctx.user.id, idea.id) as any;
  const data = JSON.stringify({ notes, updatedAt: now() });
  if (row) await db.query('UPDATE leverage_plans SET data = ?, updated_at = ? WHERE id = ?').run(data, now(), row.id);
  else await db.query('INSERT INTO leverage_plans (id, owner_id, idea_id, project_id, data, updated_at) VALUES (?, ?, ?, NULL, ?, ?)').run(newId('lev'), ctx.user.id, idea.id, data, now());
  return { ok: true };
});

route('POST', '/api/ideas/:id/leverage/doc', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  const b = await ctx.body();
  const roles = buildRoles(idea);
  const role = roles.find((r) => r.id === b.roleId) ?? roles[0];
  const docType = LEVERAGE_DOC_TYPES.some((d) => d.key === b.docType) ? b.docType : 'job_description';
  const doc = buildLeverageDoc(idea, role, docType);
  let document = null;
  if (b.save) document = await insertDocument(ctx.user.id, { ideaId: idea.id, projectId: b.projectId || null, type: `leverage_${docType}`, title: doc.title, content: doc.content });
  return { ...doc, document, source: 'template', note: 'Generated from the role profile and your business data. Edit placeholders before use.' };
});

route('POST', '/api/marketing/generate', async (ctx: Ctx) => {
  const b = await ctx.body();
  const idea = await getIdea(String(b.ideaId ?? ''), ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  if (!MARKETING_TYPES.some((t) => t.key === b.type)) throw new HttpError('Choose a valid content type.');
  const tone = MARKETING_TONES.includes(b.tone) ? b.tone : 'Professional';
  const doc = generateMarketingAsset(idea, String(b.type), tone);
  let document = null;
  if (b.save) document = await insertDocument(ctx.user.id, { ideaId: idea.id, projectId: b.projectId || null, type: `marketing_${b.type}`, title: doc.title, content: doc.content });
  return { ...doc, type: b.type, tone, document, source: 'template', note: 'Generated from your business data with a template engine. Review all claims and placeholders before publishing.' };
});

async function insertDocument(userId: string, d: { ideaId?: string | null; projectId?: string | null; type: string; title: string; content: string }) {
  if (d.projectId) { const p = await db.query('SELECT id FROM projects WHERE id = ? AND owner_id = ?').get(String(d.projectId), userId); if (!p) throw new HttpError('Project not found.', 404, 'NOT_FOUND'); }
  const id = newId('doc');
  const t = now();
  await db.query('INSERT INTO documents (id, owner_id, idea_id, project_id, type, title, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, userId, d.ideaId || null, d.projectId || null, d.type.slice(0, 60), d.title.slice(0, 200), d.content.slice(0, 300_000), t);
  return { id, ideaId: d.ideaId || null, projectId: d.projectId || null, type: d.type, title: d.title, content: d.content, createdAt: t };
}

route('GET', '/api/documents', async (ctx: Ctx) => {
  const ideaId = ctx.query.get('ideaId');
  const projectId = ctx.query.get('projectId');
  const type = ctx.query.get('type');
  let sql = 'SELECT * FROM documents WHERE owner_id = ?';
  const params: any[] = [ctx.user.id];
  if (ideaId) { sql += ' AND idea_id = ?'; params.push(ideaId); }
  if (projectId) { sql += ' AND project_id = ?'; params.push(projectId); }
  if (type) { sql += ' AND type LIKE ?'; params.push(`${type}%`); }
  sql += ' ORDER BY created_at DESC LIMIT 200';
  const rows = await db.query(sql).all(...params) as any[];
  return { documents: rows.map((r) => ({ id: r.id, ideaId: r.idea_id, projectId: r.project_id, type: r.type, title: r.title, content: r.content, createdAt: r.created_at })) };
});

route('POST', '/api/documents', async (ctx: Ctx) => {
  const b = await ctx.body();
  const title = String(b.title ?? '').trim();
  const content = String(b.content ?? '');
  if (!title || !content.trim()) throw new HttpError('Title and content are required.');
  if (b.ideaId) { const idea = await getIdea(String(b.ideaId), ctx.user.id); if (!idea) throw new HttpError('Business not found.', 404, 'NOT_FOUND'); }
  if (b.projectId) { const p = await db.query('SELECT id FROM projects WHERE id = ? AND owner_id = ?').get(String(b.projectId), ctx.user.id); if (!p) throw new HttpError('Project not found.', 404, 'NOT_FOUND'); }
  const document = await insertDocument(ctx.user.id, { ideaId: b.ideaId || null, projectId: b.projectId || null, type: String(b.type || 'document').slice(0, 60), title, content });
  return { document };
});

route('DELETE', '/api/documents/:id', async (ctx: Ctx) => {
  const res = await db.query('DELETE FROM documents WHERE id = ? AND owner_id = ?').run(ctx.params.id, ctx.user.id);
  if (res.changes === 0) throw new HttpError('Document not found.', 404, 'NOT_FOUND');
  return { ok: true };
});

route('GET', '/api/finance/scenarios', async (ctx: Ctx) => {
  const rows = await db.query('SELECT * FROM financial_scenarios WHERE owner_id = ? ORDER BY created_at DESC').all(ctx.user.id) as any[];
  return { scenarios: rows.map((r) => ({ id: r.id, ideaId: r.idea_id, name: r.name, inputs: JSON.parse(r.data), createdAt: r.created_at })) };
});

route('POST', '/api/finance/scenarios', async (ctx: Ctx) => {
  const b = await ctx.body();
  const name = String(b.name ?? '').trim();
  if (!name) throw new HttpError('Enter a scenario name.');
  if (!b.inputs || typeof b.inputs !== 'object') throw new HttpError('Scenario inputs are required.');
  let ideaId: string | null = null;
  if (b.ideaId) { const idea = await getIdea(String(b.ideaId), ctx.user.id); if (!idea) throw new HttpError('Business not found.', 404, 'NOT_FOUND'); ideaId = idea.id; }
  const id = newId('fin');
  const keys = ['startupInvestment', 'price', 'customers', 'salesVolume', 'averageOrderValue', 'recurringMonthlyRevenue', 'variableCostPerSale', 'recurringFulfillmentCost', 'fixedExpenses', 'advertising', 'customerAcquisitionCost', 'contractorExpenses', 'employeeExpenses', 'softwareExpenses', 'aiExpenses', 'paymentFeePct', 'churnRatePct', 'monthlyGrowthPct', 'refundRatePct', 'ownerCompensation', 'taxReservePct'];
  const inputs = Object.fromEntries(keys.map((k) => [k, Number(b.inputs[k]) || 0]));
  await db.query('INSERT INTO financial_scenarios (id, owner_id, idea_id, name, data, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, ctx.user.id, ideaId, name.slice(0, 100), JSON.stringify(inputs), now());
  return { scenario: { id, ideaId, name: name.slice(0, 100), inputs, createdAt: now() } };
});

route('DELETE', '/api/finance/scenarios/:id', async (ctx: Ctx) => {
  const res = await db.query('DELETE FROM financial_scenarios WHERE id = ? AND owner_id = ?').run(ctx.params.id, ctx.user.id);
  if (res.changes === 0) throw new HttpError('Scenario not found.', 404, 'NOT_FOUND');
  return { ok: true };
});

route('GET', '/api/ideas/:id/experiments', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  const row = await db.query('SELECT data FROM validation_experiments WHERE owner_id = ? AND idea_id = ?').get(ctx.user.id, idea.id) as any;
  return { experiments: row ? JSON.parse(row.data) : null };
});

route('PUT', '/api/ideas/:id/experiments', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  const b = await ctx.body();
  const experiments = Array.isArray(b.experiments) ? b.experiments.slice(0, 20).map((e: any) => ({ name: String(e.name ?? '').slice(0, 160), status: ['not_started', 'in_progress', 'passed', 'failed'].includes(e.status) ? e.status : 'not_started', notes: String(e.notes ?? '').slice(0, 2000) })) : [];
  const data = JSON.stringify(experiments);
  const row = await db.query('SELECT id FROM validation_experiments WHERE owner_id = ? AND idea_id = ?').get(ctx.user.id, idea.id) as any;
  if (row) await db.query('UPDATE validation_experiments SET data = ?, updated_at = ? WHERE id = ?').run(data, now(), row.id);
  else await db.query('INSERT INTO validation_experiments (id, owner_id, idea_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(newId('val'), ctx.user.id, idea.id, data, now(), now());
  return { experiments };
});

route('GET', '/api/ideas/:id/research', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  const row = await db.query('SELECT data, updated_at FROM research WHERE owner_id = ? AND idea_id = ?').get(ctx.user.id, idea.id) as any;
  let data: any = null;
  try { data = row ? JSON.parse(row.data) : null; } catch { data = null; }
  const status = await publicAiStatus();
  return { liveConfigured: status.researchConfigured, findings: data?.findings ?? [], queries: data?.queries ?? [], ranAt: row?.updated_at ?? null, note: status.researchConfigured ? 'Live web search results. Open each source URL to verify the claim before relying on it.' : 'Live web research is not configured (add TAVILY_API_KEY to the server settings). The market section below is a preliminary planning hypothesis, not verified research.' };
});

route('POST', '/api/ideas/:id/research/run', async (ctx: Ctx) => {
  const idea = await getIdea(ctx.params.id, ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  const key = envGet('TAVILY_API_KEY');
  if (!key) throw new HttpError('Live web research is not configured. Add TAVILY_API_KEY to the server settings and retry. No request was sent.', 503, 'RESEARCH_NOT_CONFIGURED');
  const queries = [`${idea.industry} market trends small business`, `${idea.targetCustomer} problems complaints`, `${idea.name} competitors pricing`];
  const findings: any[] = [];
  try {
    for (const q of queries) {
      const res = await fetch('https://api.tavily.com/search', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: key, query: q, search_depth: 'basic', max_results: 5 }),
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`Tavily returned HTTP ${res.status}`);
      const body: any = await res.json();
      for (const r of body.results ?? []) {
        const url = safeHttpUrl(r.url);
        if (!url) continue;
        findings.push({ title: String(r.title ?? '').slice(0, 220), url, source: String(r.source ?? new URL(url).hostname), snippet: String(r.content ?? '').slice(0, 600), publishedDate: r.published_date ?? null, researchDate: now(), confidence: 'Search result — verify source', relevance: q, score: typeof r.score === 'number' ? Math.round(r.score * 100) / 100 : null, query: q, kind: 'verified-search-result' });
      }
    }
  } catch (err: any) {
    throw new HttpError(`Live research failed: ${err?.message ?? 'unknown error'}`, 502, 'RESEARCH_FAILED');
  }
  const data = JSON.stringify({ findings, queries });
  const row = await db.query('SELECT id FROM research WHERE owner_id = ? AND idea_id = ?').get(ctx.user.id, idea.id) as any;
  if (row) await db.query('UPDATE research SET data = ?, updated_at = ? WHERE id = ?').run(data, now(), row.id);
  else await db.query('INSERT INTO research (id, owner_id, idea_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(newId('res'), ctx.user.id, idea.id, data, now(), now());
  return { liveConfigured: true, findings, queries, ranAt: now(), note: 'Live web search results. Snippets are from search results, not audited reports. Open each source to verify claims, dates and relevance.' };
});

route('GET', '/api/ai/usage', async (ctx: Ctx) => {
  const status = await publicAiStatus(ctx.user.id);
  return { ...status, totals: await totalUsage(ctx.user.id) };
});
