import type { Idea } from '../src/types';
import { scoreIdea } from '../src/lib/scoring';
import { callAiJson } from './ai-core';
import { ADVISOR_PRINCIPLES } from './prompts';

export interface ComparePriorities { profit: number; cost: number; automation: number; recurring: number; scalability: number; owner: number; risk: number; beginner: number }

export const DEFAULT_PRIORITIES: ComparePriorities = { profit: 5, cost: 4, automation: 4, recurring: 4, scalability: 3, owner: 4, risk: 3, beginner: 2 };

export interface CompareSummary {
  source: 'ai' | 'rule-based';
  note: string;
  weightedRanking: { ideaId: string; name: string; score: number }[];
  picks: Record<string, { ideaId: string; name: string; reason: string }>;
}

const RISK_RANK: Record<string, number> = { Low: 0, Moderate: 1, High: 2 };
const SKILL_RANK: Record<string, number> = { 'No experience required': 0, Beginner: 1, Intermediate: 2, Advanced: 3 };

export function priorityScore(idea: Idea, p: ComparePriorities): number {
  const norm = (value: number, min: number, max: number) => (max === min ? 50 : ((value - min) / (max - min)) * 100);
  const parts: Record<keyof ComparePriorities, number> = {
    profit: norm((idea.profitLow + idea.profitHigh) / 2, 500, 12000),
    cost: 100 - norm(idea.startupCost, 0, 5000),
    automation: idea.subScores.automation,
    recurring: idea.subScores.recurring,
    scalability: idea.subScores.scalability,
    owner: 100 - norm(idea.ownerHours, 1, 25),
    risk: idea.risk === 'Low' ? 100 : idea.risk === 'Moderate' ? 55 : 20,
    beginner: 100 - SKILL_RANK[idea.skill] * 25,
  };
  let total = 0, weight = 0;
  for (const key of Object.keys(parts) as (keyof ComparePriorities)[]) {
    const w = Math.max(0, Number(p[key]) || 0);
    total += parts[key] * w;
    weight += w;
  }
  return weight > 0 ? Math.round(total / weight) : 0;
}

export function ruleBasedCompare(ideas: Idea[], priorities: ComparePriorities): CompareSummary {
  const pick = (fn: (i: Idea) => number) => [...ideas].sort((a, b) => fn(b) - fn(a))[0];
  const best = (key: string, fn: (i: Idea) => number, reason: (i: Idea) => string) => {
    const i = pick(fn);
    return [key, { ideaId: i.id, name: i.name, reason: reason(i) }] as const;
  };
  const picks = Object.fromEntries([
    best('bestOverall', (i) => priorityScore(i, priorities), (i) => `Highest weighted match (${priorityScore(i, priorities)}/100) for your current priorities.`),
    best('lowestCost', (i) => -i.startupCost, (i) => `Lowest modeled startup cost at $${i.startupCost.toLocaleString()}.`),
    best('highestProfit', (i) => i.profitLow + i.profitHigh, (i) => `Highest modeled monthly profit range: $${i.profitLow.toLocaleString()}–$${i.profitHigh.toLocaleString()}.`),
    best('bestRecurring', (i) => i.subScores.recurring * 1000 + i.profitHigh, (i) => `Recurring revenue score ${i.subScores.recurring}/100 with ${i.billingFrequency.toLowerCase()}.`),
    best('bestAutomation', (i) => i.subScores.automation * 1000 + i.subScores.leverage, (i) => `Automation score ${i.subScores.automation}/100 and human leverage ${i.subScores.leverage}/100.`),
    best('bestScalability', (i) => i.subScores.scalability * 1000 + i.margin, (i) => `Scalability score ${i.subScores.scalability}/100 at a modeled ${i.margin}% margin.`),
    best('lowestOwner', (i) => -i.ownerHours * 1000 - RISK_RANK[i.risk] + i.automation, (i) => `Lowest modeled owner commitment: about ${i.ownerHours} hours per week after establishment.`),
    best('lowestRisk', (i) => -RISK_RANK[i.risk] * 100000 + i.subScores.sustainability * 100 + i.subScores.automation, (i) => `${i.risk} risk label with a sustainability score of ${i.subScores.sustainability}/100.`),
    best('bestBeginner', (i) => -SKILL_RANK[i.skill] * 100000 + i.subScores.automation * 100 + (i.startupCost <= 1000 ? 5000 : 0), (i) => `${i.skill} skill level, ${i.automation}/100 automation and $${i.startupCost.toLocaleString()} startup cost.`),
  ]);
  const ranked = [...ideas].sort((a, b) => priorityScore(b, priorities) - priorityScore(a, priorities));
  return {
    source: 'rule-based',
    note: 'Rule-based comparison from stored metrics and your priority weights. AI summary is not configured or was not used.',
    weightedRanking: ranked.map((i) => ({ ideaId: i.id, name: i.name, score: priorityScore(i, priorities) })),
    picks,
  };
}

