import type { FinanceInputs } from '../types';

export type ScenarioName = 'conservative' | 'base' | 'optimistic';

export interface MonthRow {
  month: number;
  newCustomers: number;
  activeSubscribers: number;
  recurringRevenue: number;
  oneTimeRevenue: number;
  grossRevenue: number;
  refunds: number;
  netRevenue: number;
  cogs: number;
  paymentFees: number;
  grossProfit: number;
  operatingExpenses: number;
  operatingProfit: number;
  ownerCompensation: number;
  preTaxProfit: number;
  taxReserve: number;
  afterTaxCashFlow: number;
  cumulativeCashFlow: number;
}

export interface FinanceSummary {
  monthlyGrossRevenue: number;
  monthlyGrossProfit: number;
  monthlyOperatingExpenses: number;
  monthlyOperatingProfit: number;
  estimatedCashFlow: number;
  profitMargin: number;
  annualRevenue: number;
  annualOperatingProfit: number;
  breakEvenRevenue: number | null;
  breakEvenCustomers: number | null;
  recoveryPeriodMonths: number | null;
  ltv: number | null;
  cac: number;
  ltvCacRatio: number | null;
  ownerCompensation: number;
  afterTaxCashFlow: number;
  breakEvenPossible: boolean;
}

export const DEFAULT_FINANCE_INPUTS: FinanceInputs = {
  startupInvestment: 1000,
  price: 499,
  customers: 4,
  salesVolume: 3,
  averageOrderValue: 250,
  recurringMonthlyRevenue: 1996,
  variableCostPerSale: 60,
  recurringFulfillmentCost: 55,
  fixedExpenses: 40,
  advertising: 150,
  customerAcquisitionCost: 120,
  contractorExpenses: 0,
  employeeExpenses: 0,
  softwareExpenses: 60,
  aiExpenses: 25,
  paymentFeePct: 2.9,
  churnRatePct: 4,
  monthlyGrowthPct: 8,
  refundRatePct: 2,
  ownerCompensation: 0,
  taxReservePct: 25,
};

export const FINANCE_FIELD_META: { key: keyof FinanceInputs; label: string; group: string; suffix?: string; step?: number; hint?: string }[] = [
  { key: 'startupInvestment', label: 'Startup investment', group: 'Startup & pricing', hint: 'One-time cash put in before month 1. Not counted as a monthly expense.' },
  { key: 'price', label: 'Monthly subscription price', group: 'Startup & pricing', hint: 'Set to $0 for a one-time or commission-only model.' },
  { key: 'averageOrderValue', label: 'One-time order value / setup fee', group: 'Startup & pricing', hint: 'Extra revenue per new customer in month 1.' },
  { key: 'customers', label: 'Starting active subscribers', group: 'Customers', hint: 'Used only when starting recurring revenue is $0.' },
  { key: 'salesVolume', label: 'New customers per month', group: 'Customers', hint: 'New paying customers / orders in month 1.' },
  { key: 'recurringMonthlyRevenue', label: 'Starting recurring monthly revenue ($)', group: 'Customers', hint: 'Month 1 MRR before growth. Subscribers = MRR ÷ monthly price.' },
  { key: 'monthlyGrowthPct', label: 'Monthly customer growth', group: 'Customers', suffix: '%' },
  { key: 'churnRatePct', label: 'Monthly churn rate', group: 'Customers', suffix: '%', hint: 'Share of active subscribers who cancel each month.' },
  { key: 'variableCostPerSale', label: 'Variable delivery cost per new sale', group: 'Costs' },
  { key: 'recurringFulfillmentCost', label: 'Recurring fulfillment cost per subscriber', group: 'Costs' },
  { key: 'fixedExpenses', label: 'Other fixed expenses', group: 'Costs' },
  { key: 'advertising', label: 'Advertising expenses', group: 'Costs' },
  { key: 'contractorExpenses', label: 'Contractor expenses', group: 'Costs' },
  { key: 'employeeExpenses', label: 'Employee expenses', group: 'Costs' },
  { key: 'softwareExpenses', label: 'Software expenses', group: 'Costs' },
  { key: 'aiExpenses', label: 'AI usage expenses', group: 'Costs' },
  { key: 'paymentFeePct', label: 'Payment processing fee', group: 'Rates', suffix: '%', step: 0.1 },
  { key: 'refundRatePct', label: 'Refund rate', group: 'Rates', suffix: '%', step: 0.1 },
  { key: 'customerAcquisitionCost', label: 'Customer acquisition cost (CAC)', group: 'Rates', hint: 'Used for the LTV:CAC ratio and payback. Advertising is the actual cash expense.' },
  { key: 'ownerCompensation', label: 'Owner compensation', group: 'Owner & tax', hint: 'Paid from operating profit. Shown separately from operating expenses.' },
  { key: 'taxReservePct', label: 'Estimated tax reserve', group: 'Owner & tax', suffix: '%', hint: 'Reserved from positive pre-tax profit only. Not tax advice.' },
];

