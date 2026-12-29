import type { FinanceInputs, Idea, PricingTier, Risk, SubScores } from '../src/types';
import { clamp, overheadScoreFrom, profitScoreFrom, startupScoreFrom } from '../src/lib/scoring';

export interface SeedCore {
  id: string;
  name: string;
  category: string;
  businessTypes: string[];
  description: string;
  businessModel: string;
  industry: string;
  targetCustomer: string;
  customerSegment: 'B2B' | 'B2C' | 'B2B2C' | 'Both';
  customerProblem: string;
  solution: string;
  usp: string;
  price: number;
  priceLabel?: string;
  billingFrequency?: string;
  startupCost: number;
  monthlyOverhead: number;
  revenueLow: number;
  revenueHigh: number;
  profitLow: number;
  profitHigh: number;
  automation: number;
  leverage: number;
  scalability: number;
  recurring: number;
  demand: number;
  competition: number;
  launchDays: number;
  sustainability: number;
  ownerHours: number;
  risk: Risk;
  skill: Idea['skill'];
  timeToProfit: string;
  acquisition: string;
  competitionLevel: Idea['competitionLevel'];
  demandSummary: string;
  tierPrice?: number;
  inventory?: boolean;
  remote?: boolean;
  yearRound?: boolean;
  licenseRequired?: boolean;
  employeesInitially?: boolean;
  lowCac?: boolean;
  noShipping?: boolean;
  lowMaintenance?: boolean;
  fastRoi?: boolean;
  aov?: number;
  variableCostPct?: number;
  fulfillmentCostPct?: number;
  salesVolume?: number;
  customers?: number;
  acquisitionCost?: number;
  churnPct?: number;
  growthPct?: number;
}

function round(n: number, step = 1) {
  return Math.round(n / step) * step;
}

function buildTiers(name: string, category: string, basePrice: number, fulfillmentPct: number): PricingTier[] {
  const p = Math.max(19, round(basePrice, 1));
  const prices = [round(p * 0.65, 1), p, round(p * 1.75, 1), round(p * 3.2, 1)];
  const featureSets: Record<string, string[]> = {
    'AI-Powered': ['Core AI workflow for one location', 'Lead capture and automated reply', 'Monthly performance summary', 'Human review of AI output', 'Multi-location routing and priority support', 'Custom integrations, API access and service level agreement'],
    Digital: ['Core template or resource library', 'Monthly new resources and updates', 'All core resources plus advanced playbooks', 'Team seats, onboarding and priority support', 'Full library, request-a-resource and quarterly review', 'Organization-wide seats, custom onboarding and invoice billing'],
    Service: ['Essential done-for-you service', 'Standard monthly scope and reporting', 'Expanded scope with priority turnaround', 'Dedicated account manager and quarterly review', 'Multi-channel or multi-location coverage', 'Custom scope, service level agreement and executive reporting'],
    Software: ['Core features for one user', 'Standard plan for a small team', 'Automation and reporting add-ons', 'Advanced workflow and integrations', 'Priority support and more usage', 'Custom limits, onboarding and service level agreement'],
    'Human Leverage': ['One part-time support seat', 'Dedicated specialist and weekly reporting', 'Senior specialist and quality review', 'Team lead and backup coverage', 'Expanded hours and priority replacement', 'Custom team pod and service level agreement'],
    Local: ['Essential scheduled service', 'Standard recurring service visit', 'Priority scheduling and extra coverage', 'Multi-site or enhanced reporting', 'Dedicated coordinator and quarterly review', 'Custom contract for multiple locations'],
    Hybrid: ['Starter package', 'Standard plan', 'Premium plan with added support', 'Multi-seat or multi-location plan', 'Priority support and expanded usage', 'Custom terms, reporting and service level agreement'],
  };
  const key = Object.keys(featureSets).find((k) => category.includes(k)) ?? 'Hybrid';
  const features = featureSets[key];
  const names = ['Basic', 'Professional', 'Premium', 'Enterprise'];
  const ideal = ['First-time buyer testing the offer', 'Growing business with a clear recurring need', 'Business that needs faster service and more coverage', 'Multi-location or high-volume buyer'];
  const upgrade = ['Add reporting or a second location', 'Move to Premium for priority turnaround', 'Add Enterprise for multi-site coverage', 'Keep Enterprise and add a custom project'];
  return names.map((tier, i) => {
    const price = prices[i];
    const cost = round(price * fulfillmentPct, 1);
    return {
      name: tier,
      price,
      features: features.slice(0, i + 2),
      benefits: [
        `A clear result for ${name} at the ${tier} level`,
        i === 0 ? 'Low-risk way to start' : i === 1 ? 'Best balance of price and outcome' : i === 2 ? 'More speed, support and capacity' : 'Predictable support for a larger operation',
      ],
      fulfillmentCost: cost,
      margin: price > 0 ? round(((price - cost) / price) * 100, 0.1) : 0,
      idealCustomer: ideal[i],
      upgrade: upgrade[i],
    };
  });
}

