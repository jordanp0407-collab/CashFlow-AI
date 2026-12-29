import type { Idea } from '../src/types';
import { clamp } from '../src/lib/scoring';
import { AIError, callAiJson } from './ai-core';
import { ADVISOR_PRINCIPLES, IDEA_SCHEMA_INSTRUCTIONS } from './prompts';
import { makeSeedIdea, type SeedCore } from './seed-core';

const CATEGORIES = ['AI-Powered', 'Digital', 'Service', 'Software', 'Human Leverage', 'Local', 'Hybrid'];
const BUSINESS_TYPES = ['Online', 'Local', 'Brick and mortar', 'Mobile service', 'Digital products', 'SaaS', 'Subscription business', 'Agency', 'E-commerce', 'Service-based', 'Marketplace', 'Lead generation', 'Affiliate marketing', 'Educational products', 'Membership business', 'Licensing', 'Hybrid business'];
const RISKS: SeedCore['risk'][] = ['Low', 'Moderate', 'High'];
const SKILLS: Idea['skill'][] = ['No experience required', 'Beginner', 'Intermediate', 'Advanced'];
const SEGMENTS: SeedCore['customerSegment'][] = ['B2B', 'B2C', 'B2B2C', 'Both'];

const str = (v: any, fallback = '', max = 600) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return (s || fallback).slice(0, max);
};
const num = (v: any, fallback = 0, min = 0, max = 10_000_000) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const pick = <T extends string>(v: any, allowed: readonly T[], fallback: T): T => (allowed.includes(v) ? v : fallback);