export function applyScenario(inputs: FinanceInputs, scenario: ScenarioName): FinanceInputs {
  if (scenario === 'base') return { ...inputs };
  const copy = { ...inputs };
  if (scenario === 'conservative') {
    copy.salesVolume = inputs.salesVolume * 0.65;
    copy.price = inputs.price * 0.95;
    copy.averageOrderValue = inputs.averageOrderValue * 0.9;
    copy.monthlyGrowthPct = inputs.monthlyGrowthPct - 4;
    copy.churnRatePct = inputs.churnRatePct * 1.3;
    copy.refundRatePct = inputs.refundRatePct + 1;
  } else {
    copy.salesVolume = inputs.salesVolume * 1.35;
    copy.price = inputs.price * 1.06;
    copy.averageOrderValue = inputs.averageOrderValue * 1.1;
    copy.monthlyGrowthPct = inputs.monthlyGrowthPct + 3;
    copy.churnRatePct = inputs.churnRatePct * 0.8;
    copy.refundRatePct = Math.max(0, inputs.refundRatePct - 0.5);
  }
  return sanitizeInputs(copy);
}

export function sanitizeInputs(i: FinanceInputs): FinanceInputs {
  const nonNeg = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
  const pct = (n: number, max = 100) => Math.min(max, nonNeg(n));
  const growth = Number.isFinite(i.monthlyGrowthPct) ? Math.max(-100, Math.min(100, i.monthlyGrowthPct)) : 0;
  return {
    startupInvestment: nonNeg(i.startupInvestment),
    price: nonNeg(i.price),
    customers: nonNeg(i.customers),
    salesVolume: nonNeg(i.salesVolume),
    averageOrderValue: nonNeg(i.averageOrderValue),
    recurringMonthlyRevenue: nonNeg(i.recurringMonthlyRevenue),
    variableCostPerSale: nonNeg(i.variableCostPerSale),
    recurringFulfillmentCost: nonNeg(i.recurringFulfillmentCost),
    fixedExpenses: nonNeg(i.fixedExpenses),
    advertising: nonNeg(i.advertising),
    customerAcquisitionCost: nonNeg(i.customerAcquisitionCost),
    contractorExpenses: nonNeg(i.contractorExpenses),
    employeeExpenses: nonNeg(i.employeeExpenses),
    softwareExpenses: nonNeg(i.softwareExpenses),
    aiExpenses: nonNeg(i.aiExpenses),
    paymentFeePct: pct(i.paymentFeePct, 100),
    churnRatePct: pct(i.churnRatePct, 100),
    monthlyGrowthPct: growth,
    refundRatePct: pct(i.refundRatePct, 100),
    ownerCompensation: nonNeg(i.ownerCompensation),
    taxReservePct: pct(i.taxReservePct, 100),
  };
}

/** Projects month by month. Revenue, gross profit, operating profit and cash flow are kept separate. */
export function projectFinance(rawInputs: FinanceInputs, months: number, scenario: ScenarioName = 'base'): MonthRow[] {
  const inputs = applyScenario(sanitizeInputs(rawInputs), scenario);
  const price = inputs.price;
  const refundRate = inputs.refundRatePct / 100;
  const feeRate = inputs.paymentFeePct / 100;
  const churn = inputs.churnRatePct / 100;
  const taxRate = inputs.taxReservePct / 100;
  const growth = inputs.monthlyGrowthPct / 100;
  const baseSubs = price > 0 ? (inputs.recurringMonthlyRevenue > 0 ? inputs.recurringMonthlyRevenue / price : inputs.customers) : 0;
  let active = baseSubs;
  let cumulative = 0;
  const rows: MonthRow[] = [];
  const opex = inputs.fixedExpenses + inputs.advertising + inputs.contractorExpenses + inputs.employeeExpenses + inputs.softwareExpenses + inputs.aiExpenses;

  for (let m = 1; m <= months; m++) {
    const newCustomers = inputs.salesVolume * Math.pow(1 + growth, m - 1);
    const churned = active * churn;
    const activeEnd = Math.max(0, active - churned + (price > 0 ? newCustomers : 0));
    const recurringRevenue = price > 0 ? activeEnd * price : 0;
    const oneTimeRevenue = newCustomers * inputs.averageOrderValue;
    const grossRevenue = recurringRevenue + oneTimeRevenue;
    const refunds = grossRevenue * refundRate;
    const netRevenue = grossRevenue - refunds;
    const cogs = newCustomers * inputs.variableCostPerSale + (price > 0 ? activeEnd * inputs.recurringFulfillmentCost : 0);
    const paymentFees = grossRevenue * feeRate;
    const grossProfit = netRevenue - cogs - paymentFees;
    const operatingProfit = grossProfit - opex;
    const preTaxProfit = operatingProfit - inputs.ownerCompensation;
    const taxReserve = Math.max(0, preTaxProfit) * taxRate;
    const afterTaxCashFlow = preTaxProfit - taxReserve;
    cumulative = (m === 1 ? -inputs.startupInvestment : cumulative) + afterTaxCashFlow;
    rows.push({
      month: m,
      newCustomers,
      activeSubscribers: activeEnd,
      recurringRevenue,
      oneTimeRevenue,
      grossRevenue,
      refunds,
      netRevenue,
      cogs,
      paymentFees,
      grossProfit,
      operatingExpenses: opex,
      operatingProfit,
      ownerCompensation: inputs.ownerCompensation,
      preTaxProfit,
      taxReserve,
      afterTaxCashFlow,
      cumulativeCashFlow: cumulative,
    });
    active = activeEnd;
  }
  return rows;
}

