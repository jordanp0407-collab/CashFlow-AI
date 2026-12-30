import { db, getIdea, newId, now } from './db';
import { advisorReply, buildAdvisorContext } from './ai-chat';
import { AIError } from './ai-core';
import { verifyPassword } from './crypto';
import { HttpError, jsonResponse, route, SESSION_COOKIE, type Ctx } from './router';

async function ownConversation(id: string, userId: string) {
  const row = await db.query('SELECT * FROM conversations WHERE id = ? AND owner_id = ?').get(id, userId) as any;
  if (!row) throw new HttpError('Conversation not found.', 404, 'NOT_FOUND');
  return row;
}
const shapeConv = (r: any) => ({ id: r.id, title: r.title, contextIdeaId: r.context_idea_id, createdAt: r.created_at, updatedAt: r.updated_at });
const shapeMsg = (r: any) => ({ id: r.id, conversationId: r.conversation_id, role: r.role, content: r.content, createdAt: r.created_at });

route('GET', '/api/conversations', async (ctx: Ctx) => {
  const rows = await db.query('SELECT * FROM conversations WHERE owner_id = ? ORDER BY updated_at DESC').all(ctx.user.id) as any[];
  const conversations: any[] = [];
  for (const r of rows) {
    const count = (await db.query('SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ? AND owner_id = ?').get(r.id, ctx.user.id) as any).n;
    const last = await db.query('SELECT content FROM messages WHERE conversation_id = ? AND owner_id = ? ORDER BY created_at DESC LIMIT 1').get(r.id, ctx.user.id) as any;
    conversations.push({ ...shapeConv(r), messageCount: Number(count), preview: last ? String(last.content).replace(/\s+/g, ' ').slice(0, 120) : '' });
  }
  return { conversations };
});