function buildFeatures(s: SeedCore, recurring: boolean, margin: number, competitionScore: number): string[] {
  const remoteTypes = ['Online', 'SaaS', 'Digital products', 'Subscription business', 'Agency', 'Lead generation', 'Affiliate marketing', 'Educational products', 'Membership business', 'Licensing'];
  const remote = s.remote ?? s.businessTypes.some((t) => remoteTypes.includes(t));
  const featureMap: Record<string, boolean> = {
    recurring: recurring,
    'high-margin': margin >= 68,
    'low-competition': competitionScore >= 63,
    'low-overhead': s.monthlyOverhead <= 250,
    'year-round': s.yearRound ?? true,
    remote,
    'no-inventory': !s.inventory,
    'no-location': remote,
    'no-employees': s.employeesInitially ?? s.ownerHours <= 12,
    'ai-automation': s.automation >= 75,
    outsourcing: s.leverage >= 72,
    subscription: recurring && s.recurring >= 80,
    b2b: s.customerSegment === 'B2B' || s.customerSegment === 'B2B2C' || s.customerSegment === 'Both',
    b2c: s.customerSegment === 'B2C' || s.customerSegment === 'B2B2C' || s.customerSegment === 'Both',
    scalable: s.scalability >= 75,
    'low-maintenance': s.lowMaintenance ?? (s.automation >= 72 && s.ownerHours <= 10),
    'low-cac': s.lowCac ?? (s.scalability >= 80 && s.ownerHours <= 8),
    'fast-roi': s.fastRoi ?? s.startupCost <= s.profitLow * 1.5,
    'no-license': !s.licenseRequired,
    'no-shipping': s.noShipping ?? !s.inventory,
  };
  return Object.entries(featureMap).filter(([, v]) => v).map(([k]) => k);
}

