import type { Idea } from '../src/types';
import { scoreIdea } from '../src/lib/scoring';
import { db, getIdea, rowToIdea } from './db';
import { callAi } from './ai-core';
import { ADVISOR_PRINCIPLES } from './prompts';

export async function buildAdvisorContext(userId: string, currentIdeaId: string | null): Promise<string> {
  const prefRow = await db.query('SELECT data FROM preferences WHERE user_id = ?').get(userId) as any;
  let prefs: any = {};
  try { prefs = JSON.parse(prefRow?.data ?? '{}'); } catch { prefs = {}; }
  const savedRows = await db.query('SELECT i.data FROM saved_ideas s JOIN ideas i ON i.id = s.idea_id WHERE s.user_id = ? ORDER BY s.created_at DESC LIMIT 15').all(userId) as any[];
  const saved = savedRows.map((r) => rowToIdea(r)).filter(Boolean) as Idea[];
  const projectRows = await db.query('SELECT * FROM projects WHERE owner_id = ? ORDER BY updated_at DESC LIMIT 10').all(userId) as any[];
  const projects: any[] = [];
  for (const p of projectRows) {
    const data = JSON.parse(p.data);
    const taskRows = await db.query('SELECT data FROM tasks WHERE project_id = ? AND owner_id = ?').all(p.id, userId) as any[];
    const tasks = taskRows.map((t) => JSON.parse(t.data));
    const done = tasks.filter((t) => t.status === 'done').length;
    projects.push({ id: p.id, name: data.name, ideaName: data.ideaName, status: data.status, progressPct: tasks.length ? Math.round((done / tasks.length) * 100) : 0, checklistDone: Object.values(data.checklist ?? {}).filter(Boolean).length, pendingTasks: tasks.filter((t) => t.status !== 'done').slice(0, 8).map((t) => t.title), completedTasks: tasks.filter((t) => t.status === 'done').slice(0, 8).map((t) => t.title), notes: String(data.notes ?? '').slice(0, 600) });
  }
  const planRows = await db.query('SELECT p.title, p.data, i.data AS idea_data FROM plans p LEFT JOIN ideas i ON i.id = p.idea_id WHERE p.owner_id = ? ORDER BY p.updated_at DESC LIMIT 8').all(userId) as any[];
  const plans = planRows.map((p) => ({ title: p.title, idea: rowToIdea({ data: p.idea_data })?.name ?? 'Unknown', sectionsWritten: JSON.parse(p.data).length, sectionTitles: JSON.parse(p.data).map((s: any) => s.title).slice(0, 40) }));
  const docs = (await db.query('SELECT type, title, idea_id FROM documents WHERE owner_id = ? ORDER BY created_at DESC LIMIT 10').all(userId) as any[]).map((d) => ({ type: d.type, title: d.title }));
  const currentIdea = currentIdeaId ? await getIdea(currentIdeaId, userId) : null;
  const current = currentIdea ? {
    id: currentIdea.id, name: currentIdea.name, description: currentIdea.description, businessModel: currentIdea.businessModel, targetCustomer: currentIdea.targetCustomer, customerProblem: currentIdea.customerProblem, solution: currentIdea.solution, usp: currentIdea.usp, priceLabel: currentIdea.priceLabel, startupCost: currentIdea.startupCost, monthlyOverhead: currentIdea.monthlyOverhead, revenueRange: [currentIdea.revenueLow, currentIdea.revenueHigh], profitRange: [currentIdea.profitLow, currentIdea.profitHigh], margin: currentIdea.margin, automation: currentIdea.automation, ownerHours: currentIdea.ownerHours, risk: currentIdea.risk, skill: currentIdea.skill, subScores: currentIdea.subScores, score: scoreIdea(currentIdea), financeDefaults: currentIdea.financeDefaults, tiers: currentIdea.tiers, features: currentIdea.features, source: currentIdea.source,
  } : null;
  return JSON.stringify({ userPreferences: prefs, currentBusiness: current, savedIdeas: saved.map((i) => ({ id: i.id, name: i.name, startupCost: i.startupCost, monthlyOverhead: i.monthlyOverhead, profitRange: [i.profitLow, i.profitHigh], automation: i.automation, risk: i.risk })), activeProjects: projects, businessPlans: plans, savedDocuments: docs });
}

export async function advisorReply(userId: string, messages: { role: 'user' | 'assistant'; content: string }[], context: string, signal?: AbortSignal): Promise<string> {
  const system = `${ADVISOR_PRINCIPLES}
You are embedded in the CashFlow AI application as "CashFlow AI Advisor". You can act as a business strategist, researcher, planner, financial modeling assistant, marketing strategist, sales consultant, automation specialist, operations manager, business development assistant, entrepreneurship coach and business analyst.
You have access ONLY to the signed-in user's data provided below. Never claim to access anything else. If the data does not contain an answer, say so and give a practical way to find it.
The user may be viewing a specific business; it is provided as currentBusiness. Use it when relevant.
You may write documents, plans, checklists, scripts, templates and tables directly in chat in markdown. If the user asks to save something and the interface offers a save button, format the deliverable under a clear "## Document: Title" heading so it can be saved.
When asked about starting with little money, reducing overhead, automating, recurring revenue, customer counts for a profit target, tools, pricing, first customers, outsourcing, scripts, campaigns, SOPs, scaling, risks or improving the model, calculate with the provided numbers and show assumptions. If a customer-count math question is asked, show the formula and result.
Do not invent market statistics, citations, competitor data or testimonials. Label assumptions.
USER DATA:
${context}`;
  const trimmed = messages.slice(-14);
  const res = await callAi(
    [{ role: 'system', content: system }, ...trimmed.map((m) => ({ role: m.role, content: m.content }))],
    { maxTokens: 2400, temperature: 0.55, userId, feature: 'advisor_chat', signal },
  );
  return res.content.trim();
}
