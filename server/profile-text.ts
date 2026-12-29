import type { BusinessProfile, Idea } from '../src/types';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const isRemote = (i: Idea) => i.features.includes('remote');
const isRecurring = (i: Idea) => i.subScores.recurring >= 70;
const isPhysical = (i: Idea) => i.features.includes('no-inventory') === false || i.businessTypes.includes('Local') || i.businessTypes.includes('Mobile service');

export function howItWorks(i: Idea) {
  const recurring = isRecurring(i);
  return [
    { step: 1, title: 'Customers discover the offer', detail: `${cap(i.acquisition)} Use one primary channel first. Track every conversation in a simple pipeline so you know which message creates interest.` },
    { step: 2, title: 'Customers purchase', detail: recurring ? `The buyer chooses a plan starting around ${i.priceLabel}. Send a simple proposal or checkout link, collect the first payment and confirm the start date in writing.` : `The buyer accepts a quote starting around ${i.priceLabel}. Send a written scope, collect a deposit where suitable and confirm the delivery date.` },
    { step: 3, title: 'Orders and intake are processed', detail: `After payment, the buyer completes a short intake form. The answers create a delivery checklist for ${i.targetCustomer} and reveal missing details before work starts.` },
    { step: 4, title: 'The product or service is delivered', detail: `${i.solution} Delivery follows a written checklist so a trained assistant or contractor can repeat the result without the owner rebuilding the process each time.` },
    { step: 5, title: 'Customer support is handled', detail: 'A shared inbox and help page answer routine questions. Billing issues, complaints and low-confidence AI drafts go to a human owner or team lead.' },
    { step: 6, title: 'Revenue is collected', detail: recurring ? 'Automatic invoices or subscription billing collect the monthly fee. A payment processor handles cards and sends receipts. Reconcile payouts weekly.' : 'Send an invoice or checkout link at the agreed milestone. A payment processor handles cards and sends receipts. Follow up on unpaid invoices on a set schedule.' },
    { step: 7, title: 'Recurring payments work', detail: recurring ? 'The monthly plan renews automatically. Before each renewal, send a short value report that shows what was delivered. Track failed payments and cancellations.' : 'Recurring revenue is not automatic in this model. Offer a monthly care, reporting or priority plan to turn repeat work into a predictable payment.' },
    { step: 8, title: 'Customers are retained', detail: 'Set a clear outcome and review it at fixed points. Ask for feedback after the first delivery, fix problems quickly and ask satisfied customers for a review or referral.' },
    { step: 9, title: 'The business scales', detail: isPhysical(i) ? 'Document the service checklist, add vetted local contractors in one area, then expand to the next area only after quality and demand are proven.' : 'Document the workflow, add a trained assistant or contractor for repeat tasks and use software to keep quality consistent as customer count grows.' },
  ];
}

export function marketSection(i: Idea) {
  const remote = isRemote(i);
  return {
    industryOverview: `${i.industry}: ${i.description} This overview is a planning summary, not a verified industry report.`,
    demand: `${i.demandSummary} Demand score in this model is ${i.subScores.demand}/100, an estimate. Verify it with interviews and local search checks.`,
    customerNeeds: [i.customerProblem, 'A fast, clear response', 'Predictable pricing and scope', 'Low risk when trying a new provider', 'Proof that the work was completed'],
    buyingBehavior: i.customerSegment === 'B2B' ? 'Business buyers compare a few trusted options, ask for proof or a referral and usually need a short conversation before paying. A low-risk paid pilot often works better than a large first contract.' : 'Consumers buy when the result is easy to understand, the price feels fair and the risk is low. Reviews, clear examples and a simple start process matter.',
    trends: [
      'More small buyers expect fast digital replies and self-service booking. Treat this as a hypothesis to check with real customers.',
      'AI tools make first drafts, summaries and routine replies cheaper. Buyers still pay for accuracy, setup and accountability.',
      'Niche specialists can compete with generalists when their offer names the customer and outcome clearly.',
    ],
    competitorCategories: ['Generalist agencies or freelancers', 'DIY tools and templates', 'Large platforms serving many industries', 'Doing nothing or using an internal admin process'],
    advantages: [`Clear niche: ${i.targetCustomer}.`, `Defined offer: ${i.solution}`, `Positioning: ${i.usp}`, `Modeled margin of ${i.margin}% gives room for a paid pilot and referral incentives.`],
    entryBarriers: [i.skill === 'Beginner' ? 'Skill barrier is low, so speed and trust matter more than features.' : `Requires ${i.skill.toLowerCase()} skill, so allow time to learn or partner with someone who has it.`, 'Buyers need proof before they pay.', 'A reliable delivery checklist must exist before delegating.', 'Tool costs are low, but poor setup can waste weeks.'],
    saturation: `Competition is labeled ${i.competitionLevel}. ${i.competitionLevel === 'High' ? 'Differentiate with a narrow customer type and a specific result.' : 'There appears to be room for a focused local or niche offer, but verify live competitors before launch.'}`,
    gaps: ['A faster first response than busy generalists', 'Transparent, productized pricing', 'Done-for-you setup instead of a tool the buyer must learn', 'Consistent reporting that proves the result'],
    seasonality: i.features.includes('year-round') ? 'Demand is assumed to be year-round. Confirm any slow months using past inquiries from similar businesses.' : 'Demand is likely seasonal. Plan cash reserves for the off-season and test an off-season offer.',
    geography: remote ? 'Delivery can be remote, so the market is not limited to one city. Choose one region or time zone at first to keep calls and support practical.' : 'Demand is local. Start in one city or service area, measure drive time and build referral density before expanding.',
    evidenceNote: 'No live market statistics, competitor prices or demand data are verified here. Treat this section as a structured hypothesis and complete the validation experiments before spending significantly.',
  };
}

