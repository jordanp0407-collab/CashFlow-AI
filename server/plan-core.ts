import type { BusinessProfile, Idea } from '../src/types';
import { projectFinance, summarizeFinance } from '../src/lib/finance';
import { buildChecklist } from './checklist';
import { buildProfile } from './profile';

export const PLAN_CHAPTERS: { chapterNumber: number; title: string; brief: string }[] = [
  { chapterNumber: 1, title: 'Executive Summary', brief: 'The opportunity, customer, offer, model, headline numbers, key risks and 12-month objective.' },
  { chapterNumber: 2, title: 'Business Description', brief: 'What the business is, what it sells, legal structure considerations and why it exists.' },
  { chapterNumber: 3, title: 'Business Mission and Objectives', brief: 'Mission, 90-day objectives, 12-month objectives and honest constraints.' },
  { chapterNumber: 4, title: 'Market Research', brief: 'Industry overview, customer needs, trends, gaps and a validation plan. Label assumptions clearly.' },
  { chapterNumber: 5, title: 'Competitive Analysis', brief: 'Competitor categories, likely strengths and weaknesses, your differentiation and positioning.' },
  { chapterNumber: 6, title: 'Target Customer', brief: 'Ideal customer profile, pain points, objections, buying process, where to find them and sales approach.' },
  { chapterNumber: 7, title: 'Products and Services', brief: 'Core offer, deliverables, scope boundaries, tiers, upsells and cross-sells.' },
  { chapterNumber: 8, title: 'Pricing Strategy', brief: 'Pricing tiers, rationale, pilot pricing, discount rules, price increases and payment terms.' },
  { chapterNumber: 9, title: 'Revenue Model', brief: 'How money is made, recurring logic, unit economics, collection process and revenue risks.' },
  { chapterNumber: 10, title: 'Startup Budget', brief: 'Itemized startup costs, essential versus optional, working capital and cost-cutting options.' },
  { chapterNumber: 11, title: 'Monthly Operating Budget', brief: 'Itemized monthly costs, fixed versus variable, owner pay and cost controls.' },
  { chapterNumber: 12, title: 'Financial Projections', brief: 'Conservative, base and optimistic scenarios, break-even, cash flow, assumptions and limits.' },
  { chapterNumber: 13, title: 'Business Registration and Compliance', brief: 'Registration, structure, licenses, insurance, contracts, privacy and tax considerations with a local verification checklist.' },
  { chapterNumber: 14, title: 'Branding and Business Identity', brief: 'Name, tagline, positioning, voice, visual direction, elevator pitch and brand assets.' },
  { chapterNumber: 15, title: 'Website Development', brief: 'Page structure, copy blocks, forms, booking, trust elements, testing and launch steps.' },
  { chapterNumber: 16, title: 'Software and Technology Stack', brief: 'Essential tools, AI tools, costs, integrations, data backups and manual fallbacks.' },
  { chapterNumber: 17, title: 'AI Automation Strategy', brief: 'Workflow-by-workflow automation plan with triggers, tools, costs, approvals, failures and status rules.' },
  { chapterNumber: 18, title: 'Human Leverage Strategy', brief: 'Roles, hiring order, training, SOPs, quality control, labor cost and owner responsibilities.' },
  { chapterNumber: 19, title: 'Marketing Strategy', brief: 'Positioning, channels, content, lead magnet, budget, weekly rhythm and measurement.' },
  { chapterNumber: 20, title: 'Sales Strategy', brief: 'Pipeline stages, discovery script, proposal, objection handling, follow-up and closing process.' },
  { chapterNumber: 21, title: 'Customer Acquisition', brief: 'Step-by-step plan for the first 10 customers, outreach templates, referral partners and cost targets.' },
  { chapterNumber: 22, title: 'Customer Retention', brief: 'Onboarding, value reviews, renewal conversations, churn reasons and win-back process.' },
  { chapterNumber: 23, title: 'Business Operations', brief: 'Daily, weekly and monthly operating rhythm, delivery workflow, tools and decision rules.' },
  { chapterNumber: 24, title: 'Standard Operating Procedures', brief: 'SOP format, core SOP list, sample SOP, quality checks and improvement log.' },
  { chapterNumber: 25, title: 'Hiring and Delegation', brief: 'First hire, job description, interview questions, paid test task, onboarding and delegation plan.' },
  { chapterNumber: 26, title: 'Risk Management', brief: 'Financial, market, operational, legal, technology, AI, competition and retention risks with mitigations.' },
  { chapterNumber: 27, title: 'Scaling Strategy', brief: 'Milestones from $0 to $100,000 monthly revenue with customers, staffing, marketing, automation, cost and owner time.' },
  { chapterNumber: 28, title: 'First 7-Day Launch Plan', brief: 'Day-by-day tasks with exact steps, tools, time, cost, result and verification.' },
  { chapterNumber: 29, title: 'First 30-Day Launch Plan', brief: 'Weekly tasks to validate, launch and win the first paying customers.' },
  { chapterNumber: 30, title: 'First 60-Day Growth Plan', brief: 'Deliver, improve and repeat acquisition; first delegation steps.' },
  { chapterNumber: 31, title: 'First 90-Day Growth Plan', brief: 'Systemize, review unit economics and reach a repeatable channel.' },
  { chapterNumber: 32, title: '12-Month Business Growth Roadmap', brief: 'Quarter-by-quarter milestones, targets and review gates.' },
  { chapterNumber: 33, title: 'Key Performance Indicators', brief: 'Metrics with formulas, targets, data sources and review cadence.' },
  { chapterNumber: 34, title: 'Business Launch Checklist', brief: '14-phase launch checklist with completion rules.' },
  { chapterNumber: 35, title: 'Final Recommendations', brief: 'Key priorities, what to validate first, spending guardrails and the next three actions.' },
];