function normalizeAiCore(raw: any, prompt: string, fallbackCategory?: string, count = 0): SeedCore {
  if (!raw || typeof raw !== 'object') throw new AIError('Idea is not an object', 502, 'AI_INVALID_RESPONSE');
  const name = str(raw.name, '', 110);
  const description = str(raw.description, '', 700);
  const targetCustomer = str(raw.targetCustomer, '', 300);
  const customerProblem = str(raw.customerProblem, '', 400);
  if (name.length < 8 || description.length < 30 || targetCustomer.length < 10 || customerProblem.length < 20) {
    throw new AIError('Idea is missing required detail (name, description, target customer or problem)', 502, 'AI_INVALID_RESPONSE');
  }
  const rawCategory = str(raw.category, fallbackCategory ?? 'Service', 40);
  const category = CATEGORIES.find((c) => c.toLowerCase() === rawCategory.toLowerCase()) ?? CATEGORIES.find((c) => rawCategory.toLowerCase().includes(c.toLowerCase().split('-')[0])) ?? pick(fallbackCategory, CATEGORIES, 'Service');
  const types = Array.isArray(raw.businessTypes) ? raw.businessTypes.filter((t: any) => BUSINESS_TYPES.includes(t)) : [];
  if (types.length === 0) types.push(category === 'AI-Powered' ? 'Online' : category === 'Local' ? 'Local' : 'Service-based');
  const revenueLow = Math.round(num(raw.revenueLow, 2500, 100, 2_000_000));
  const revenueHigh = Math.round(Math.max(revenueLow * 1.25, num(raw.revenueHigh, revenueLow * 1.8, revenueLow, 3_000_000)));
  let profitLow = Math.round(num(raw.profitLow, revenueLow * 0.45, 0, revenueHigh));
  let profitHigh = Math.round(num(raw.profitHigh, revenueHigh * 0.55, profitLow, revenueHigh));
  profitLow = clamp(profitLow, 0, Math.round(revenueLow * 0.85));
  profitHigh = clamp(Math.max(profitHigh, profitLow + 100), profitLow, Math.round(revenueHigh - Math.min(revenueHigh * 0.05, 100)));
  let startupCost = Math.round(num(raw.startupCost, 500, 0, 250_000));
  let monthlyOverhead = Math.round(num(raw.monthlyOverhead, 150, 0, 100_000));
  if (monthlyOverhead > revenueHigh - profitHigh) monthlyOverhead = Math.max(0, Math.round(revenueHigh - profitHigh));
  if (monthlyOverhead > revenueLow - profitLow) profitLow = Math.max(0, Math.round(revenueLow - monthlyOverhead));
  const recurring = clamp(Math.round(num(raw.recurring, 75, 0, 100)));
  let price = Math.round(num(raw.price, 0, 0, 100_000));
  if (recurring >= 70 && price === 0) price = Math.max(29, Math.round(revenueLow / 12 / 10) * 10);
  const priceLabel = str(raw.priceLabel, price > 0 ? `$${price.toLocaleString()}/mo` : 'Commission / sponsorship', 80);
  const ownerHours = Math.round(num(raw.ownerHours, 8, 1, 60));
  const launchDays = Math.round(num(raw.launchDays, 14, 1, 120));
  const customerSegment = pick(raw.customerSegment, SEGMENTS, 'B2B');
  const aov = Math.round(num(raw.aov, price > 0 ? price * 0.5 : Math.max(25, revenueLow / 20), 0, 500_000));
  const salesVolume = Math.round(num(raw.salesVolume, recurring >= 70 && price > 0 ? Math.max(1, Math.round((revenueLow * 0.8 / price) * 0.12)) : Math.max(2, Math.round(revenueLow / Math.max(1, aov))), 1, 5000));
  const customers = Math.round(num(raw.customers, recurring >= 70 && price > 0 ? Math.max(1, Math.round((revenueLow * 0.8) / price)) : 0, 0, 100_000));
  return {
    id: `pending-${Date.now()}-${count}`,
    name, category, businessTypes: [...new Set(types)] as string[], description,
    businessModel: str(raw.businessModel, 'Monthly subscription service', 140),
    industry: str(raw.industry, 'Small business services', 100),
    targetCustomer, customerSegment, customerProblem,
    solution: str(raw.solution, description, 600), usp: str(raw.usp, 'Focused niche offer with a clear, low-risk first step.', 400),
    price, priceLabel, billingFrequency: str(raw.billingFrequency, recurring >= 70 ? 'Monthly recurring' : 'Per sale', 80),
    startupCost, monthlyOverhead, revenueLow, revenueHigh, profitLow, profitHigh,
    automation: clamp(Math.round(num(raw.automation, 75, 0, 100))), leverage: clamp(Math.round(num(raw.leverage, 70, 0, 100))),
    scalability: clamp(Math.round(num(raw.scalability, 75, 0, 100))), recurring,
    demand: clamp(Math.round(num(raw.demand, 70, 0, 100))), competition: clamp(Math.round(num(raw.competition, 60, 0, 100))),
    launchDays, sustainability: clamp(Math.round(num(raw.sustainability, 72, 0, 100))), ownerHours,
    risk: pick(raw.risk, RISKS, 'Moderate'), skill: pick(raw.skill, SKILLS, 'Intermediate'),
    timeToProfit: str(raw.timeToProfit, '2–3 months', 60), acquisition: str(raw.acquisition, 'Direct outreach to 50 targeted prospects', 400),
    competitionLevel: pick(raw.competitionLevel, RISKS, 'Moderate'),
    demandSummary: str(raw.demandSummary, 'Demand is an AI estimate. Validate with customer interviews.', 400),
    tierPrice: price > 0 ? price : Math.max(19, aov),
    inventory: Boolean(raw.inventory), remote: typeof raw.remote === 'boolean' ? raw.remote : undefined,
    yearRound: typeof raw.yearRound === 'boolean' ? raw.yearRound : true, licenseRequired: Boolean(raw.licenseRequired),
    noShipping: !raw.inventory || category !== 'Local',
    aov, variableCostPct: clamp(num(raw.variableCostPct, price > 0 ? 0.18 : 0.35, 0, 0.9), 0, 0.9),
    fulfillmentCostPct: clamp(num(raw.fulfillmentCostPct, 0.13, 0, 0.8), 0, 0.8),
    salesVolume, customers, acquisitionCost: Math.round(num(raw.acquisitionCost, Math.max(20, (price || aov) * 0.8), 0, 100_000)),
    churnPct: clamp(num(raw.churnPct, recurring >= 70 ? 4 : 0, 0, 40), 0, 40), growthPct: clamp(num(raw.growthPct, 8, -20, 50), -20, 50),
  };
}