export function customerSection(i: Idea) {
  return {
    idealType: i.targetCustomer,
    demographics: i.customerSegment === 'B2B' ? 'Owner, manager or operator in the named industry. They control a small budget, value reliability and have little spare admin time.' : 'Individuals or households who feel the problem often enough to search for a solution and can pay the stated price.',
    painPoints: [i.customerProblem, 'Previous solutions take too much time to set up.', 'Unclear pricing or inconsistent follow-through.', 'No one owns the task when the owner is busy.'],
    motivations: ['Save time or recover lost revenue', 'Look professional to their own customers', 'Reduce risk and mental load', 'Get a clear result without a long learning curve'],
    objections: [
      { objection: 'It costs too much.', response: `Start with a small paid pilot and compare the price with the value of one recovered customer or saved hour.` },
      { objection: 'We already handle this internally.', response: 'Ask what happens during busy weeks and who owns the task when the owner is unavailable. Offer one measurable test.' },
      { objection: 'Will AI or an assistant get it wrong?', response: 'Explain the approval step, quality checks and escalation rules. Never promise zero mistakes.' },
      { objection: 'I need to think about it.', response: 'Agree on one concrete next step, such as a 15-minute review of their current process next week.' },
    ],
    purchasingBehavior: isRecurring(i) ? 'Buyers prefer a low-risk start, then continue when they see monthly value. Early cancellations often come from slow setup or unclear results.' : 'Buyers compare the total price and risk before committing. A written scope and a clear delivery date reduce hesitation.',
    whereToFind: i.targetCustomer.includes('owner') ? ['Local business directories and maps', 'Industry associations and trade groups', 'LinkedIn searches by role and city', 'Referrals from complementary suppliers'] : ['Search communities where the problem is discussed', 'Review sites used by the customer', 'Partner newsletters and local groups', 'Referrals from satisfied pilot customers'],
    decisionProcess: ['Notice the problem during a busy week', 'Search or ask a peer for a recommendation', 'Compare one to three options', 'Ask about price, risk and turnaround', 'Start with a small pilot or first job'],
    channels: [i.acquisition, 'Direct one-to-one outreach with a specific audit or useful observation', 'Referral partners who already serve the same customer', 'One focused local or niche content page'],
    salesApproach: `Use a short discovery call. Ask about the last time the problem happened, what it cost and what they tried. Then describe one relevant outcome, the price range and a small first step. Do not claim guaranteed results.`,
  };
}