export function buildFinanceDefaults(s: SeedCore, recurring: boolean): FinanceInputs {
  const revenueMid = (s.revenueLow + s.revenueHigh) / 2;
  const overhead = s.monthlyOverhead;
  const price = recurring ? s.price : 0;
  const aov = recurring ? (s.aov ?? round(s.price * 0.5, 5)) : (s.aov ?? (s.price > 0 ? s.price : 499));
  let customers = 0;
  let salesVolume = 0;
  let recurringMRR = 0;
  if (recurring && price > 0) {
    customers = s.customers ?? Math.max(1, Math.round((revenueMid * 0.82) / price));
    recurringMRR = customers * price;
    salesVolume = s.salesVolume ?? Math.max(1, Math.round(customers * 0.12));
  } else {
    salesVolume = s.salesVolume ?? Math.max(2, Math.round(revenueMid / Math.max(1, aov)));
  }
  const fulfillment = recurring ? round(price * (s.fulfillmentCostPct ?? 0.12), 1) : 0;
  const variableCostPerSale = recurring
    ? round(price * (s.variableCostPct ?? 0.18) + aov * 0.1, 1)
    : round(aov * (s.variableCostPct ?? 0.35), 1);
  const churn = s.churnPct ?? clamp(round((100 - s.recurring) / 12) + 2, 2, 10);
  const growth = s.growthPct ?? 8;
  return {
    startupInvestment: s.startupCost,
    price,
    customers,
    salesVolume,
    averageOrderValue: aov,
    recurringMonthlyRevenue: recurringMRR,
    variableCostPerSale,
    recurringFulfillmentCost: fulfillment,
    fixedExpenses: round(overhead * 0.35),
    advertising: round(overhead * 0.15),
    customerAcquisitionCost: s.acquisitionCost ?? round((recurring ? price : aov) * (s.customerSegment === 'B2B' ? 1.1 : 0.8), 1),
    contractorExpenses: 0,
    employeeExpenses: 0,
    softwareExpenses: round(overhead * 0.35),
    aiExpenses: round(overhead * 0.15),
    paymentFeePct: 2.9,
    churnRatePct: recurring ? churn : 0,
    monthlyGrowthPct: growth,
    refundRatePct: recurring ? 2 : 3,
    ownerCompensation: 0,
    taxReservePct: 25,
  };
}

export function makeSeedIdea(s: SeedCore): Idea {
  const revenueMid = (s.revenueLow + s.revenueHigh) / 2;
  const profitMid = (s.profitLow + s.profitHigh) / 2;
  const margin = revenueMid > 0 ? round((profitMid / revenueMid) * 100, 1) : 0;
  const recurring = s.recurring >= 70;
  const launch = clamp(Math.round(100 - 34 * Math.log10(Math.max(1, s.launchDays))));
  const subScores: SubScores = {
    profit: profitScoreFrom(profitMid),
    startup: startupScoreFrom(s.startupCost),
    overhead: overheadScoreFrom(s.monthlyOverhead),
    automation: clamp(s.automation),
    leverage: clamp(s.leverage),
    scalability: clamp(s.scalability),
    recurring: clamp(s.recurring),
    demand: clamp(s.demand),
    competition: clamp(s.competition),
    launch,
    sustainability: clamp(s.sustainability),
  };
  const now = new Date().toISOString();
  return {
    id: s.id,
    ownerId: null,
    name: s.name,
    category: s.category,
    businessTypes: s.businessTypes,
    description: s.description,
    businessModel: s.businessModel,
    industry: s.industry,
    targetCustomer: s.targetCustomer,
    customerSegment: s.customerSegment,
    customerProblem: s.customerProblem,
    solution: s.solution,
    usp: s.usp,
    price: s.price,
    priceLabel: s.priceLabel ?? (s.price > 0 ? `$${s.price.toLocaleString()}/mo` : 'Commission / sponsorship'),
    billingFrequency: s.billingFrequency ?? (recurring ? 'Monthly recurring' : 'Per sale / commission'),
    startupCost: s.startupCost,
    monthlyOverhead: s.monthlyOverhead,
    revenueLow: s.revenueLow,
    revenueHigh: s.revenueHigh,
    profitLow: s.profitLow,
    profitHigh: s.profitHigh,
    margin,
    automation: s.automation,
    ownerHours: s.ownerHours,
    risk: s.risk,
    skill: s.skill,
    launchDays: s.launchDays,
    timeToProfit: s.timeToProfit,
    acquisition: s.acquisition,
    competitionLevel: s.competitionLevel,
    demandSummary: s.demandSummary,
    features: buildFeatures(s, recurring, margin, s.competition),
    subScores,
    tiers: buildTiers(s.name, s.category, s.tierPrice ?? Math.max(19, s.price), s.fulfillmentCostPct ?? (recurring ? 0.14 : 0.25)),
    financeDefaults: buildFinanceDefaults(s, recurring),
    source: 'seed',
    createdAt: now,
    updatedAt: now,
  };
}