export async function generateAiIdeas(
  userId: string,
  opts: { count: number; prompt: string; mode?: 'new' | 'more' | 'different' | 'regenerate'; reference?: Idea | null; excludeNames?: string[]; signal?: AbortSignal },
): Promise<Idea[]> {
  const count = Math.max(1, Math.min(10, Math.round(opts.count || 5)));
  const mode = opts.mode ?? 'new';
  const existing = (opts.excludeNames ?? []).slice(0, 80);
  const userPrompt = `Generate ${count} unique, specific business opportunities.
User request: ${opts.prompt?.trim() || 'Use the default discovery profile: startup budget under $1,000, monthly overhead under $250, online/service/digital/SaaS/subscription/AI-powered models, recurring revenue, high automation and human leverage, owner time under 10 hours per week after establishment, no inventory and no physical location if possible.'}
${opts.reference ? `Reference business for this request (${mode}): ${JSON.stringify({ name: opts.reference.name, category: opts.reference.category, description: opts.reference.description, targetCustomer: opts.reference.targetCustomer, businessModel: opts.reference.businessModel, priceLabel: opts.reference.priceLabel, startupCost: opts.reference.startupCost, monthlyOverhead: opts.reference.monthlyOverhead, automation: opts.reference.automation, ownerHours: opts.reference.ownerHours })}` : ''}
${mode === 'different' ? 'Generate completely different business models, customer types and categories from the reference and the excluded list. Do not rename or lightly modify an existing idea.' : ''}
${mode === 'more' ? 'Generate ideas that are close cousins to the reference: same broad economics and customer type, but clearly different niche, offer or mechanism. Do not repeat the reference.' : ''}
${mode === 'regenerate' ? 'Replace the reference with a fresh alternative that keeps the user intent but changes the niche, offer or mechanism meaningfully.' : ''}
Do not use or closely repeat any of these existing names: ${existing.join(' | ') || 'none'}.
Prefer specific models such as "Monthly AI Receptionist for Independent Dental Offices" over broad labels like "AI Agency".
${IDEA_SCHEMA_INSTRUCTIONS}`;
  const { data } = await callAiJson(
    [
      { role: 'system', content: `${ADVISOR_PRINCIPLES}\nYou produce structured, realistic business opportunity data. Never inflate scores or promise profits.` },
      { role: 'user', content: userPrompt },
    ],
    { maxTokens: count > 5 ? 7000 : 4200, temperature: 0.8, userId, feature: 'idea_generation', signal: opts.signal },
  );
  const arr = Array.isArray(data?.ideas) ? data.ideas : [];
  if (arr.length === 0) throw new AIError('The AI returned no ideas. Retry the request.', 502, 'AI_INVALID_RESPONSE');
  const seen = new Set(existing.map((n) => n.toLowerCase()));
  const result: Idea[] = [];
  for (let i = 0; i < arr.length && result.length < count; i++) {
    try {
      const core = normalizeAiCore(arr[i], opts.prompt ?? '', opts.reference?.category, i);
      const key = core.name.toLowerCase();
      if (seen.has(key)) continue;
      let idea = makeSeedIdea(core);
      idea = {
        ...idea,
        id: `ai-${crypto.randomUUID()}`,
        ownerId: userId,
        source: 'ai',
        prompt: opts.prompt ?? '',
        parentId: opts.reference?.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      seen.add(key);
      result.push(idea);
    } catch (err) {
      console.warn('Skipped invalid AI idea:', (err as Error).message);
    }
  }
  if (result.length === 0) throw new AIError('The AI returned ideas without enough valid detail. Retry the request.', 502, 'AI_INVALID_RESPONSE');
  return result;
}
