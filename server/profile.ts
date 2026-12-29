import type { BusinessProfile, Idea } from '../src/types';
import { applyScenario, projectFinance, summarizeFinance } from '../src/lib/finance';
import { buildAutomationTasks } from './automation-templates';
import { buildRoles } from './role-templates';
import { buildValidation } from './validation';
import { customerSection, expenseSection, howItWorks, marketSection, modelSection, riskList, startupSection } from './profile-text';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

function revenueScenarios(i: Idea): BusinessProfile['revenueScenarios'] {
  const d = i.financeDefaults;
  const out = (['conservative', 'base', 'optimistic'] as const).map((name) => {
    const row = projectFinance(d, 1, name)[0];
    const expenses = row.refunds + row.cogs + row.paymentFees + row.operatingExpenses + row.ownerCompensation;
    const assumptions =
      name === 'conservative' ? 'New sales 35% lower, price 5% lower, growth 4 points lower and churn 30% higher than base.'
      : name === 'optimistic' ? 'New sales 35% higher, price 6% higher, growth 3 points higher and churn 20% lower than base.'
      : 'Base planning assumptions from the financial model. Not a forecast or promise.';
    return {
      name: name === 'base' ? 'Base scenario' : name === 'conservative' ? 'Conservative scenario' : 'Optimistic scenario',
      customers: Math.round(row.newCustomers + row.activeSubscribers),
      revenue: Math.round(row.grossRevenue),
      expenses: Math.round(expenses),
      profit: Math.round(row.preTaxProfit),
      assumptions: `${assumptions} Month 1 shown before tax; profit is after owner compensation.`,
    };
  });
  const summary = summarizeFinance(d, projectFinance(d, 1, 'base'));
  const be = applyScenario(d, 'base');
  const beRevenue = summary.breakEvenRevenue;
  const beCustomers = summary.breakEvenCustomers;
  out.splice(3, 0, {
    name: 'Break-even scenario',
    customers: beCustomers !== null ? Math.ceil(beCustomers) : 0,
    revenue: beRevenue !== null ? Math.round(beRevenue) : 0,
    expenses: beRevenue !== null ? Math.round(beRevenue) : 0,
    profit: beRevenue !== null ? 0 : 0,
    assumptions: beRevenue !== null
      ? `Steady-state break-even before tax: revenue covers variable delivery costs, payment fees, overhead and owner compensation (${money(be.ownerCompensation)}). Customers are a blended paying-customer estimate.`
      : 'Break-even is not reachable with the current price and cost assumptions. Raise price or cut variable costs.',
  });
  out.push({
    name: 'Growth scenario (month 12)',
    customers: (() => {
      const rows = projectFinance(d, 12, 'base');
      const r = rows[rows.length - 1];
      return Math.round(r.newCustomers + r.activeSubscribers);
    })(),
    revenue: Math.round(projectFinance(d, 12, 'base')[11].grossRevenue),
    expenses: (() => {
      const r = projectFinance(d, 12, 'base')[11];
      return Math.round(r.refunds + r.cogs + r.paymentFees + r.operatingExpenses + r.ownerCompensation);
    })(),
    profit: Math.round(projectFinance(d, 12, 'base')[11].preTaxProfit),
    assumptions: 'Month 12 of the base model with monthly customer growth applied and no added staff. Capacity limits and extra hiring are not included.',
  });
  return out;
}