export function modelSection(i: Idea) {
  const recurring = isRecurring(i);
  return {
    sells: i.solution,
    buyer: i.targetCustomer,
    price: i.priceLabel,
    frequency: i.billingFrequency,
    delivery: `${i.businessModel}. ${isPhysical(i) ? 'Delivery includes an on-site or local coordination step.' : 'Delivery is handled remotely through software, calls and shared documents.'}`,
    profitMechanism: `Revenue comes from ${recurring ? 'repeat monthly payments' : 'one-time sales or commissions'}. Gross profit is revenue minus refunds, payment fees and direct delivery costs. Operating profit subtracts overhead such as software, ads and admin. The estimated range is ${money(i.profitLow)}–${money(i.profitHigh)} per month at ${i.monthlyOverhead ? money(i.monthlyOverhead) : '$0'} overhead, before owner pay and tax.`,
    recurringLogic: recurring ? 'The offer solves an ongoing job, so a monthly plan feels natural. Automate billing, send a short value report before renewal and contact customers who stop using the service.' : 'This model does not naturally recur. Add a maintenance, reporting or priority plan that customers keep paying for after the first result.',
    upsells: ['Faster turnaround or priority support', 'An additional location, team or service line', 'Extra reporting or a quarterly review', 'Done-for-you setup for new team members'],
    crossSells: ['A complementary service from the same trusted provider', 'A partner referral with disclosed commission or fee', 'A quarterly training or strategy session'],
    premiumPackages: i.tiers.filter((t) => t.name === 'Premium' || t.name === 'Enterprise').map((t) => `${t.name} at ${money(t.price)}/mo: ${t.features.slice(-2).join(' and ')}`),
  };
}

export function startupSection(i: Idea) {
  const alloc = [0.3, 0.2, 0.1, 0.1, 0.3];
  const names = ['Software, AI and automation setup', 'Website, domain and payment setup', 'Brand assets and sample materials', 'Registration, contracts and initial admin', 'First-month marketing and working capital'];
  const notes = ['Essential tools only. Use monthly plans and free tiers during the pilot.', 'A simple one-page site and professional email are enough for the first sale.', 'Optional at first. A clean document template and simple logo can be added later.', 'Essential. Rules vary by country and structure. Check official sources or a qualified adviser.', 'Essential reserve for outreach and delivery costs before revenue arrives.'];
  const amounts = alloc.map((a) => Math.round((i.startupCost * a) / 5) * 5);
  amounts[4] = i.startupCost - amounts.slice(0, 4).reduce((s, n) => s + n, 0);
  const items = names.map((item, idx) => ({ item, cost: amounts[idx], essential: idx !== 2, note: notes[idx] }));
  const remote = isRemote(i);
  return {
    items,
    total: i.startupCost,
    registration: 'Check your local rules for business registration, tax registration and any sector-specific permit. This app does not provide legal advice.',
    structure: 'Many first-time operators begin as a sole proprietor and move to a limited company as revenue and risk grow. Compare liability, tax and admin cost with a local adviser.',
    equipment: isPhysical(i) ? ['Phone and computer', 'Service-specific tools listed in your delivery checklist', 'Basic safety and job-protection supplies', 'Transport or route plan'] : ['Reliable computer or laptop', 'Headset with microphone', 'Quiet workspace and backup internet'],
    software: ['Professional email and calendar', 'Form and document tools', 'Shared inbox or simple help desk', 'Payment processor', 'Spreadsheet or lightweight CRM', 'Password manager and backups'],
    aiTools: ['AI writing or chat assistant for drafts and summaries', 'Meeting transcription if calls are part of sales', 'Automation platform such as Make or Zapier', 'Keep a human approval step for customer-facing output'],
    website: remote ? 'A one-page website with a clear offer, proof, FAQ and one call to action is enough. Add a booking or checkout link. Do not build a large site before the first sale.' : 'A simple local website with service area, before-and-after examples, price ranges, FAQ and a click-to-call button. Add a booking or quote form.',
    domain: 'Choose a short name that is easy to say on a call. Check that the matching social handle is free. A .com is helpful but not required.',
    payments: 'Use a payment processor that supports invoices, cards and recurring billing in your country. Test a real transaction before launch.',
    insurance: i.features.includes('no-license') ? 'General liability or professional liability may be wise as you grow. Check requirements with a local insurer before on-site or high-risk work.' : 'Insurance is likely required for this model. Confirm general liability, professional indemnity or workers’ coverage with a licensed local insurer.',
    licensing: i.features.includes('no-license') ? 'No specialized license is assumed, but zoning, privacy, tax and advertising rules still apply. Verify with your local authority.' : 'This model may need a trade, cleaning, care, food, transport or similar permit. Do not start paid work until the local requirements are confirmed in writing.',
    skills: [i.skill === 'Beginner' ? 'Basic computer skills and clear writing' : `Working skill level: ${i.skill}`, 'Short discovery calls', 'Simple spreadsheet bookkeeping', 'Checklist-based delivery'],
    accounts: ['Business email', 'Payment processor', 'Domain and website', 'Calendar and scheduling', 'Form builder', 'Accounting or income tracker'],
    marketingMaterials: ['One-page offer summary', 'Simple pricing sheet or proposal template', 'Two or three examples or a sample audit', 'A short email or message sequence', 'A one-page FAQ'],
    workingCapital: `${money(items[4].cost)} is reserved for the first month of marketing and delivery. Keep 2–3 months of overhead in reserve when possible.`,
  };
}