export interface PlanContext {
  idea: Idea;
  profile: BusinessProfile;
  startupRows: ReturnType<typeof projectFinance>;
  baseRows: ReturnType<typeof projectFinance>;
  optimisticRows: ReturnType<typeof projectFinance>;
  baseSummary: ReturnType<typeof summarizeFinance>;
  conservativeSummary: ReturnType<typeof summarizeFinance>;
  optimisticSummary: ReturnType<typeof summarizeFinance>;
}

export function makePlanContext(idea: Idea): PlanContext {
  const profile = buildProfile(idea);
  const d = idea.financeDefaults;
  const baseRows = projectFinance(d, 12, 'base');
  const startupRows = projectFinance(d, 12, 'conservative');
  const optimisticRows = projectFinance(d, 12, 'optimistic');
  return {
    idea,
    profile,
    baseRows,
    startupRows,
    optimisticRows,
    baseSummary: summarizeFinance(d, baseRows, 'base'),
    conservativeSummary: summarizeFinance(d, startupRows, 'conservative'),
    optimisticSummary: summarizeFinance(d, optimisticRows, 'optimistic'),
  };
}

export const m = (n: number | null | undefined) => (n === null || n === undefined || !Number.isFinite(n) ? 'not reached' : `$${Math.round(n).toLocaleString('en-US')}`);
export const pct = (n: number) => `${n.toFixed(1)}%`;
export const bullets = (items: string[]) => items.map((x) => `- ${x}`).join('\n');
export const numbered = (items: string[]) => items.map((x, i) => `${i + 1}. ${x}`).join('\n');

export function taskBlock(t: { title: string; purpose: string; why: string; steps: string[]; tools: string[]; cost: string; time: string; difficulty: string; result: string; mistakes: string[]; verify: string; next: string }): string {
  return [
    `### TASK: ${t.title}`,
    `**Purpose:** ${t.purpose}`,
    `**Why it matters:** ${t.why}`,
    '**Exact instructions:**',
    numbered(t.steps),
    `**Required tools:** ${t.tools.join(', ')}`,
    `**Estimated cost:** ${t.cost}  |  **Estimated time:** ${t.time}  |  **Difficulty:** ${t.difficulty}`,
    `**Expected result:** ${t.result}`,
    `**Common mistakes:** ${t.mistakes.join(' ')}`,
    `**How to verify completion:** ${t.verify}`,
    `**Next action:** ${t.next}`,
  ].join('\n\n');
}

export const ALL_CHAPTER_TITLES = PLAN_CHAPTERS.map((c) => `${c.chapterNumber}. ${c.title}`);
export function checklistSummaryFor(idea: Idea): string {
  const phases = buildChecklist(idea);
  return phases.map((p) => `- **Phase ${p.phase}: ${p.name}** — ${p.items.map((it) => it.title).join('; ')}`).join('\n');
}
