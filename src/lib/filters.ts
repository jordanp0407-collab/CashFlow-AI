import type { Idea, Weights } from '../types';
import { automationLevel, launchBucket, ownerTimeBucket, scoreIdea } from './scoring';

export const FEATURE_FILTERS: { key: string; label: string }[] = [
  { key: 'recurring', label: 'Recurring revenue' },
  { key: 'high-margin', label: 'High profit margins' },
  { key: 'low-competition', label: 'Low competition' },
  { key: 'low-overhead', label: 'Low overhead' },
  { key: 'year-round', label: 'Year-round demand' },
  { key: 'remote', label: 'Remote operation' },
  { key: 'no-inventory', label: 'No inventory' },
  { key: 'no-location', label: 'No physical location required' },
  { key: 'no-employees', label: 'No employees required initially' },
  { key: 'ai-automation', label: 'AI automation potential' },
  { key: 'outsourcing', label: 'Outsourcing potential' },
  { key: 'subscription', label: 'Subscription revenue' },
  { key: 'b2b', label: 'B2B' },
  { key: 'b2c', label: 'B2C' },
  { key: 'scalable', label: 'Scalability' },
  { key: 'low-maintenance', label: 'Low maintenance' },
  { key: 'low-cac', label: 'Low customer acquisition costs' },
  { key: 'fast-roi', label: 'Fast return on startup investment' },
  { key: 'no-license', label: 'No specialized license required' },
  { key: 'no-shipping', label: 'No shipping required' },
];

export const BUDGET_OPTIONS = [
  { key: 'any', label: 'Any budget', min: 0, max: null as number | null },
  { key: '0-100', label: '$0–$100', min: 0, max: 100 },
  { key: '100-500', label: '$100–$500', min: 100, max: 500 },
  { key: '500-1000', label: '$500–$1,000', min: 500, max: 1000 },
  { key: '1000-2500', label: '$1,000–$2,500', min: 1000, max: 2500 },
  { key: '2500-5000', label: '$2,500–$5,000', min: 2500, max: 5000 },
  { key: '5000-10000', label: '$5,000–$10,000', min: 5000, max: 10000 },
  { key: '10000+', label: '$10,000+', min: 10000, max: null },
  { key: 'custom', label: 'Custom budget', min: 0, max: null },
];
export const OVERHEAD_OPTIONS = [
  { key: 'any', label: 'Any overhead', max: null as number | null },
  { key: '50', label: 'Under $50', max: 50 },
  { key: '100', label: 'Under $100', max: 100 },
  { key: '250', label: 'Under $250', max: 250 },
  { key: '500', label: 'Under $500', max: 500 },
  { key: '1000', label: 'Under $1,000', max: 1000 },
  { key: '2500', label: 'Under $2,500', max: 2500 },
  { key: 'custom', label: 'Custom amount', max: null },
];
export const REVENUE_OPTIONS = ['1000', '3000', '5000', '10000', '20000', '50000', '100000'];
export const PROFIT_OPTIONS = ['1000', '5000', '10000', '25000', '50000', '100000'];
export const BUSINESS_TYPE_OPTIONS = ['All business types', 'AI-Powered', 'Online', 'Local', 'Brick and mortar', 'Mobile service', 'Digital products', 'SaaS', 'Subscription business', 'Agency', 'E-commerce', 'Service-based', 'Marketplace', 'Lead generation', 'Affiliate marketing', 'Educational products', 'Membership business', 'Licensing', 'Hybrid business'];
export const AUTOMATION_OPTIONS = ['Any automation', 'Fully manual', 'Low automation', 'Moderate automation', 'High automation', 'Mostly automated', 'Near-passive operations'];
export const OWNER_HOURS_OPTIONS = [
  { key: 'any', label: 'Any owner time', max: null as number | null },
  { key: 'under1', label: 'Under 1 hour per week', max: 0.99 },
  { key: '1-5', label: '1–5 hours per week', max: 5 },
  { key: '5-10', label: '5–10 hours per week', max: 10 },
  { key: '10-20', label: '10–20 hours per week', max: 20 },
  { key: '20-40', label: '20–40 hours per week', max: 40 },
  { key: 'custom', label: 'Custom hours', max: null },
];
export const RISK_OPTIONS = ['Any risk', 'Low', 'Moderate', 'High'];
export const SKILL_OPTIONS = ['Any skill level', 'No experience required', 'Beginner', 'Intermediate', 'Advanced'];
export const LAUNCH_OPTIONS = [
  { key: 'any', label: 'Any launch time', max: null as number | null },
  { key: 'same-day', label: 'Same day', max: 1 },
  { key: '1-3', label: '1–3 days', max: 3 },
  { key: '1-week', label: '1 week', max: 7 },
  { key: '2-weeks', label: '2 weeks', max: 14 },
  { key: '30-days', label: '30 days', max: 30 },
  { key: '60-days', label: '60 days', max: 60 },
  { key: '90-days', label: '90 days', max: 90 },
];