export function summarizeFinance(rawInputs: FinanceInputs, rows: MonthRow[], scenario: ScenarioName = 'base'): FinanceSummary {
  const inputs = applyScenario(sanitizeInputs(rawInputs), scenario);
  const first = rows[0];
  const annualRows = rows.slice(0, 12);
  const annualRevenue = annualRows.reduce((s, r) => s + r.grossRevenue, 0);
  const annualOperatingProfit = annualRows.reduce((s, r) => s + r.operatingProfit, 0);

  const full = rows.length >= 36 ? rows : projectFinance(sanitizeInputs(rawInputs), 36, scenario);
  const recoveryAny = full.find((r) => r.cumulativeCashFlow >= 0);

  // Break-even uses month-1 steady-state unit economics.
  const netRevenueRatio = first.grossRevenue > 0 ? first.netRevenue / first.grossRevenue : 0;
  const variableRatio = first.grossRevenue > 0 ? first.cogs / first.grossRevenue : 0;
  const feeRatio = first.grossRevenue > 0 ? first.paymentFees / first.grossRevenue : 0;
  const contributionRatio = netRevenueRatio - variableRatio - feeRatio;
  const fixedCash = first.operatingExpenses + inputs.ownerCompensation;
  const breakEvenPossible = contributionRatio > 0 && first.grossRevenue > 0;
  const breakEvenRevenue = breakEvenPossible ? fixedCash / contributionRatio : null;
  const payingUnits = first.activeSubscribers + first.newCustomers;
  const revenuePerUnit = payingUnits > 0 ? first.grossRevenue / payingUnits : 0;
  const breakEvenCustomers = breakEvenRevenue !== null && revenuePerUnit > 0 ? breakEvenRevenue / revenuePerUnit : null;

  let ltv: number | null = null;
  if (inputs.price > 0) {
    const monthlyContribution = inputs.price * (1 - inputs.refundRatePct / 100) * (1 - inputs.paymentFeePct / 100) - inputs.recurringFulfillmentCost;
    const effectiveChurn = Math.max(inputs.churnRatePct / 100, 1 / 36);
    ltv = Math.max(0, monthlyContribution) * Math.min(36, 1 / effectiveChurn);
  } else if (inputs.averageOrderValue > 0) {
    ltv = Math.max(0, inputs.averageOrderValue * (1 - inputs.refundRatePct / 100) * (1 - inputs.paymentFeePct / 100) - inputs.variableCostPerSale);
  }
  const cac = inputs.customerAcquisitionCost;

  return {
    monthlyGrossRevenue: first.grossRevenue,
    monthlyGrossProfit: first.grossProfit,
    monthlyOperatingExpenses: first.operatingExpenses,
    monthlyOperatingProfit: first.operatingProfit,
    estimatedCashFlow: first.afterTaxCashFlow,
    profitMargin: first.grossRevenue > 0 ? (first.operatingProfit / first.grossRevenue) * 100 : 0,
    annualRevenue,
    annualOperatingProfit,
    breakEvenRevenue,
    breakEvenCustomers,
    recoveryPeriodMonths: recoveryAny ? recoveryAny.month : null,
    ltv,
    cac,
    ltvCacRatio: ltv !== null && cac > 0 ? ltv / cac : null,
    ownerCompensation: inputs.ownerCompensation,
    afterTaxCashFlow: first.afterTaxCashFlow,
    breakEvenPossible,
  };
}

export function buildGrowthSeries(rows: MonthRow[]) {
  return rows.map((r) => ({
    ...r,
    monthLabel: `M${r.month}`,
    expenses: r.cogs + r.paymentFees + r.operatingExpenses + r.ownerCompensation,
    totalProfit: r.operatingProfit,
  }));
}

export function formatMoney(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000 && digits === 0) return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
  return `${sign}$${abs.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function formatNumber(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatPct(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${value.toFixed(digits)}%`;
}

export const SCENARIO_LABELS: Record<ScenarioName, string> = {
  conservative: 'Conservative',
  base: 'Base',
  optimistic: 'Optimistic',
};