route('POST', '/api/conversations', async (ctx: Ctx) => {
  const b = await ctx.body();
  let contextIdeaId: string | null = null;
  if (b.contextIdeaId) { const idea = await getIdea(String(b.contextIdeaId), ctx.user.id); if (idea) contextIdeaId = idea.id; }
  const id = newId('conv');
  const t = now();
  const title = String(b.title || 'New conversation').slice(0, 100);
  await db.query('INSERT INTO conversations (id, owner_id, title, context_idea_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, ctx.user.id, title, contextIdeaId, t, t);
  return { conversation: { id, title, contextIdeaId, createdAt: t, updatedAt: t }, messages: [] };
});

route('GET', '/api/conversations/:id', async (ctx: Ctx) => {
  const conv = await ownConversation(ctx.params.id, ctx.user.id);
  const messages = (await db.query('SELECT * FROM messages WHERE conversation_id = ? AND owner_id = ? ORDER BY created_at ASC').all(conv.id, ctx.user.id) as any[]).map(shapeMsg);
  return { conversation: shapeConv(conv), messages };
});

route('PATCH', '/api/conversations/:id', async (ctx: Ctx) => {
  const conv = await ownConversation(ctx.params.id, ctx.user.id);
  const b = await ctx.body();
  const title = typeof b.title === 'string' && b.title.trim() ? b.title.trim().slice(0, 100) : conv.title;
  let contextIdeaId = conv.context_idea_id;
  if (b.contextIdeaId === null) contextIdeaId = null;
  else if (typeof b.contextIdeaId === 'string' && b.contextIdeaId) { const idea = await getIdea(b.contextIdeaId, ctx.user.id); if (!idea) throw new HttpError('Business not found.', 404, 'NOT_FOUND'); contextIdeaId = idea.id; }
  await db.query('UPDATE conversations SET title = ?, context_idea_id = ?, updated_at = ? WHERE id = ? AND owner_id = ?').run(title, contextIdeaId, now(), conv.id, ctx.user.id);
  return { conversation: shapeConv({ ...conv, title, context_idea_id: contextIdeaId }) };
});

route('DELETE', '/api/conversations/:id', async (ctx: Ctx) => {
  const conv = await ownConversation(ctx.params.id, ctx.user.id);
  await db.query('DELETE FROM messages WHERE conversation_id = ? AND owner_id = ?').run(conv.id, ctx.user.id);
  await db.query('DELETE FROM conversations WHERE id = ? AND owner_id = ?').run(conv.id, ctx.user.id);
  return { ok: true };
});

route('POST', '/api/conversations/:id/messages', async (ctx: Ctx) => {
  const conv = await ownConversation(ctx.params.id, ctx.user.id);
  const b = await ctx.body();
  const content = String(b.content ?? '').trim();
  if (!content) throw new HttpError('Type a message first.');
  if (content.length > 8000) throw new HttpError('Message is too long. Keep it under 8,000 characters.');
  let contextIdeaId: string | null = conv.context_idea_id;
  if (typeof b.contextIdeaId === 'string' && b.contextIdeaId) {
    const idea = await getIdea(b.contextIdeaId, ctx.user.id);
    if (!idea) throw new HttpError('Business not found.', 404, 'NOT_FOUND');
    contextIdeaId = idea.id;
  } else if (b.contextIdeaId === null) contextIdeaId = null;
  const userMsgId = newId('msg');
  const t = now();
  await db.query('INSERT INTO messages (id, conversation_id, owner_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(userMsgId, conv.id, ctx.user.id, 'user', content, t);
  const history = (await db.query('SELECT role, content FROM messages WHERE conversation_id = ? AND owner_id = ? ORDER BY created_at ASC').all(conv.id, ctx.user.id) as any[]).slice(-14);
  const context = await buildAdvisorContext(ctx.user.id, contextIdeaId);
  let reply: string;
  try {
    reply = await advisorReply(ctx.user.id, history.map((m) => ({ role: m.role, content: m.content })), context, ctx.req.signal);
  } catch (err) {
    await db.query('DELETE FROM messages WHERE id = ?').run(userMsgId);
    if (err instanceof AIError) throw err;
    throw new AIError((err as Error).message || 'The advisor could not reply. Retry.', 502, 'AI_CHAT');
  }
  const assistantId = newId('msg');
  const t2 = now();
  await db.query('INSERT INTO messages (id, conversation_id, owner_id, role, content, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(assistantId, conv.id, ctx.user.id, 'assistant', reply, t2);
  const title = conv.title === 'New conversation' || !conv.title ? content.replace(/\s+/g, ' ').slice(0, 64) : conv.title;
  await db.query('UPDATE conversations SET title = ?, context_idea_id = ?, updated_at = ? WHERE id = ? AND owner_id = ?').run(title, contextIdeaId, t2, conv.id, ctx.user.id);
  return {
    conversation: shapeConv({ ...conv, title, context_idea_id: contextIdeaId, updated_at: t2 }),
    userMessage: { id: userMsgId, conversationId: conv.id, role: 'user', content, createdAt: t },
    assistantMessage: { id: assistantId, conversationId: conv.id, role: 'assistant', content: reply, createdAt: t2 },
  };
});

route('GET', '/api/account/export', async (ctx: Ctx) => {
  const uid = ctx.user.id;
  const all = async (sql: string) => await db.query(sql).all(uid) as any[];
  const parse = (rows: any[]) => rows.map((r) => { try { return { ...JSON.parse(r.data), _createdAt: r.created_at, _updatedAt: r.updated_at ?? r.created_at }; } catch { return r; } });
  const user = await db.query('SELECT id, email, name, created_at FROM users WHERE id = ?').get(uid) as any;
  const prefs = await db.query('SELECT data, onboarded, updated_at FROM preferences WHERE user_id = ?').get(uid) as any;
  const convRows = await db.query('SELECT * FROM conversations WHERE owner_id = ?').all(uid) as any[];
  const conversations = [];
  for (const c of convRows) {
    const msgs = await db.query('SELECT role, content, created_at FROM messages WHERE conversation_id = ? AND owner_id = ?').all(c.id, uid) as any[];
    conversations.push({ id: c.id, title: c.title, contextIdeaId: c.context_idea_id, createdAt: c.created_at, updatedAt: c.updated_at, messages: msgs.map((m) => ({ role: m.role, content: m.content, createdAt: m.created_at })) });
  }
  const data = {
    exportedAt: now(), format: 'CashFlow AI data export', user: { id: user.id, email: user.email, name: user.name, createdAt: user.created_at },
    preferences: prefs ? { ...JSON.parse(prefs.data), onboarded: Boolean(prefs.onboarded) } : null,
    savedIdeas: (await all('SELECT i.data, s.created_at FROM saved_ideas s JOIN ideas i ON i.id = s.idea_id WHERE s.user_id = ?')).map((r) => ({ ...JSON.parse(r.data), savedAt: r.created_at })),
    generatedIdeas: parse(await all('SELECT data, created_at, updated_at FROM ideas WHERE owner_id = ?')),
    businessPlans: (await all('SELECT title, idea_id, data, created_at, updated_at FROM plans WHERE owner_id = ?')).map((r) => ({ title: r.title, ideaId: r.idea_id, sections: JSON.parse(r.data), createdAt: r.created_at, updatedAt: r.updated_at })),
    projects: parse(await all('SELECT data, created_at, updated_at FROM projects WHERE owner_id = ?')),
    tasks: parse(await all('SELECT data, created_at, updated_at FROM tasks WHERE owner_id = ?')),
    expenses: parse(await all('SELECT data, created_at FROM expenses WHERE owner_id = ?')),
    revenues: parse(await all('SELECT data, created_at FROM revenues WHERE owner_id = ?')),
    milestones: parse(await all('SELECT data, created_at FROM milestones WHERE owner_id = ?')),
    financialScenarios: (await all('SELECT idea_id, name, data, created_at FROM financial_scenarios WHERE owner_id = ?')).map((r) => ({ ideaId: r.idea_id, name: r.name, inputs: JSON.parse(r.data), createdAt: r.created_at })),
    automationWorkflows: parse(await all('SELECT data, created_at, updated_at FROM automation_records WHERE owner_id = ?')),
    leveragePlans: parse(await all('SELECT data, updated_at FROM leverage_plans WHERE owner_id = ?')),
    conversations,
    documents: (await all('SELECT type, title, content, idea_id, project_id, created_at FROM documents WHERE owner_id = ?')).map((d) => ({ type: d.type, title: d.title, content: d.content, ideaId: d.idea_id, projectId: d.project_id, createdAt: d.created_at })),
    research: parse(await all('SELECT data, updated_at FROM research WHERE owner_id = ?')),
    validationExperiments: parse(await all('SELECT data, updated_at FROM validation_experiments WHERE owner_id = ?')),
    aiUsage: await all('SELECT feature, model, prompt_tokens, completion_tokens, created_at FROM ai_usage WHERE user_id = ?'),
    limitations: ['Modeled financial figures, scores and validation results are planning estimates, not verified market data or guarantees.', 'Exports include only data owned by this account and its saved catalog ideas.'],
  };
  return new Response(JSON.stringify(data, null, 2), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="cashflow-ai-export-${new Date().toISOString().slice(0, 10)}.json"` } });
});

route('DELETE', '/api/account', async (ctx: Ctx) => {
  const b = await ctx.body();
  const user = await db.query('SELECT * FROM users WHERE id = ?').get(ctx.user.id) as any;
  if (user?.email === 'demo@cashflow.ai') throw new HttpError('The shared demo account cannot be deleted. Create your own account to test account deletion.', 403, 'DEMO_PROTECTED');
  if (!user || !(await verifyPassword(String(b.password ?? ''), user.password_hash))) throw new HttpError('Password is not correct.', 401, 'LOGIN_FAILED');
  const uid = ctx.user.id;
  await db.query('DELETE FROM messages WHERE owner_id = ?').run(uid);
  await db.query('DELETE FROM conversations WHERE owner_id = ?').run(uid);
  for (const table of ['plans', 'projects', 'tasks', 'expenses', 'revenues', 'milestones', 'financial_scenarios', 'automation_records', 'leverage_plans', 'documents', 'ai_usage', 'research', 'validation_experiments', 'dismissed_recommendations', 'saved_ideas']) {
    await db.query(`DELETE FROM ${table} WHERE ${table === 'saved_ideas' || table === 'dismissed_recommendations' ? 'user_id' : table === 'ai_usage' ? 'user_id' : 'owner_id'} = ?`).run(uid);
  }
  await db.query('DELETE FROM ideas WHERE owner_id = ?').run(uid);
  await db.query('DELETE FROM preferences WHERE user_id = ?').run(uid);
  await db.query('DELETE FROM sessions WHERE user_id = ?').run(uid);
  await db.query('DELETE FROM users WHERE id = ?').run(uid);
  return jsonResponse({ ok: true }, 200, { 'Set-Cookie': `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` });
});