export function expenseSection(i: Idea) {
  const o = i.monthlyOverhead;
  const software = Math.round(o * 0.35);
  const ai = Math.round(o * 0.15);
  const ads = Math.round(o * 0.15);
  const admin = Math.max(0, o - software - ai - ads);
  const items = [
    { category: 'Software subscriptions and hosting', amount: software, note: 'Email, forms, scheduling, website, help desk and payment tools.' },
    { category: 'AI usage costs', amount: ai, note: 'Model calls, transcription and automation platform usage. Scale with volume.' },
    { category: 'Advertising and lead sources', amount: ads, note: 'Start small. Shift budget only to channels that produce conversations.' },
    { category: 'Admin, accounting, insurance and communication', amount: admin, note: 'Phone, bookkeeping, insurance and small admin costs.' },
    { category: 'Virtual assistants, contractors and employees', amount: 0, note: 'Not in the base overhead. Add when capacity is full and the workflow is documented. See the Human Leverage Planner.' },
  ];
  return { items, total: o };
}

export function riskList(i: Idea): BusinessProfile['risks'] {
  return [
    { category: 'Financial risk', description: `Revenue may arrive slower than planned while the $${i.startupCost.toLocaleString()} startup cost and $${i.monthlyOverhead.toLocaleString()} monthly overhead are already spent.`, mitigation: 'Run a paid pilot before buying more tools. Keep 2–3 months of overhead in reserve and review cash weekly.', severity: i.risk },
    { category: 'Market risk', description: 'Buyers may not see the problem as urgent, or may prefer a cheaper alternative.', mitigation: 'Interview five target customers and test one paid offer before building the full service. Track why prospects say no.', severity: (i.subScores.demand < 72 ? 'High' : i.risk) as Idea['risk'] },
    { category: 'Operational risk', description: 'Delivery quality can vary when the owner is busy or a contractor steps in.', mitigation: 'Use a written checklist, photo proof or review step for every delivery. Sample quality weekly.', severity: i.competitionLevel === 'High' ? 'High' : 'Moderate' },
    { category: 'Legal and regulatory', description: 'Registration, privacy, contract, licensing or advertising rules may apply to this model.', mitigation: 'Check official local sources and use a written agreement. Never promise results you cannot control.', severity: i.features.includes('no-license') ? 'Moderate' : 'High' },
    { category: 'Customer acquisition risk', description: 'The planned channel may produce too few qualified conversations or cost more than expected.', mitigation: `Test two outreach messages with 25 targeted prospects. Measure cost per conversation and cost per paying customer. ${i.acquisition}`, severity: i.competitionLevel === 'High' ? 'High' : 'Moderate' },
    { category: 'Technology dependency', description: 'CRM, scheduling, payment or automation tools can change pricing, fail or limit integrations.', mitigation: 'Use mainstream tools, export your data regularly and document a manual fallback for critical steps.', severity: 'Moderate' },
    { category: 'AI reliability risk', description: 'AI drafts can be wrong, incomplete or inappropriate for a sensitive customer conversation.', mitigation: 'Keep human approval for customer-facing output. Never send legal, medical, financial or complaint replies without review.', severity: i.subScores.automation >= 85 ? 'Moderate' : 'Low' },
    { category: 'Competition', description: `Existing providers may have more reviews, lower prices or stronger relationships. Competition is labeled ${i.competitionLevel}.`, mitigation: `Lead with a narrow niche and a clear promise: ${i.usp}`, severity: i.competitionLevel === 'High' ? 'High' : 'Moderate' },
    { category: 'Revenue concentration', description: 'A small number of early clients may make up most of the revenue. Losing one can hurt badly.', mitigation: 'Track the largest client share monthly. Aim for no client above 25–30% of revenue after the first few months.', severity: 'High' },
    { category: 'Customer retention risk', description: 'Customers may cancel if value is unclear, setup is slow or a cheaper option appears.', mitigation: 'Deliver a quick first win, send a simple value report before renewal and ask leaving customers for one honest reason.', severity: i.subScores.recurring >= 85 ? 'Moderate' : 'High' },
  ];
}