function scaling(i: Idea): BusinessProfile['scaling'] {
  const price = i.financeDefaults.price;
  const unit = price > 0 ? price + i.financeDefaults.averageOrderValue / 18 : Math.max(1, i.financeDefaults.averageOrderValue);
  const stages = [1000, 5000, 10000, 25000, 50000, 100000];
  const prev = [0, 1000, 5000, 10000, 25000, 50000];
  return stages.map((rev, idx) => {
    const customers = Math.ceil(rev / unit);
    const staff = idx === 0 ? 'Owner only; no hires.' : idx === 1 ? 'Add a part-time VA or contractor for 5–10 hours per week.' : idx === 2 ? 'One VA plus one delivery specialist; owner handles sales and quality.' : idx === 3 ? 'Team lead, two delivery specialists and a VA. Owner works on partnerships and finance.' : idx === 4 ? 'Two delivery pods with a team lead each, plus sales support.' : 'Department leads for delivery, sales and operations. Owner focuses on strategy and key accounts.';
    const marketing = idx === 0 ? 'Direct outreach and referrals only. Do not pay for ads yet.' : idx === 1 ? 'Repeat the one channel that produced the first customers; add a simple referral offer.' : idx === 2 ? 'One proven channel plus a weekly content or email routine. Track CAC by channel.' : idx === 3 ? 'Two reliable channels, a referral program and a simple case study library.' : idx === 4 ? 'Paid acquisition with tested unit economics, partnerships and outbound sales.' : 'Multi-channel acquisition with a sales team, partnerships and brand investment.';
    const automation = idx === 0 ? 'Intake form, calendar and payment link. Owner performs delivery.' : idx === 1 ? 'Automate onboarding, reminders and invoices. Keep an approval queue for client messages.' : idx === 2 ? 'Add AI drafts for reporting and support, plus a client dashboard.' : idx === 3 ? 'Standard workflows for every role, automated QA sampling and live KPI dashboard.' : idx === 4 ? 'Forecasting, automated churn alerts and integrated billing and delivery data.' : 'Dedicated operations analyst, custom integrations and continuous process improvement.';
    const expenses = Math.round(i.monthlyOverhead + (idx === 0 ? 0 : idx === 1 ? 450 : idx === 2 ? 1700 : idx === 3 ? 4200 : idx === 4 ? 9500 : 21000));
    return {
      stage: `${money(prev[idx])} → ${money(rev)} monthly revenue`,
      customers,
      revenue: rev,
      staffing: staff,
      marketing,
      automation,
      expenses,
      operations: idx <= 1 ? 'Owner delivers and improves the checklist.' : idx === 2 ? 'Documented delivery with a weekly quality sample.' : 'Team leads own daily delivery; owner reviews exceptions and weekly numbers.',
      ownerTime: idx === 0 ? '8–15 hours per week' : idx === 1 ? '8–12 hours per week' : idx === 2 ? '6–10 hours per week' : idx === 3 ? '5–8 hours per week' : idx === 4 ? '5–8 hours per week on a leadership team' : '3–6 hours per week on strategy and key relationships',
    };
  });
}

function leverageSection(i: Idea): BusinessProfile['leverage'] {
  const roles = buildRoles(i);
  const order = roles.filter((r) => r.type !== 'Owner').sort((a, b) => a.priority - b.priority).map((r) => `${r.position} (${r.type})`);
  return {
    roles,
    hiringOrder: order,
    sop: [
      `Write one SOP per repeated task for ${i.name}. Include purpose, trigger, tools, steps, examples, owner and escalation rule.`,
      'Record the task once with a screen recording and turn it into a numbered checklist.',
      'Test the SOP with one paid trial task before giving a worker live client access.',
      'Keep SOPs in one shared workspace with a change log and review dates.',
    ],
    qualityControl: ['Sample five completed items per worker per month.', 'Use a written scorecard and share results privately.', 'Give specific praise and one corrective action.', 'Remove a worker from client work after two failed improvement plans.'],
    metrics: ['On-time delivery rate', 'Quality score from sampled work', 'Response time to clients and team', 'Hours used versus hours estimated', 'Client renewals or complaints linked to the role'],
    ownerResponsibilities: ['Sales and key relationships', 'Approving new scope and pricing', 'Reviewing cash flow and tax reserves', 'Hiring, firing and final quality decisions', 'Improving the offer and testing one growth lever each month'],
  };
}

export function buildProfile(i: Idea): BusinessProfile {
  const automation = buildAutomationTasks(i);
  return {
    overview: { model: i.businessModel, industry: i.industry, audience: i.targetCustomer, problem: i.customerProblem, solution: i.solution, usp: i.usp, summary: `${i.name} is a ${i.businessModel.toLowerCase()} for ${i.targetCustomer}. It targets a modeled monthly profit of ${money(i.profitLow)}–${money(i.profitHigh)} on ${money(i.revenueLow)}–${money(i.revenueHigh)} revenue. All figures are planning estimates.` },
    howItWorks: howItWorks(i),
    market: marketSection(i),
    targetCustomer: customerSection(i),
    businessModel: modelSection(i),
    startup: startupSection(i),
    monthlyExpenses: expenseSection(i),
    revenueScenarios: revenueScenarios(i),
    automation,
    leverage: leverageSection(i),
    risks: riskList(i),
    scaling: scaling(i),
    validation: buildValidation(i),
  };
}
