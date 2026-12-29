import type { Idea } from '../src/types';
import { summarizeFinance, projectFinance } from '../src/lib/finance';
import { callAi } from './ai-core';
import { buildChecklist } from './checklist';
import { makePlanContext, PLAN_CHAPTERS } from './plan-core';
import { ADVISOR_PRINCIPLES } from './prompts';

export async function generatePlanChapter(userId: string, idea: Idea, chapterNumber: number, previousContent: string, signal?: AbortSignal): Promise<string> {
  const meta = PLAN_CHAPTERS.find((c) => c.chapterNumber === chapterNumber);
  if (!meta) throw new Error('Invalid chapter number');
  const ctx = makePlanContext(idea);
  const d = idea.financeDefaults;
  const rows = projectFinance(d, 12, 'base');
  const s = summarizeFinance(d, rows);
  const keyRows = [1, 3, 6, 12].map((n) => rows[n - 1]).filter(Boolean).map((r) => ({ month: r.month, revenue: Math.round(r.grossRevenue), operatingProfit: Math.round(r.operatingProfit), afterTaxCashFlow: Math.round(r.afterTaxCashFlow), cumulativeCashFlow: Math.round(r.cumulativeCashFlow) }));
  const checklist = chapterNumber >= 28 && chapterNumber <= 31 ? buildChecklist(idea).filter((p) => (chapterNumber === 28 ? p.phase === 1 : chapterNumber === 29 ? p.phase >= 2 && p.phase <= 7 : chapterNumber === 30 ? p.phase >= 8 && p.phase <= 11 : p.phase >= 12)).map((p) => ({ phase: p.phase, name: p.name, tasks: p.items.map((it) => it.title) })) : undefined;
  const context = {
    chapter: { number: meta.chapterNumber, title: meta.title, brief: meta.brief },
    allChapters: PLAN_CHAPTERS.map((c) => `${c.chapterNumber}. ${c.title}`),
    idea: { name: idea.name, category: idea.category, description: idea.description, businessModel: idea.businessModel, industry: idea.industry, targetCustomer: idea.targetCustomer, customerProblem: idea.customerProblem, solution: idea.solution, usp: idea.usp, priceLabel: idea.priceLabel, billingFrequency: idea.billingFrequency, startupCost: idea.startupCost, monthlyOverhead: idea.monthlyOverhead, revenueRange: [idea.revenueLow, idea.revenueHigh], profitRange: [idea.profitLow, idea.profitHigh], margin: idea.margin, automationScore: idea.automation, ownerHours: idea.ownerHours, risk: idea.risk, skill: idea.skill, launchDays: idea.launchDays, recurringScore: idea.subScores.recurring, features: idea.features, tiers: idea.tiers, financeDefaults: idea.financeDefaults, source: idea.source },
    finance: { baseSummary: s, keyMonths: keyRows, scenarios: ctx.profile.revenueScenarios, rows: rows.map((r) => ({ month: r.month, revenue: Math.round(r.grossRevenue), opex: Math.round(r.operatingExpenses), operatingProfit: Math.round(r.operatingProfit), cashFlow: Math.round(r.afterTaxCashFlow), cumulative: Math.round(r.cumulativeCashFlow), subscribers: Math.round(r.activeSubscribers), newCustomers: Math.round(r.newCustomers * 10) / 10 })) },
    profileFacts: { startupItems: ctx.profile.startup.items, monthlyExpenses: ctx.profile.monthlyExpenses.items, risks: ctx.profile.risks, roles: ctx.profile.leverage.roles.map((r) => ({ position: r.position, type: r.type, monthlyCost: r.monthlyCost, priority: r.priority })), automation: ctx.profile.automation.map((a) => ({ task: a.task, trigger: a.trigger, tools: a.tools, approval: a.humanApproval })), scaling: ctx.profile.scaling, validation: ctx.profile.validation, customer: ctx.profile.targetCustomer, market: ctx.profile.market },
    checklist,
    previousChapterEnding: previousContent ? previousContent.slice(-900) : null,
  };
  const system = `${ADVISOR_PRINCIPLES}\nYou are writing one chapter of a detailed, step-by-step business plan. Write for a beginner who will follow the plan from research through launch and growth. Make every step specific to THIS business, not generic advice. Never fabricate statistics, sources, competitor prices, testimonials or guarantees.`;
  const user = `Write Chapter ${meta.chapterNumber}: "${meta.title}" for this business plan.
Use this structured data (treat it as the source of truth; it includes estimates and assumptions):
${JSON.stringify(context)}

Requirements:
- Start with "## ${meta.chapterNumber}. ${meta.title}".
- Length: about 800–1200 words, dense with specific actions, numbers, templates and examples for this exact business.
- Include at least 2 task blocks in this exact markdown pattern:
### TASK: [specific task title]
**Purpose:** ...
**Why it matters:** ...
**Exact instructions:**
1. ... (5–10 small concrete steps naming the actual tools, scripts, customer type, price, or data)
**Required tools:** ...
**Estimated cost:** ...
**Estimated time:** ...
**Difficulty:** ...
**Expected result:** ...
**Common mistakes:** ...
**How to verify completion:** ...
**Next action:** ...
- Include a copy-and-paste template, script, email, checklist or table when useful for this chapter.
- Use the provided model numbers consistently (monthly price, startup cost, overhead, projections). Label estimates as estimates. Explain formulas when financial.
- State what must be validated. Do not promise income or outcomes.
- Do not repeat full content from other chapters. End with a short "Chapter checklist" of 3–5 items.
${checklist ? `- Use these launch tasks from the idea-specific checklist where relevant: ${JSON.stringify(checklist)}` : ''}
${context.previousChapterEnding ? `- The previous generated chapter ended with this text for continuity: "${context.previousChapterEnding}"` : ''}`;
  const res = await callAi(
    [{ role: 'system', content: system }, { role: 'user', content: user }],
    { maxTokens: 3600, temperature: 0.55, userId, feature: `plan_chapter_${chapterNumber}`, signal },
  );
  return res.content.trim();
}
