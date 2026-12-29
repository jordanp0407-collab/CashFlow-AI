import type { Idea } from '../src/types';
import { clamp, overheadScoreFrom, profitScoreFrom, startupScoreFrom } from '../src/lib/scoring';
import { callAiJson } from './ai-core';
import { ADVISOR_PRINCIPLES } from './prompts';
import { makeSeedIdea } from './seed-core';

export interface OptimizationChange {
  id: string;
  area: string;
  title: string;
  before: string;
  after: string;
  costSavings: string;
  revenueImpact: string;
  profitImpact: string;
  timeSavings: string;
  requirements: string[];
  tradeoffs: string[];
  risks: string[];
  apply: {
    startupCostDeltaPct?: number;
    overheadDeltaPct?: number;
    priceDeltaPct?: number;
    automationDelta?: number;
    ownerHoursDeltaPct?: number;
    recurringDelta?: number;
    churnDeltaPct?: number;
  };
}
export interface OptimizationResult { source: 'ai' | 'rule-based'; summary: string; changes: OptimizationChange[]; caveats: string[] }

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export function ruleBasedOptimization(idea: Idea): OptimizationResult {
  const changes: OptimizationChange[] = [];
  const price = idea.financeDefaults.price > 0 ? idea.financeDefaults.price : idea.financeDefaults.averageOrderValue;
  if (idea.startupCost > 300) {
    const save = Math.round(idea.startupCost * 0.25);
    changes.push({ id: 'pilot-first', area: 'Startup cost', title: 'Sell a paid pilot before buying the full stack', before: `Full startup spend of ${money(idea.startupCost)} before demand is proven.`, after: `Start with a manual pilot for about ${money(idea.startupCost - save)} and add tools after the first payment clears.`, costSavings: `${money(save)} one-time`, revenueImpact: 'Faster path to first revenue; no guaranteed increase.', profitImpact: `${money(save)} less cash at risk`, timeSavings: '1–2 weeks of setup avoided before the first sale', requirements: ['A manual delivery checklist', 'A pilot offer with a clear end date', 'A payment link'], tradeoffs: ['The first delivery may take more owner time.', 'Some polish is delayed until a customer pays.'], risks: ['Manual delivery may not scale to many pilots at once.'], apply: { startupCostDeltaPct: -25 } });
  }
  if (idea.monthlyOverhead > 70) {
    const save = Math.round(idea.monthlyOverhead * 0.2);
    changes.push({ id: 'trim-tools', area: 'Monthly overhead', title: 'Trim the tool stack to essentials for 90 days', before: `${money(idea.monthlyOverhead)} monthly overhead with several paid tools.`, after: `${money(idea.monthlyOverhead - save)} monthly overhead using free tiers and one paid tool per essential job.`, costSavings: `${money(save)}/mo`, revenueImpact: 'None expected if forms, booking and payments stay working.', profitImpact: `+${money(save * 0.8)}/mo modeled profit after 20% flow-through adjustment`, timeSavings: '1–2 hours/month in admin', requirements: ['List every subscription and owner', 'Cancel unused tools', 'Test the workflow after each cancellation'], tradeoffs: ['Free tiers may have usage limits.', 'Some manual steps return until revenue covers the tool.'], risks: ['Cancelling a tool that silently supports delivery can break a workflow.'], apply: { overheadDeltaPct: -20 } });
  }
  if (idea.subScores.recurring < 90) {
    changes.push({ id: 'recurring-tier', area: 'Recurring revenue', title: 'Add a monthly maintenance or reporting plan', before: `${idea.billingFrequency}; repeat revenue score ${idea.subScores.recurring}/100.`, after: 'Every new customer is offered a monthly care/reporting plan at about 15% above the current base price, with a clear ongoing deliverable.', costSavings: 'No direct cost reduction', revenueImpact: `About +15% per recurring customer at ${money(price * 1.15)}/mo if the plan is accepted.`, profitImpact: `+${money(price * 0.15)}/mo per accepted customer at current delivery cost`, timeSavings: 'None at launch; reporting can be automated later', requirements: ['One clearly defined monthly deliverable', 'A recurring checkout link', 'A simple monthly report template'], tradeoffs: ['A recurring promise creates an ongoing obligation.', 'Some customers will prefer one-time work.'], risks: ['Churn increases if the monthly deliverable is not visible and useful.'], apply: { priceDeltaPct: 15, recurringDelta: 8, ownerHoursDeltaPct: 8 } });
  }
  if (idea.automation < 90) {
    const add = Math.min(10, 96 - idea.automation);
    changes.push({ id: 'automation-sprint', area: 'Automation', title: 'Automate the approval queue, onboarding and monthly report', before: `Automation score ${idea.automation}/100; these steps are handled manually.`, after: `Automation score about ${idea.automation + add}/100 with human approval kept for exceptions.`, costSavings: `About ${money(20 + idea.monthlyOverhead * 0.05)}/mo in tools`, revenueImpact: 'Faster response may improve conversion; not guaranteed.', profitImpact: `Frees roughly ${Math.max(2, Math.round(idea.ownerHours * 0.2))} owner hours/week`, timeSavings: `${Math.max(2, Math.round(idea.ownerHours * 0.2))} hours/week estimated`, requirements: ['A tested workflow with a run log', 'Documented fallback steps', 'Human approval rules'], tradeoffs: ['Setup takes 4–8 hours.', 'AI drafts need review at first.'], risks: ['A broken automation can miss a customer message.'], apply: { automationDelta: add, ownerHoursDeltaPct: -20 } });
  }
  if (idea.ownerHours > 6 || idea.subScores.competition < 70) {
    changes.push({ id: 'premium-niche', area: 'Pricing & positioning', title: 'Add a premium specialist tier for urgent or multi-site buyers', before: `Single entry price near ${idea.priceLabel}; competition score ${idea.subScores.competition}/100.`, after: 'Keep the base tier and add a Premium tier at roughly 60% higher price with faster turnaround, priority support and a quarterly review.', costSavings: 'No fixed cost reduction', revenueImpact: 'Higher revenue per customer who chooses Premium; adoption is uncertain.', profitImpact: `Up to ${money(price * 0.6)} more per customer on the Premium tier`, timeSavings: 'None directly', requirements: ['Written Premium scope and service level', 'Delivery capacity for faster turnaround', 'Separate checkout link'], tradeoffs: ['Premium buyers expect faster response.', 'Too many tiers can confuse first-time buyers.'], risks: ['Overpromising turnaround can hurt reviews.'], apply: { priceDeltaPct: 10, overheadDeltaPct: 3 } });
  }
  if (changes.length === 0) {
    changes.push({ id: 'keep-lean', area: 'Operations', title: 'Keep costs variable and test one price increase', before: 'The model is already lean on startup cost, overhead and owner time.', after: 'Test a 10% price increase with the next three prospects and keep overhead variable.', costSavings: 'No change', revenueImpact: 'About +10% per new customer if accepted.', profitImpact: `About +${money(price * 0.1)}/mo per customer`, timeSavings: 'None directly', requirements: ['Updated checkout link', 'Updated proposal wording'], tradeoffs: ['Some prospects may decline at the higher price.'], risks: ['A price increase without stronger positioning can lower conversion.'], apply: { priceDeltaPct: 10 } });
  }
  return {
    source: 'rule-based',
    summary: `Rule-based optimization reviewed startup cost, overhead, recurring revenue, automation, pricing and owner hours for ${idea.name}. These are modeled improvements based on the current assumptions, not measured results.`,
    changes,
    caveats: ['Rule-based analysis uses the opportunity model only. It does not know your local market, vendors or customers.', 'AI optimization is available when the server AI key is configured.'],
  };
}

