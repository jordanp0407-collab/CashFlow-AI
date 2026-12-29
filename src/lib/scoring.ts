import type { Idea, Risk, SubScores, WeightKey, Weights } from '../types';

export const DEFAULT_WEIGHTS: Weights = {
  profit: 15,
  startup: 10,
  overhead: 10,
  automation: 15,
  leverage: 10,
  scalability: 10,
  recurring: 10,
  demand: 5,
  competition: 5,
  launch: 5,
  sustainability: 5,
};

export const WEIGHT_LABELS: { key: WeightKey; label: string; hint: string }[] = [
  { key: 'profit', label: 'Monthly Profit Potential', hint: 'Ability to produce meaningful monthly profit at a realistic customer count.' },
  { key: 'startup', label: 'Low Startup Cost', hint: 'How little cash is needed to launch and reach first delivery.' },
  { key: 'overhead', label: 'Low Monthly Overhead', hint: 'Fixed monthly cost before variable delivery costs.' },
  { key: 'automation', label: 'AI Automation Potential', hint: 'Share of work that can be handled by software and AI.' },
  { key: 'leverage', label: 'Human Leverage Potential', hint: 'How easily work can be delegated and managed with checklists.' },
  { key: 'scalability', label: 'Scalability', hint: 'Ability to add customers without adding the same share of cost.' },
  { key: 'recurring', label: 'Recurring Revenue Potential', hint: 'How naturally revenue repeats every month.' },
  { key: 'demand', label: 'Market Demand', hint: 'Strength of the underlying customer need. This is an estimate, not measured data.' },
  { key: 'competition', label: 'Competitive Advantage', hint: 'Room to differentiate against existing providers.' },
  { key: 'launch', label: 'Speed to Launch', hint: 'How quickly the first paid delivery can happen.' },
  { key: 'sustainability', label: 'Business Sustainability', hint: 'Likely durability of the model over several years.' },
];

export const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));

export function profitScoreFrom(profitMid: number): number {
  return clamp(Math.round(20 + 80 * Math.sqrt(Math.max(0, profitMid) / 20000)));
}

export function startupScoreFrom(cost: number): number {
  return clamp(Math.round(100 - 18 * Math.log10(1 + Math.max(0, cost) / 50)));
}

export function overheadScoreFrom(cost: number): number {
  return clamp(Math.round(100 - 22 * Math.log10(1 + Math.max(0, cost) / 25)));
}

export function scoreIdea(idea: Pick<Idea, 'subScores'>, weights: Weights = DEFAULT_WEIGHTS): number {
  let total = 0;
  let weightTotal = 0;
  for (const { key } of WEIGHT_LABELS) {
    const w = Math.max(0, Number(weights[key]) || 0);
    total += clamp(idea.subScores[key]) * w;
    weightTotal += w;
  }
  return weightTotal > 0 ? Math.round(total / weightTotal) : 0;
}

export function scoreLabel(score: number): { label: string; tone: 'emerald' | 'blue' | 'amber' | 'red' } {
  if (score >= 95) return { label: 'Exceptional Opportunity', tone: 'emerald' };
  if (score >= 85) return { label: 'Excellent Opportunity', tone: 'emerald' };
  if (score >= 75) return { label: 'Strong Opportunity', tone: 'emerald' };
  if (score >= 65) return { label: 'Promising Opportunity', tone: 'blue' };
  if (score >= 50) return { label: 'Moderate Opportunity', tone: 'amber' };
  return { label: 'Low Priority', tone: 'red' };
}

export function automationLevel(score: number): string {
  if (score <= 25) return 'Fully manual';
  if (score <= 45) return 'Low automation';
  if (score <= 65) return 'Moderate automation';
  if (score <= 80) return 'High automation';
  if (score <= 92) return 'Mostly automated';
  return 'Near-passive operations';
}

export function ownerTimeBucket(hours: number): string {
  if (hours < 1) return 'Under 1 hour per week';
  if (hours <= 5) return '1–5 hours per week';
  if (hours <= 10) return '5–10 hours per week';
  if (hours <= 20) return '10–20 hours per week';
  if (hours <= 40) return '20–40 hours per week';
  return '40+ hours per week';
}

export function launchBucket(days: number): string {
  if (days <= 1) return 'Same day';
  if (days <= 3) return '1–3 days';
  if (days <= 7) return '1 week';
  if (days <= 14) return '2 weeks';
  if (days <= 30) return '30 days';
  if (days <= 60) return '60 days';
  return '90 days';
}

export function riskTone(risk: string): 'emerald' | 'amber' | 'red' {
  return risk === 'Low' ? 'emerald' : risk === 'Moderate' ? 'amber' : 'red';
}

export function toneForScore(score: number): 'emerald' | 'amber' | 'red' {
  if (score >= 70) return 'emerald';
  if (score >= 45) return 'amber';
  return 'red';
}

