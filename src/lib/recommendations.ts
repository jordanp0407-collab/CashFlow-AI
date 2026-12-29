import type { Idea, Weights } from '../types';
import { scoreIdea } from './scoring';

export interface PersonalizedRecommendation {
  key: string;
  label: string;
  idea: Idea;
  match: number;
  reason: string;
}

const SKILL_RANK: Record<string, number> = { 'No experience required': 0, Beginner: 1, Intermediate: 2, Advanced: 3 };
const RISK_RANK: Record<string, number> = { Low: 0, Moderate: 1, High: 2 };

export function preferenceFit(idea: Idea, prefs: any): { fit: number; notes: string[] } {
  let fit = 0;
  let max = 0;
  const notes: string[] = [];
  const add = (points: number, weight: number, note: string) => { fit += points * weight; max += 100 * weight; if (note) notes.push(note); };
  if (prefs.budgetMax) {
    const p = idea.startupCost <= prefs.budgetMax ? 100 : Math.max(0, 100 - ((idea.startupCost - prefs.budgetMax) / Math.max(1, prefs.budgetMax)) * 100);
    add(p, 3, idea.startupCost <= prefs.budgetMax ? `Startup cost $${idea.startupCost.toLocaleString()} fits your $${Number(prefs.budgetMax).toLocaleString()} budget.` : `Startup cost is above your budget.`);
  }
  if (prefs.overheadMax) {
    const p = idea.monthlyOverhead <= prefs.overheadMax ? 100 : Math.max(0, 100 - ((idea.monthlyOverhead - prefs.overheadMax) / Math.max(1, prefs.overheadMax)) * 100);
    add(p, 2, idea.monthlyOverhead <= prefs.overheadMax ? `Monthly overhead $${idea.monthlyOverhead.toLocaleString()} is within your target.` : `Monthly overhead is above your target.`);
  }
  if (prefs.profitTarget) {
    const p = idea.profitHigh >= prefs.profitTarget ? 100 : Math.max(0, (idea.profitHigh / prefs.profitTarget) * 80);
    add(p, 3, idea.profitHigh >= prefs.profitTarget ? `Modeled profit range reaches your $${Number(prefs.profitTarget).toLocaleString()} target at the high end.` : `Modeled profit range is below your target.`);
  }
  if (prefs.hoursMax) {
    const p = idea.ownerHours <= prefs.hoursMax ? 100 : Math.max(0, 100 - ((idea.ownerHours - prefs.hoursMax) / Math.max(1, prefs.hoursMax)) * 100);
    add(p, 2, idea.ownerHours <= prefs.hoursMax ? `Estimated owner time (${idea.ownerHours} hrs/week) fits your availability.` : `Estimated owner time is above your target.`);
  }
  if (prefs.recurringPriority === 'High') add(idea.subScores.recurring, 2, idea.subScores.recurring >= 85 ? 'Strong recurring revenue design.' : 'Recurring revenue is weaker than your stated priority.');
  if (prefs.automationPreference === 'High') add(idea.automation, 2, idea.automation >= 80 ? 'High automation potential.' : 'Automation is below your stated preference.');
  if (prefs.delegationPreference === 'High') add(idea.subScores.leverage, 1, '');
  if (Array.isArray(prefs.businessTypes) && prefs.businessTypes.length > 0) {
    const matched = idea.businessTypes.filter((t) => prefs.businessTypes.includes(t));
    if (idea.category === 'AI-Powered' && prefs.businessTypes.includes('AI-Powered')) matched.push('AI-Powered');
    add(matched.length > 0 ? 100 : 0, 2, matched.length > 0 ? `Matches your preferred business types (${[...new Set(matched)].slice(0, 2).join(', ')}).` : 'Outside your preferred business types.');
  }
  if (prefs.riskTolerance) {
    const allowed = prefs.riskTolerance === 'Low' ? 0 : prefs.riskTolerance === 'Moderate' ? 1 : 2;
    add(RISK_RANK[idea.risk] <= allowed ? 100 : 20, 1, RISK_RANK[idea.risk] <= allowed ? `${idea.risk} risk fits your ${String(prefs.riskTolerance).toLowerCase()} tolerance.` : `Risk is higher than your stated tolerance.`);
  }
  if (prefs.skills) {
    const rank = SKILL_RANK[prefs.skills] ?? 2;
    add((SKILL_RANK[idea.skill] ?? 2) <= rank ? 100 : 40, 1, '');
  }
  return { fit: max > 0 ? Math.round((fit / max) * 100) : 50, notes };
}