export interface FilterState {
  query: string;
  budgetKey: string;
  budgetMin: number;
  budgetMax: number | null;
  overheadKey: string;
  overheadCustom: number;
  revenueTarget: string;
  revenueCustom: number;
  profitTarget: string;
  profitCustom: number;
  businessType: string;
  automationLevel: string;
  ownerHoursKey: string;
  ownerHoursCustom: number;
  risk: string;
  skill: string;
  launchKey: string;
  features: string[];
  sort: string;
}

export const DEFAULT_FILTERS: FilterState = {
  query: '',
  budgetKey: 'any',
  budgetMin: 0,
  budgetMax: null,
  overheadKey: 'any',
  overheadCustom: 250,
  revenueTarget: '',
  revenueCustom: 10000,
  profitTarget: '',
  profitCustom: 5000,
  businessType: 'All business types',
  automationLevel: 'Any automation',
  ownerHoursKey: 'any',
  ownerHoursCustom: 10,
  risk: 'Any risk',
  skill: 'Any skill level',
  launchKey: 'any',
  features: [],
  sort: 'score',
};

const SKILL_RANK: Record<string, number> = { 'No experience required': 0, Beginner: 1, Intermediate: 2, Advanced: 3 };
const STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'want', 'need', 'find', 'show', 'give', 'me', 'my', 'a', 'an', 'to', 'of', 'in', 'on', 'or', 'is', 'are', 'be', 'can', 'i', 'we', 'you', 'it', 'as', 'at', 'by', 'under', 'less', 'than', 'about', 'please', 'business', 'businesses', 'idea', 'ideas', 'opportunity', 'opportunities']);

/** Extracts simple budget phrases from natural language. Returns cleaned query text and any detected numeric bounds. */
export function parseNaturalLanguage(text: string): { cleaned: string; startupMax?: number; overheadMax?: number; profitMin?: number; revenueMin?: number } {
  let cleaned = text;
  let startupMax: number | undefined;
  let overheadMax: number | undefined;
  let profitMin: number | undefined;
  let revenueMin: number | undefined;
  const money = (s: string) => Number(s.replace(/[$,]/g, ''));
  const pattern = /(under|below|less than|max(?:imum)?|up to)\s*\$?\s*([\d,]+(?:\.\d+)?)(?:\s*(k))?/gi;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text)) !== null) {
    let amount = money(m[2]);
    if (m[3]) amount *= 1000;
    const before = text.slice(Math.max(0, (m.index ?? 0) - 45), m.index ?? 0).toLowerCase();
    if (/overhead|expense|operating|monthly cost|bills/.test(before)) overheadMax = amount;
    else if (/start|startup|budget|invest|launch/.test(before) || /budget|startup|start with|start for/.test(text.toLowerCase())) startupMax = amount;
    else if (/profit|income|net/.test(before)) profitMin = amount;
    else if (/revenue|sales|turnover/.test(before)) revenueMin = amount;
    cleaned = cleaned.replace(m[0], ' ');
  }
  return { cleaned, startupMax, overheadMax, profitMin, revenueMin };
}

