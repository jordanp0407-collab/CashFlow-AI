import { db, getIdea, newId, now } from './db';
import { buildChecklist } from './checklist';
import { HttpError, route, type Ctx } from './router';

const STATUSES = ['Researching', 'Validating', 'Planning', 'Building', 'Pre-Launch', 'Launched', 'Growing', 'Scaling', 'Paused', 'Completed'];
const TASK_STATUSES = ['todo', 'in_progress', 'done'];
const PRIORITIES = ['Low', 'Medium', 'High'];
const validDate = (v: any) => { const s = String(v ?? '').trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null; const d = new Date(`${s}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : null; };

function shapeProject(row: any) {
  let data: any = {};
  try { data = JSON.parse(row.data); } catch { data = {}; }
  return { ...data, id: row.id, ownerId: row.owner_id, ideaId: row.idea_id, createdAt: row.created_at, updatedAt: row.updated_at };
}

async function getProjectRow(id: string, userId: string) {
  const row = await db.query('SELECT * FROM projects WHERE id = ? AND owner_id = ?').get(id, userId) as any;
  if (!row) throw new HttpError('Project not found.', 404, 'NOT_FOUND');
  return row;
}

async function listChild(table: string, projectId: string, userId: string) {
  const rows = await db.query(`SELECT data FROM ${table} WHERE project_id = ? AND owner_id = ? ORDER BY created_at ASC`).all(projectId, userId) as any[];
  return rows.map((r) => { try { return JSON.parse(r.data); } catch { return null; } }).filter(Boolean);
}

async function bundle(projectId: string, userId: string) {
  const row = await getProjectRow(projectId, userId);
  const project = shapeProject(row);
  const tasks = await listChild('tasks', projectId, userId);
  const checklistTotal = Object.keys(project.checklist ?? {}).length;
  const checklistDone = Object.values(project.checklist ?? {}).filter(Boolean).length;
  return {
    project: { ...project, taskTotal: tasks.length, taskDone: tasks.filter((t: any) => t.status === 'done').length, checklistTotal, checklistDone },
    tasks, expenses: await listChild('expenses', projectId, userId), revenues: await listChild('revenues', projectId, userId), milestones: await listChild('milestones', projectId, userId),
  };
}

route('GET', '/api/projects', async (ctx: Ctx) => {
  const rows = await db.query('SELECT * FROM projects WHERE owner_id = ? ORDER BY updated_at DESC').all(ctx.user.id) as any[];
  const projects: any[] = [];
  for (const row of rows) {
    const b = await bundle(row.id, ctx.user.id);
    projects.push(b.project);
  }
  return { projects };
});

route('GET', '/api/projects/:id', async (ctx: Ctx) => await bundle(ctx.params.id, ctx.user.id));

route('POST', '/api/projects', async (ctx: Ctx) => {
  const b = await ctx.body();
  const idea = await getIdea(String(b.ideaId ?? ''), ctx.user.id);
  if (!idea) throw new HttpError('Business opportunity not found.', 404, 'NOT_FOUND');
  const phases = buildChecklist(idea);
  const checklist: Record<string, boolean> = {};
  phases.forEach((p) => p.items.forEach((it) => { checklist[it.id] = false; }));
  const id = newId('proj');
  const t = now();
  const requestedLaunch = b.launchDate ? validDate(b.launchDate) : null;
  if (b.launchDate && !requestedLaunch) throw new HttpError('Enter a valid launch date (YYYY-MM-DD).');
  const data = {
    ideaId: idea.id, ideaName: idea.name, name: String(b.name || idea.name).slice(0, 140), description: idea.description, status: 'Researching', launchDate: requestedLaunch || new Date(Date.now() + idea.launchDays * 86400000).toISOString().slice(0, 10), notes: '', checklist, createdAt: t, updatedAt: t,
  };
  await db.query('INSERT INTO projects (id, owner_id, idea_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, ctx.user.id, idea.id, JSON.stringify(data), t, t);
  const flat = phases.flatMap((p) => p.items.map((it) => ({ ...it, phase: p.phase })));
  for (const [idx, it] of flat.slice(0, 7).entries()) {
    const tid = newId('task');
    const task = { id: tid, projectId: id, title: it.title, description: it.instructions.join(' '), assignee: 'Owner', deadline: new Date(Date.now() + (idx + 1) * 2 * 86400000).toISOString().slice(0, 10), status: 'todo', priority: idx < 2 ? 'High' : 'Medium', phase: it.phase, createdAt: t };
    await db.query('INSERT INTO tasks (id, project_id, owner_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(tid, id, ctx.user.id, JSON.stringify(task), t, t);
  }
  return await bundle(id, ctx.user.id);
});

route('PATCH', '/api/projects/:id', async (ctx: Ctx) => {
  const row = await getProjectRow(ctx.params.id, ctx.user.id);
  const b = await ctx.body();
  const data = shapeProject(row);
  if (typeof b.name === 'string' && b.name.trim()) data.name = b.name.trim().slice(0, 140);
  if (typeof b.description === 'string') data.description = b.description.slice(0, 3000);
  if (typeof b.notes === 'string') data.notes = b.notes.slice(0, 20_000);
  if (typeof b.status === 'string') {
    if (!STATUSES.includes(b.status)) throw new HttpError('Invalid project status.');
    data.status = b.status;
  }
  if (b.launchDate !== undefined) { if (b.launchDate && !validDate(b.launchDate)) throw new HttpError('Enter a valid launch date (YYYY-MM-DD).'); data.launchDate = b.launchDate ? validDate(b.launchDate) : null; }
  if (b.checklist && typeof b.checklist === 'object' && !Array.isArray(b.checklist)) {
    data.checklist = { ...(data.checklist ?? {}) };
    for (const [k, v] of Object.entries(b.checklist)) data.checklist[k] = Boolean(v);
  }
  data.updatedAt = now();
  await db.query('UPDATE projects SET data = ?, updated_at = ? WHERE id = ? AND owner_id = ?').run(JSON.stringify(data), data.updatedAt, row.id, ctx.user.id);
  return await bundle(row.id, ctx.user.id);
});

route('DELETE', '/api/projects/:id', async (ctx: Ctx) => {
  const row = await getProjectRow(ctx.params.id, ctx.user.id);
  for (const table of ['tasks', 'expenses', 'revenues', 'milestones']) await db.query(`DELETE FROM ${table} WHERE project_id = ? AND owner_id = ?`).run(row.id, ctx.user.id);
  await db.query('DELETE FROM projects WHERE id = ? AND owner_id = ?').run(row.id, ctx.user.id);
  return { ok: true };
});

route('POST', '/api/projects/:id/tasks', async (ctx: Ctx) => {
  const row = await getProjectRow(ctx.params.id, ctx.user.id);
  const b = await ctx.body();
  const title = String(b.title ?? '').trim();
  if (title.length < 2) throw new HttpError('Task title is required.');
  const id = newId('task');
  const t = now();
  const deadline = b.deadline ? validDate(b.deadline) : null;
  if (b.deadline && !deadline) throw new HttpError('Enter a valid task deadline (YYYY-MM-DD).');
  const task = { id, projectId: row.id, title: title.slice(0, 180), description: String(b.description ?? '').slice(0, 2000), assignee: String(b.assignee || 'Owner').slice(0, 80), deadline, status: TASK_STATUSES.includes(b.status) ? b.status : 'todo', priority: PRIORITIES.includes(b.priority) ? b.priority : 'Medium', createdAt: t };
  await db.query('INSERT INTO tasks (id, project_id, owner_id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, row.id, ctx.user.id, JSON.stringify(task), t, t);
  await db.query('UPDATE projects SET updated_at = ? WHERE id = ?').run(t, row.id);
  return { task, ...(await bundle(row.id, ctx.user.id)) };
});

route('PATCH', '/api/tasks/:id', async (ctx: Ctx) => {
  const row = await db.query('SELECT * FROM tasks WHERE id = ? AND owner_id = ?').get(ctx.params.id, ctx.user.id) as any;
  if (!row) throw new HttpError('Task not found.', 404, 'NOT_FOUND');
  const b = await ctx.body();
  const data = JSON.parse(row.data);
  if (typeof b.title === 'string' && b.title.trim()) data.title = b.title.trim().slice(0, 180);
  if (typeof b.description === 'string') data.description = b.description.slice(0, 2000);
  if (typeof b.assignee === 'string') data.assignee = b.assignee.slice(0, 80) || 'Owner';
  if (b.deadline !== undefined) { if (b.deadline && !validDate(b.deadline)) throw new HttpError('Enter a valid task deadline (YYYY-MM-DD).'); data.deadline = b.deadline ? validDate(b.deadline) : null; }
  if (b.status !== undefined) { if (!TASK_STATUSES.includes(b.status)) throw new HttpError('Invalid task status.'); data.status = b.status; }
  if (b.priority !== undefined) { if (!PRIORITIES.includes(b.priority)) throw new HttpError('Invalid priority.'); data.priority = b.priority; }
  await db.query('UPDATE tasks SET data = ?, updated_at = ? WHERE id = ? AND owner_id = ?').run(JSON.stringify(data), now(), row.id, ctx.user.id);
  await db.query('UPDATE projects SET updated_at = ? WHERE id = ?').run(now(), row.project_id);
  return { task: data, ...(await bundle(row.project_id, ctx.user.id)) };
});

route('DELETE', '/api/tasks/:id', async (ctx: Ctx) => {
  const row = await db.query('SELECT * FROM tasks WHERE id = ? AND owner_id = ?').get(ctx.params.id, ctx.user.id) as any;
  if (!row) throw new HttpError('Task not found.', 404, 'NOT_FOUND');
  await db.query('DELETE FROM tasks WHERE id = ? AND owner_id = ?').run(row.id, ctx.user.id);
  return await bundle(row.project_id, ctx.user.id);
});

for (const kind of ['expenses', 'revenues'] as const) {
  route('POST', `/api/projects/:id/${kind}`, async (ctx: Ctx) => {
    const row = await getProjectRow(ctx.params.id, ctx.user.id);
    const b = await ctx.body();
    const amount = Number(b.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new HttpError('Enter an amount greater than zero.');
    const id = newId(kind === 'expenses' ? 'exp' : 'rev');
    const t = now();
    const data = kind === 'expenses'
      ? { id, projectId: row.id, date: String(b.date || t.slice(0, 10)).slice(0, 10), category: String(b.category || 'Other').slice(0, 60), description: String(b.description || '').slice(0, 240), amount: Math.round(amount * 100) / 100, createdAt: t }
      : { id, projectId: row.id, date: String(b.date || t.slice(0, 10)).slice(0, 10), customer: String(b.customer || 'Customer').slice(0, 100), description: String(b.description || '').slice(0, 240), amount: Math.round(amount * 100) / 100, recurring: Boolean(b.recurring), createdAt: t };
    await db.query(`INSERT INTO ${kind} (id, project_id, owner_id, data, created_at) VALUES (?, ?, ?, ?, ?)`).run(id, row.id, ctx.user.id, JSON.stringify(data), t);
    await db.query('UPDATE projects SET updated_at = ? WHERE id = ?').run(t, row.id);
    return { record: data, ...(await bundle(row.id, ctx.user.id)) };
  });
  route('DELETE', `/api/${kind}/:id`, async (ctx: Ctx) => {
    const table = kind;
    const row = await db.query(`SELECT * FROM ${table} WHERE id = ? AND owner_id = ?`).get(ctx.params.id, ctx.user.id) as any;
    if (!row) throw new HttpError('Record not found.', 404, 'NOT_FOUND');
    await db.query(`DELETE FROM ${table} WHERE id = ? AND owner_id = ?`).run(row.id, ctx.user.id);
    return await bundle(row.project_id, ctx.user.id);
  });
}

route('POST', '/api/projects/:id/milestones', async (ctx: Ctx) => {
  const row = await getProjectRow(ctx.params.id, ctx.user.id);
  const b = await ctx.body();
  const title = String(b.title ?? '').trim();
  if (title.length < 2) throw new HttpError('Milestone title is required.');
  const id = newId('mile');
  const t = now();
  const dueDate = b.dueDate ? validDate(b.dueDate) : null;
  if (b.dueDate && !dueDate) throw new HttpError('Enter a valid milestone date (YYYY-MM-DD).');
  const data = { id, projectId: row.id, title: title.slice(0, 160), dueDate, status: b.status === 'done' ? 'done' : 'pending', notes: String(b.notes ?? '').slice(0, 1000), createdAt: t };
  await db.query('INSERT INTO milestones (id, project_id, owner_id, data, created_at) VALUES (?, ?, ?, ?, ?)').run(id, row.id, ctx.user.id, JSON.stringify(data), t);
  return { milestone: data, ...(await bundle(row.id, ctx.user.id)) };
});

route('PATCH', '/api/milestones/:id', async (ctx: Ctx) => {
  const row = await db.query('SELECT * FROM milestones WHERE id = ? AND owner_id = ?').get(ctx.params.id, ctx.user.id) as any;
  if (!row) throw new HttpError('Milestone not found.', 404, 'NOT_FOUND');
  const b = await ctx.body();
  const data = JSON.parse(row.data);
  if (typeof b.title === 'string' && b.title.trim()) data.title = b.title.trim().slice(0, 160);
  if (b.dueDate !== undefined) { if (b.dueDate && !validDate(b.dueDate)) throw new HttpError('Enter a valid milestone date (YYYY-MM-DD).'); data.dueDate = b.dueDate ? validDate(b.dueDate) : null; }
  if (b.status !== undefined) data.status = b.status === 'done' ? 'done' : 'pending';
  if (typeof b.notes === 'string') data.notes = b.notes.slice(0, 1000);
  await db.query('UPDATE milestones SET data = ? WHERE id = ? AND owner_id = ?').run(JSON.stringify(data), row.id, ctx.user.id);
  return { milestone: data, ...(await bundle(row.project_id, ctx.user.id)) };
});

route('DELETE', '/api/milestones/:id', async (ctx: Ctx) => {
  const row = await db.query('SELECT * FROM milestones WHERE id = ? AND owner_id = ?').get(ctx.params.id, ctx.user.id) as any;
  if (!row) throw new HttpError('Milestone not found.', 404, 'NOT_FOUND');
  await db.query('DELETE FROM milestones WHERE id = ? AND owner_id = ?').run(row.id, ctx.user.id);
  return await bundle(row.project_id, ctx.user.id);
});