export function buildRecommendations(ideas: Idea[], prefs: any, dismissed: { ideaId: string; recKey: string }[], weights?: Weights): PersonalizedRecommendation[] {
  if (ideas.length === 0) return [];
  const blocked = new Set(dismissed.map((d) => `${d.recKey}:${d.ideaId}`));
  const score = (i: Idea) => scoreIdea(i, weights);
  const definitions: { key: string; label: string; metric: (i: Idea) => number; reason: (i: Idea) => string }[] = [
    { key: 'overall', label: 'Best Overall Match', metric: (i) => score(i) * 0.65 + preferenceFit(i, prefs).fit * 0.35, reason: (i) => { const p = preferenceFit(i, prefs); return `Opportunity score ${score(i)}/100 and ${p.fit}% preference fit. ${p.notes.slice(0, 2).join(' ')}`; } },
    { key: 'low-cost', label: 'Best Low-Cost Business', metric: (i) => 100 - Math.min(100, (i.startupCost / 5000) * 100) + score(i) * 0.25, reason: (i) => `Startup cost is $${i.startupCost.toLocaleString()} with an overall score of ${score(i)}/100.` },
    { key: 'automated', label: 'Best Automated Business', metric: (i) => i.subScores.automation * 0.7 + i.subScores.leverage * 0.3, reason: (i) => `Automation potential ${i.automation}/100 and human leverage ${i.subScores.leverage}/100. Estimated owner time is ${i.ownerHours} hours/week after establishment.` },
    { key: 'recurring', label: 'Best Recurring Revenue Business', metric: (i) => i.subScores.recurring * 0.75 + score(i) * 0.25, reason: (i) => `Recurring revenue score ${i.subScores.recurring}/100. Billing model: ${i.billingFrequency.toLowerCase()}.` },
    { key: 'leverage', label: 'Best Human Leverage Business', metric: (i) => i.subScores.leverage * 0.75 + i.subScores.scalability * 0.25, reason: (i) => `Human leverage potential ${i.subScores.leverage}/100. The delivery model can be documented and delegated, though hiring adds labor cost.` },
    { key: 'scalable', label: 'Best Scalable Business', metric: (i) => i.subScores.scalability * 0.7 + score(i) * 0.3, reason: (i) => `Scalability ${i.subScores.scalability}/100 and modeled margin ${i.margin}%. Growth still depends on demand and delivery quality.` },
    { key: 'beginner', label: 'Best Beginner Business', metric: (i) => 100 - (SKILL_RANK[i.skill] ?? 2) * 25 + (i.startupCost <= 1000 ? 25 : 0) + i.automation * 0.2, reason: (i) => `Skill level: ${i.skill}. Startup cost $${i.startupCost.toLocaleString()} and automation potential ${i.automation}/100.` },
    { key: 'margin', label: 'Best High-Margin Business', metric: (i) => i.margin * 0.7 + score(i) * 0.3, reason: (i) => `Estimated profit margin ${i.margin}% at the midpoint of the modeled ranges, before owner pay and tax.` },
    { key: 'fast-launch', label: 'Best Fast-Launch Business', metric: (i) => 100 - Math.min(100, i.launchDays * 2) + i.subScores.launch * 0.4, reason: (i) => `Estimated launch time ${i.launchDays} days, with a launch score of ${i.subScores.launch}/100.` },
    { key: 'long-term', label: 'Best Long-Term Business', metric: (i) => i.subScores.sustainability * 0.6 + i.subScores.recurring * 0.2 + i.subScores.competition * 0.2, reason: (i) => `Sustainability score ${i.subScores.sustainability}/100, recurring potential ${i.subScores.recurring}/100 and competitive advantage ${i.subScores.competition}/100.` },
  ];
  const out: PersonalizedRecommendation[] = [];
  for (const d of definitions) {
    const candidates = ideas.filter((i) => !blocked.has(`${d.key}:${i.id}`));
    if (candidates.length === 0) continue;
    const best = [...candidates].sort((a, b) => d.metric(b) - d.metric(a) || score(b) - score(a))[0];
    out.push({ key: d.key, label: d.label, idea: best, match: Math.max(0, Math.min(100, Math.round(d.metric(best)))), reason: d.reason(best) });
  }
  return out;
}