export async function aiOptimization(userId: string, idea: Idea, signal?: AbortSignal): Promise<OptimizationResult> {
  const prompt = `Analyze this business model and propose 4–6 concrete improvements to its economics.
Optimize for lower startup cost, lower monthly overhead, higher margins, stronger recurring revenue, lower acquisition cost, higher retention, more automation, less owner involvement, more scalability, less complexity and lower risk.
Return ONLY JSON: {"summary":"...","changes":[{"area":"...","title":"...","before":"...","after":"...","costSavings":"...","revenueImpact":"...","profitImpact":"...","timeSavings":"...","requirements":["..."],"tradeoffs":["..."],"risks":["..."],"apply":{"startupCostDeltaPct":0,"overheadDeltaPct":0,"priceDeltaPct":0,"automationDelta":0,"ownerHoursDeltaPct":0,"recurringDelta":0,"churnDeltaPct":0}}],"caveats":["..."]}
Rules: at most one of each apply field per change; use realistic conservative percentages (cost changes -30% to 0%, price 0 to +20%, automation 0 to +12, owner hours -30% to +10%, recurring 0 to +12, churn -2 to +1). Do not promise results. Explain trade-offs and risks honestly.
Business data: ${JSON.stringify({ name: idea.name, category: idea.category, description: idea.description, targetCustomer: idea.targetCustomer, businessModel: idea.businessModel, priceLabel: idea.priceLabel, startupCost: idea.startupCost, monthlyOverhead: idea.monthlyOverhead, revenueLow: idea.revenueLow, revenueHigh: idea.revenueHigh, profitLow: idea.profitLow, profitHigh: idea.profitHigh, margin: idea.margin, automation: idea.automation, ownerHours: idea.ownerHours, recurring: idea.subScores.recurring, competition: idea.subScores.competition, leverage: idea.subScores.leverage, scalability: idea.subScores.scalability, risks: idea.risk, features: idea.features })}`;
  const { data } = await callAiJson([{ role: 'system', content: ADVISOR_PRINCIPLES }, { role: 'user', content: prompt }], { maxTokens: 3200, temperature: 0.5, userId, feature: 'optimization', signal });
  const rawChanges = Array.isArray(data?.changes) ? data.changes.slice(0, 7) : [];
  if (rawChanges.length === 0) throw new Error('AI returned no optimization changes.');
  const changes: OptimizationChange[] = rawChanges.map((r: any, i: number) => {
    const a = r?.apply ?? {};
    const clampDelta = (v: any, min: number, max: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : 0; };
    return {
      id: `ai-change-${i + 1}`,
      area: String(r?.area ?? 'Improvement').slice(0, 60),
      title: String(r?.title ?? 'Model improvement').slice(0, 140),
      before: String(r?.before ?? '').slice(0, 400),
      after: String(r?.after ?? '').slice(0, 400),
      costSavings: String(r?.costSavings ?? 'Not quantified').slice(0, 160),
      revenueImpact: String(r?.revenueImpact ?? 'Not quantified').slice(0, 200),
      profitImpact: String(r?.profitImpact ?? 'Not quantified').slice(0, 200),
      timeSavings: String(r?.timeSavings ?? 'Not quantified').slice(0, 160),
      requirements: Array.isArray(r?.requirements) ? r.requirements.map((x: any) => String(x).slice(0, 220)).slice(0, 6) : [],
      tradeoffs: Array.isArray(r?.tradeoffs) ? r.tradeoffs.map((x: any) => String(x).slice(0, 220)).slice(0, 5) : [],
      risks: Array.isArray(r?.risks) ? r.risks.map((x: any) => String(x).slice(0, 220)).slice(0, 5) : [],
      apply: {
        startupCostDeltaPct: clampDelta(a.startupCostDeltaPct, -30, 0),
        overheadDeltaPct: clampDelta(a.overheadDeltaPct, -30, 10),
        priceDeltaPct: clampDelta(a.priceDeltaPct, 0, 20),
        automationDelta: clampDelta(a.automationDelta, 0, 12),
        ownerHoursDeltaPct: clampDelta(a.ownerHoursDeltaPct, -30, 10),
        recurringDelta: clampDelta(a.recurringDelta, 0, 12),
        churnDeltaPct: clampDelta(a.churnDeltaPct, -2, 1),
      },
    };
  });
  return {
    source: 'ai',
    summary: String(data?.summary ?? 'AI optimization review.').slice(0, 800),
    changes,
    caveats: Array.isArray(data?.caveats) ? data.caveats.map((x: any) => String(x).slice(0, 300)).slice(0, 6) : ['AI estimates are assumptions. Validate with real quotes, customers and pilot results.'],
  };
}

