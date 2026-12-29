export type Risk = 'Low' | 'Moderate' | 'High';

export interface Weights {
  profit: number;
  startup: number;
  overhead: number;
  automation: number;
  leverage: number;
  scalability: number;
  recurring: number;
  demand: number;
  competition: number;
  launch: number;
  sustainability: number;
}

export type SubScores = Weights;
export type WeightKey = keyof Weights;

export interface PricingTier {
  name: 'Basic' | 'Professional' | 'Premium' | 'Enterprise' | string;
  price: number;
  features: string[];
  benefits: string[];
  fulfillmentCost: number;
  margin: number;
  idealCustomer: string;
  upgrade: string;
}

export interface AutomationTask {
  id: string;
  category: string;
  task: string;
  manualWorkflow: string;
  automatedWorkflow: string;
  trigger: string;
  tools: string[];
  integrations: string[];
  setupSteps: string[];
  setupCost: number;
  monthlyCost: number;
  hoursSaved: number;
  financialBenefit: string;
  humanApproval: string;
  failureHandling: string;
  maintenance: string;
  steps: string[];
}

export interface Role {
  id: string;
  position: string;
  type: 'Owner' | 'Virtual Assistant' | 'Freelancer' | 'Contractor' | 'Employee' | 'Agency';
  responsibilities: string[];
  skills: string[];
  hourlyCost: number;
  monthlyCost: number;
  hours: number;
  priority: number;
  training: string;
  expectations: string;
  qualityControl: string;
}

export interface FinanceInputs {
  startupInvestment: number;
  price: number;
  customers: number;
  salesVolume: number;
  averageOrderValue: number;
  recurringMonthlyRevenue: number;
  variableCostPerSale: number;
  recurringFulfillmentCost: number;
  fixedExpenses: number;
  advertising: number;
  customerAcquisitionCost: number;
  contractorExpenses: number;
  employeeExpenses: number;
  softwareExpenses: number;
  aiExpenses: number;
  paymentFeePct: number;
  churnRatePct: number;
  monthlyGrowthPct: number;
  refundRatePct: number;
  ownerCompensation: number;
  taxReservePct: number;
}

export interface Idea {
  id: string;
  ownerId: string | null;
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
  priceLabel: string;
  billingFrequency: string;
  startupCost: number;
  monthlyOverhead: number;
  revenueLow: number;
  revenueHigh: number;
  profitLow: number;
  profitHigh: number;
  margin: number;
  automation: number;
  ownerHours: number;
  risk: Risk;
  skill: 'No experience required' | 'Beginner' | 'Intermediate' | 'Advanced';
  launchDays: number;
  timeToProfit: string;
  acquisition: string;
  competitionLevel: 'Low' | 'Moderate' | 'High';
  demandSummary: string;
  features: string[];
  subScores: SubScores;
  tiers: PricingTier[];
  financeDefaults: FinanceInputs;
  source: 'seed' | 'ai' | 'optimized';
  prompt?: string;
  parentId?: string;
  optimizationNotes?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface BusinessProfile {
  overview: {
    model: string;
    industry: string;
    audience: string;
    problem: string;
    solution: string;
    usp: string;
    summary: string;
  };
  howItWorks: { step: number; title: string; detail: string }[];
  market: {
    industryOverview: string;
    demand: string;
    customerNeeds: string[];
    buyingBehavior: string;
    trends: string[];
    competitorCategories: string[];
    advantages: string[];
    entryBarriers: string[];
    saturation: string;
    gaps: string[];
    seasonality: string;
    geography: string;
    evidenceNote: string;
  };
  targetCustomer: {
    idealType: string;
    demographics: string;
    painPoints: string[];
    motivations: string[];
    objections: { objection: string; response: string }[];
    purchasingBehavior: string;
    whereToFind: string[];
    decisionProcess: string[];
    channels: string[];
    salesApproach: string;
  };
  businessModel: {
    sells: string;
    buyer: string;
    price: string;
    frequency: string;
    delivery: string;
    profitMechanism: string;
    recurringLogic: string;
    upsells: string[];
    crossSells: string[];
    premiumPackages: string[];
  };
  startup: {
    items: { item: string; cost: number; essential: boolean; note: string }[];
    total: number;
    registration: string;
    structure: string;
    equipment: string[];
    software: string[];
    aiTools: string[];
    website: string;
    domain: string;
    payments: string;
    insurance: string;
    licensing: string;
    skills: string[];
    accounts: string[];
    marketingMaterials: string[];
    workingCapital: string;
  };
  monthlyExpenses: { items: { category: string; amount: number; note: string }[]; total: number };
  revenueScenarios: {
    name: string;
    customers: number;
    revenue: number;
    expenses: number;
    profit: number;
    assumptions: string;
  }[];
  automation: AutomationTask[];
  leverage: {
    roles: Role[];
    hiringOrder: string[];
    sop: string[];
    qualityControl: string[];
    metrics: string[];
    ownerResponsibilities: string[];
  };
  risks: { category: string; description: string; mitigation: string; severity: Risk }[];
  scaling: {
    stage: string;
    customers: number;
    revenue: number;
    staffing: string;
    marketing: string;
    automation: string;
    expenses: number;
    operations: string;
    ownerTime: string;
  }[];
  validation: ValidationAssessment;
}

export interface ValidationCheck {
  question: string;
  status: 'Assumption' | 'Evidence needed' | 'AI estimate';
  rationale: string;
}

export interface ValidationAssessment {
  score: number;
  checks: ValidationCheck[];
  keyAssumptions: string[];
  biggestUnknowns: string[];
  experiments: { name: string; method: string; budget: number; duration: string; success: string; failure: string }[];
  testingBudget: number;
  successCriteria: string[];
  failureCriteria: string[];
  nextStep: string;
  note: string;
}

export interface ChecklistItem {
  id: string;
  title: string;
  instructions: string[];
  cost: string;
  time: string;
  tools: string[];
  dependencies: string[];
}

export interface ChecklistPhase {
  id: string;
  phase: number;
  name: string;
  items: ChecklistItem[];
}

export interface Project {
  id: string;
  ownerId: string;
  ideaId: string;
  ideaName: string;
  name: string;
  description: string;
  status: string;
  launchDate: string | null;
  notes: string;
  checklist: Record<string, boolean>;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  assignee: string;
  deadline: string | null;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'Low' | 'Medium' | 'High';
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  contextIdeaId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface PlanSection {
  chapterNumber: number;
  title: string;
  content: string;
  source: 'ai' | 'template' | 'edited';
  updatedAt: string;
}

export interface BusinessPlan {
  id: string;
  ownerId: string;
  ideaId: string;
  ideaName: string;
  title: string;
  sections: PlanSection[];
  createdAt: string;
  updatedAt: string;
}

export interface AutomationRecord extends AutomationTask {
  projectId?: string;
  status: 'Planned' | 'In Progress' | 'Implemented' | 'Testing' | 'Active' | 'Needs Improvement';
}

export interface Recommendation {
  key: string;
  label: string;
  idea: Idea;
  score: number;
  reason: string;
}