/** Builds a transparent, deterministic explanation of a score. Inputs are estimates, not verified facts. */
export function explainScore(idea: Idea, weights: Weights = DEFAULT_WEIGHTS) {
  const overall = scoreIdea(idea, weights);
  const weightTotal = WEIGHT_LABELS.reduce((sum, w) => sum + Math.max(0, Number(weights[w.key]) || 0), 0);
  const rows = WEIGHT_LABELS.map((w) => {
    const weight = Math.max(0, Number(weights[w.key]) || 0);
    const sub = clamp(idea.subScores[w.key]);
    return { ...w, sub, weight, points: weightTotal > 0 ? (sub * weight) / weightTotal : 0, max: weightTotal > 0 ? (100 * weight) / weightTotal : 0 };
  }).sort((a, b) => b.points - a.points);
  const strengths = [...rows].sort((a, b) => b.sub - a.sub).slice(0, 3);
  const weaknesses = [...rows].sort((a, b) => a.sub - b.sub).slice(0, 3);
  const confidence = idea.source === 'ai' ? 'Low to moderate' : 'Low to moderate';
  return {
    overall,
    classification: scoreLabel(overall).label,
    rows,
    weightTotal,
    weightsNormalized: Math.abs(weightTotal - 100) > 0.01,
    why: `The score is the weighted average of 11 category scores. ${strengths[0].label} (${strengths[0].sub}/100) adds the most strength, while ${weaknesses[0].label} (${weaknesses[0].sub}/100) holds the score back.`,
    attractive: strengths.map((s) => `${s.label}: ${s.sub}/100. ${s.hint}`),
    reducers: weaknesses.map((s) => `${s.label}: ${s.sub}/100. ${s.hint}`),
    assumptions: [
      `Startup cost is modeled at $${idea.startupCost.toLocaleString()} and monthly overhead at $${idea.monthlyOverhead.toLocaleString()}.`,
      `Monthly revenue is modeled at $${idea.revenueLow.toLocaleString()}–$${idea.revenueHigh.toLocaleString()}; monthly profit at $${idea.profitLow.toLocaleString()}–$${idea.profitHigh.toLocaleString()}.`,
      'Category scores are planning estimates built from the model inputs. They are not measured market data.',
      'Profit ranges exclude owner income tax and assume the stated delivery model works as described.',
    ],
    missing: [
      'Verified demand data for your exact city and customer segment.',
      'Quotes from real customers on willingness to pay.',
      'Actual vendor, software and contractor prices in your market.',
      'A tested customer acquisition channel and its real cost per lead.',
    ],
    improvements: improvementsFor(idea),
    confidence: `${confidence}. The model is transparent, but the inputs are assumptions. Validate demand before you spend money.`,
    evidenceNote: 'Built-in opportunity catalog = curated planning models, not verified market research. AI-generated ideas = AI estimates. Neither is a guarantee of profit.',
  };
}

export function improvementsFor(idea: Idea): string[] {
  const out: string[] = [];
  if (idea.subScores.recurring < 75) out.push('Add a monthly maintenance, reporting or support plan so customers pay every month.');
  if (idea.subScores.automation < 75) out.push('Replace manual intake, follow-up and reporting with forms, templates and automated workflows.');
  if (idea.subScores.startup > 75) out.push('Sell a paid pilot before you buy equipment or software. Use the deposit to fund setup.');
  if (idea.subScores.overhead > 75) out.push('Start with monthly tools, annual plans only after revenue, and variable contractors instead of staff.');
  if (idea.subScores.leverage < 70) out.push('Write a checklist for every repeated task, then delegate the lowest-value tasks first.');
  if (idea.subScores.competition < 65) out.push('Narrow the niche and add a specialist guarantee, faster turnaround or done-for-you onboarding.');
  if (idea.ownerHours > 10) out.push('Set a target to cut owner hours below 10 per week by month six through SOPs and delegation.');
  if (out.length === 0) out.push('Keep overhead variable and test a higher-priced premium tier with your first five customers.');
  return out;
}

export function scoreToneClass(tone: string): string {
  return tone === 'emerald' || tone === 'blue' ? `tone-${tone}` : `tone-${tone}`;
}

export const SORT_OPTIONS: { key: string; label: string; compare: (a: Idea, b: Idea, weights?: Weights) => number }[] = [
  { key: 'score', label: 'Highest overall score', compare: (a, b, w) => scoreIdea(b, w) - scoreIdea(a, w) },
  { key: 'profit', label: 'Highest profit potential', compare: (a, b) => (b.profitLow + b.profitHigh) - (a.profitLow + a.profitHigh) },
  { key: 'startup', label: 'Lowest startup cost', compare: (a, b) => a.startupCost - b.startupCost },
  { key: 'overhead', label: 'Lowest monthly overhead', compare: (a, b) => a.monthlyOverhead - b.monthlyOverhead },
  { key: 'automation', label: 'Highest automation potential', compare: (a, b) => b.subScores.automation - a.subScores.automation },
  { key: 'scalability', label: 'Highest scalability', compare: (a, b) => b.subScores.scalability - a.subScores.scalability },
  { key: 'recurring', label: 'Highest recurring revenue potential', compare: (a, b) => b.subScores.recurring - a.subScores.recurring },
  { key: 'launch', label: 'Fastest launch', compare: (a, b) => a.launchDays - b.launchDays },
  { key: 'ownerHours', label: 'Lowest owner involvement', compare: (a, b) => a.ownerHours - b.ownerHours },
  { key: 'margin', label: 'Highest estimated profit margin', compare: (a, b) => b.margin - a.margin },
  { key: 'risk', label: 'Lowest risk', compare: (a, b) => riskRank(a.risk) - riskRank(b.risk) },
];

function riskRank(r: Risk) {
  return r === 'Low' ? 0 : r === 'Moderate' ? 1 : 2;
}

export function sortIdeas(ideas: Idea[], key: string, weights?: Weights): Idea[] {
  const option = SORT_OPTIONS.find((o) => o.key === key) ?? SORT_OPTIONS[0];
  return [...ideas].sort((a, b) => option.compare(a, b, weights) || a.name.localeCompare(b.name));
}