const PICK_KEYS: { key: string; label: string }[] = [
  { key: 'bestOverall', label: 'Best overall opportunity' },
  { key: 'lowestCost', label: 'Lowest-cost opportunity' },
  { key: 'highestProfit', label: 'Highest profit potential' },
  { key: 'bestRecurring', label: 'Best recurring revenue model' },
  { key: 'bestAutomation', label: 'Best automation potential' },
  { key: 'bestScalability', label: 'Best scalability' },
  { key: 'lowestOwner', label: 'Lowest owner involvement' },
  { key: 'lowestRisk', label: 'Lowest risk' },
  { key: 'bestBeginner', label: 'Best for beginners' },
];

export async function compareSummaries(userId: string, ideas: Idea[], priorities: ComparePriorities, forceRuleBased: boolean, signal?: AbortSignal): Promise<CompareSummary> {
  const rule = ruleBasedCompare(ideas, priorities);
  if (forceRuleBased) return rule;
  const { aiConfig } = await import('./ai-core');
  if (!aiConfig().configured) return rule;
  const payload = ideas.map((i) => ({ id: i.id, name: i.name, startupCost: i.startupCost, overhead: i.monthlyOverhead, revenue: [i.revenueLow, i.revenueHigh], profit: [i.profitLow, i.profitHigh], margin: i.margin, subScores: i.subScores, ownerHours: i.ownerHours, risk: i.risk, skill: i.skill, launchDays: i.launchDays, recurring: i.subScores.recurring, automation: i.automation, description: i.description }));
  const prompt = `Compare these ${ideas.length} business opportunities for the user.
Priorities (0–10 importance): ${JSON.stringify(priorities)}.
Businesses: ${JSON.stringify(payload)}
Return ONLY JSON:
{"note":"2-sentence summary of the trade-offs","picks":{"bestOverall":{"ideaId":"...","reason":"..."},"lowestCost":{...},"highestProfit":{...},"bestRecurring":{...},"bestAutomation":{...},"bestScalability":{...},"lowestOwner":{...},"lowestRisk":{...},"bestBeginner":{...}}}
Every ideaId MUST be one of the provided ids. Pick the best idea for each category from the provided data. Reasons must cite numbers from the data. Label demand and profit as estimates. Never guarantee results.`;
  const { data } = await callAiJson([{ role: 'system', content: ADVISOR_PRINCIPLES }, { role: 'user', content: prompt }], { maxTokens: 2200, temperature: 0.3, userId, feature: 'comparison', signal });
  const ids = new Set(ideas.map((i) => i.id));
  const picks: CompareSummary['picks'] = { ...rule.picks };
  for (const { key } of PICK_KEYS) {
    const item = data?.picks?.[key];
    if (item && ids.has(item.ideaId) && typeof item.reason === 'string' && item.reason.trim()) {
      const idea = ideas.find((i) => i.id === item.ideaId)!;
      picks[key] = { ideaId: idea.id, name: idea.name, reason: item.reason.slice(0, 500) };
    }
  }
  return { source: 'ai', note: String(data?.note ?? rule.note).slice(0, 700), weightedRanking: rule.weightedRanking, picks };
}