export function applyOptimization(idea: Idea, changes: OptimizationChange[], ownerId: string): Idea {
  let startupPct = 0, overheadPct = 0, pricePct = 0, automationDelta = 0, ownerPct = 0, recurringDelta = 0, churnDelta = 0;
  for (const c of changes) {
    startupPct += Number(c.apply?.startupCostDeltaPct) || 0;
    overheadPct += Number(c.apply?.overheadDeltaPct) || 0;
    pricePct += Number(c.apply?.priceDeltaPct) || 0;
    automationDelta += Number(c.apply?.automationDelta) || 0;
    ownerPct += Number(c.apply?.ownerHoursDeltaPct) || 0;
    recurringDelta += Number(c.apply?.recurringDelta) || 0;
    churnDelta += Number(c.apply?.churnDeltaPct) || 0;
  }
  const startupCost = Math.max(0, Math.round(idea.startupCost * clamp(1 + startupPct / 100, 0.4, 2)));
  const monthlyOverhead = Math.max(0, Math.round(idea.monthlyOverhead * clamp(1 + overheadPct / 100, 0.4, 1.5)));
  const priceFactor = idea.subScores.recurring >= 70 && idea.price > 0 ? clamp(1 + pricePct / 100, 0.7, 1.5) : 1;
  const revenueLow = Math.round(idea.revenueLow * priceFactor);
  const revenueHigh = Math.round(idea.revenueHigh * priceFactor);
  const overheadGain = idea.monthlyOverhead - monthlyOverhead;
  const profitLow = Math.max(0, Math.min(Math.round(revenueLow * 0.92), Math.round(idea.profitLow * priceFactor + overheadGain * 0.8)));
  const profitHigh = Math.max(profitLow, Math.min(Math.round(revenueHigh * 0.92), Math.round(idea.profitHigh * priceFactor + overheadGain * 0.8)));
  const automation = clamp(Math.round(idea.automation + automationDelta));
  const ownerHours = Math.max(1, Math.round(idea.ownerHours * clamp(1 + ownerPct / 100, 0.4, 1.5) * 10) / 10);
  const base = makeSeedIdea({ ...(idea as any), id: idea.id, name: `${idea.name} — Optimized`, startupCost, monthlyOverhead, revenueLow, revenueHigh, profitLow, profitHigh, automation, ownerHours, recurring: clamp(idea.subScores.recurring + recurringDelta), customers: idea.financeDefaults.customers, salesVolume: idea.financeDefaults.salesVolume });
  const d = { ...idea.financeDefaults };
  d.startupInvestment = startupCost;
  d.fixedExpenses = Math.round(monthlyOverhead * 0.35);
  d.advertising = Math.round(monthlyOverhead * 0.15);
  d.softwareExpenses = Math.round(monthlyOverhead * 0.35);
  d.aiExpenses = Math.round(monthlyOverhead * 0.15);
  if (d.price > 0) { d.price = Math.round(d.price * priceFactor); d.recurringMonthlyRevenue = Math.round(d.customers * d.price); }
  d.churnRatePct = clamp(d.churnRatePct + churnDelta, 0, 40);
  const t = new Date().toISOString();
  return {
    ...idea,
    ...base,
    id: `opt-${crypto.randomUUID()}`,
    ownerId,
    name: `${idea.name} — Optimized`,
    source: 'optimized',
    parentId: idea.id,
    price: Math.round(idea.price * priceFactor),
    priceLabel: priceFactor !== 1 && idea.price > 0 ? `$${Math.round(idea.price * priceFactor).toLocaleString()}/mo (optimized)` : idea.priceLabel,
    financeDefaults: d,
    optimizationNotes: changes.map((c) => `${c.title}: ${c.after}`),
    createdAt: t,
    updatedAt: t,
  };
}