export function filterIdeas(ideas: Idea[], rawFilters: FilterState, weights?: Weights): Idea[] {
  const f = rawFilters;
  const nl = parseNaturalLanguage(f.query || '');
  const budget = BUDGET_OPTIONS.find((b) => b.key === f.budgetKey) ?? BUDGET_OPTIONS[0];
  const overhead = OVERHEAD_OPTIONS.find((o) => o.key === f.overheadKey) ?? OVERHEAD_OPTIONS[0];
  const ownerTime = OWNER_HOURS_OPTIONS.find((o) => o.key === f.ownerHoursKey) ?? OWNER_HOURS_OPTIONS[0];
  const launch = LAUNCH_OPTIONS.find((o) => o.key === f.launchKey) ?? LAUNCH_OPTIONS[0];
  const tokens = nl.cleaned.toLowerCase().split(/[^a-z0-9+]+/).filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  const featureLabels = new Map(FEATURE_FILTERS.map((x) => [x.key, x.label.toLowerCase()]));
  return ideas.filter((idea) => {
    if (f.budgetKey !== 'any') {
      const max = nl.startupMax ?? (f.budgetKey === 'custom' ? f.budgetMax : budget.max);
      const min = f.budgetKey === 'custom' ? f.budgetMin : budget.min;
      if (idea.startupCost < (min || 0)) return false;
      if (max !== null && max !== undefined && idea.startupCost > max) return false;
    }
    if (nl.startupMax !== undefined && f.budgetKey === 'any' && idea.startupCost > nl.startupMax) return false;
    if (f.overheadKey !== 'any' || nl.overheadMax !== undefined) {
      const max = f.overheadKey === 'custom' ? f.overheadCustom : (overhead.max ?? Infinity);
      if (idea.monthlyOverhead > Math.min(max, nl.overheadMax ?? Infinity)) return false;
    }
    const revTarget = f.revenueTarget === 'custom' ? f.revenueCustom : Number(f.revenueTarget || 0);
    if ((revTarget || 0) > 0 && idea.revenueHigh < revTarget) return false;
    if (nl.revenueMin !== undefined && idea.revenueHigh < nl.revenueMin) return false;
    const profitTarget = f.profitTarget === 'custom' ? f.profitCustom : Number(f.profitTarget || 0);
    if ((profitTarget || 0) > 0 && idea.profitHigh < profitTarget) return false;
    if (nl.profitMin !== undefined && idea.profitHigh < nl.profitMin) return false;
    if (f.businessType !== 'All business types' && f.businessType) {
      if (f.businessType === 'AI-Powered') { if (!idea.category.includes('AI-Powered') && !idea.businessTypes.includes('AI-Powered')) return false; }
      else if (!idea.businessTypes.includes(f.businessType)) return false;
    }
    if (f.automationLevel !== 'Any automation' && f.automationLevel) {
      if (automationLevel(idea.automation) !== f.automationLevel) return false;
    }
    if (f.ownerHoursKey !== 'any') {
      const max = f.ownerHoursKey === 'custom' ? f.ownerHoursCustom : (ownerTime.max ?? Infinity);
      if (idea.ownerHours > max) return false;
    }
    if (f.risk !== 'Any risk' && f.risk && idea.risk !== f.risk) return false;
    if (f.skill !== 'Any skill level' && f.skill) {
      if ((SKILL_RANK[idea.skill] ?? 3) > (SKILL_RANK[f.skill] ?? 3)) return false;
    }
    if (f.launchKey !== 'any' && launch.max !== null && idea.launchDays > launch.max) return false;
    for (const feature of f.features) if (!idea.features.includes(feature)) return false;
    if (tokens.length > 0) {
      const hay = [idea.name, idea.category, idea.description, idea.businessModel, idea.industry, idea.targetCustomer, idea.customerProblem, idea.solution, idea.usp, idea.acquisition, idea.businessTypes.join(' '), idea.features.map((x) => featureLabels.get(x) ?? x).join(' ')].join(' ').toLowerCase();
      for (const token of tokens) {
        const variants = token === 'ai' ? ['ai'] : token === 'saas' ? ['saas'] : token.endsWith('s') && token.length > 3 ? [token, token.slice(0, -1)] : [token];
        if (!variants.some((v) => hay.includes(v))) return false;
      }
    }
    return true;
  });
}

export function ownerHoursLabel(hours: number) { return ownerTimeBucket(hours); }
export function launchLabel(days: number) { return launchBucket(days); }
export function scoreOf(idea: Idea, weights?: Weights) { return scoreIdea(idea, weights); }
