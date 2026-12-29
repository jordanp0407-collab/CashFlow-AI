import type { Idea, ValidationAssessment, ValidationCheck } from '../src/types';
import { clamp } from '../src/lib/scoring';

/** Rule-based preliminary assessment. It is not based on interviews or market data. */
export function buildValidation(idea: Idea): ValidationAssessment {
  let score = 45;
  if (idea.subScores.recurring >= 80) score += 6;
  if (idea.subScores.automation >= 75) score += 5;
  if (idea.startupCost <= 1000) score += 5;
  else if (idea.startupCost >= 3000) score -= 5;
  if (idea.margin >= 65) score += 5;
  if (idea.subScores.demand >= 80) score += 4;
  if (idea.competitionLevel === 'Low') score += 4;
  if (idea.competitionLevel === 'High') score -= 4;
  if (idea.ownerHours <= 10) score += 3;
  if (idea.subScores.scalability >= 80) score += 3;
  if (idea.subScores.competition >= 65) score += 2;
  if (idea.launchDays <= 14) score += 3;
  else if (idea.launchDays > 45) score -= 3;
  if (idea.skill === 'Beginner' || idea.skill === 'No experience required') score += 2;
  score = clamp(Math.round(score));

  const checks: ValidationCheck[] = [
    { question: 'Is there a real customer problem?', status: 'AI estimate', rationale: `Assumed problem: ${idea.customerProblem} Confirm it with five interviews before selling.` },
    { question: 'Are customers willing to pay?', status: 'Evidence needed', rationale: `The model assumes ${idea.priceLabel}. Only a pre-sale, deposit or paid pilot proves willingness to pay.` },
    { question: 'Can customers be reached affordably?', status: 'Evidence needed', rationale: `Proposed route: ${idea.acquisition} Measure cost per conversation and cost per customer.` },
    { question: 'Is the service profitable to deliver?', status: 'AI estimate', rationale: `Estimated margin is ${idea.margin}% before owner pay and tax. Check real vendor and labor quotes.` },
    { question: 'Is recurring revenue realistic?', status: 'AI estimate', rationale: idea.subScores.recurring >= 80 ? 'The model is built around repeat monthly payments, but churn must be measured.' : 'Repeat revenue is weak or indirect. Test a monthly plan before assuming recurring income.' },
    { question: 'Can the business be automated?', status: 'AI estimate', rationale: `Automation estimate is ${idea.automation}/100. Only mark an automation active after it is connected and tested.` },
    { question: 'Can work be delegated?', status: 'AI estimate', rationale: `Delegation estimate is ${idea.subScores.leverage}/100. Test one checklist with one contractor before hiring.` },
    { question: 'Are there legal or licensing barriers?', status: 'Evidence needed', rationale: idea.features.includes('no-license') ? 'No specialized license is assumed, but registration, privacy, contract and tax rules still apply.' : 'This model likely has licensing, insurance or trade rules. Check with your local authority before launch.' },
    { question: 'Is there sufficient competition to show demand?', status: 'AI estimate', rationale: `Competition is labeled ${idea.competitionLevel}. Competitors can show that buyers pay; check local alternatives directly.` },
    { question: 'Can the business differentiate itself?', status: 'AI estimate', rationale: `Proposed edge: ${idea.usp}` },
    { question: 'Can the business be tested cheaply?', status: 'AI estimate', rationale: `A manual pilot can usually be tested for a small fraction of the $${idea.startupCost.toLocaleString()} full startup cost.` },
  ];

  const experiments = [
    { name: 'Customer interviews', method: 'Talk to five target customers for 20 minutes. Ask about the last time the problem occurred, what they tried and what they paid. Do not pitch.', budget: 0, duration: '5–7 days', success: 'At least three describe the problem as urgent and currently spend money or time on it.', failure: 'Fewer than two care, or they say the problem is minor.' },
    { name: 'Competitor mystery shop', method: 'Contact three to five competitors as a buyer. Record price, response time, offer and weak points.', budget: 0, duration: '2–3 days', success: 'Competitors charge in your expected range and leave a clear gap you can fill.', failure: 'Prices are far below your cost floor or buyers see no difference.' },
    { name: 'Landing page test', method: 'Build one clear page with the offer and a “Request a pilot” form. Send 100–200 targeted visitors or 50 direct outreach messages.', budget: 150, duration: '7 days', success: 'At least 5% of targeted visitors request a call, or three booked conversations from 50 messages.', failure: 'No qualified requests after two rounds of clear feedback and revised messaging.' },
    { name: 'Paid pilot or pre-sale', method: 'Offer three founding-customer pilots at a discount in exchange for feedback and a testimonial if they are satisfied.', budget: 100, duration: '14 days', success: 'At least one customer pays before you build the full offer.', failure: 'Nobody pays even after three follow-ups and a lower-risk pilot offer.' },
    { name: 'Delivery dry run', method: 'Deliver the service manually for one pilot customer. Track every minute and every dollar spent.', budget: 100, duration: '7–14 days', success: 'Delivery takes less than half the price in cash cost and the customer receives a clear result.', failure: 'Delivery cost exceeds the price or takes more than three times the planned owner hours.' },
  ];

  return {
    score,
    checks,
    keyAssumptions: [
      `Customers will pay about ${idea.priceLabel}.`,
      `The offer can be delivered at roughly ${idea.margin}% margin before owner pay and tax.`,
      `The owner can reach buyers through: ${idea.acquisition}`,
      `Monthly overhead stays near $${idea.monthlyOverhead.toLocaleString()} during the test.`,
      `Demand and competition labels are planning estimates, not measured data.`,
    ],
    biggestUnknowns: [
      'Whether target customers see the problem as urgent enough to pay now.',
      'The real cost to acquire one paying customer in your city or niche.',
      'How much delivery time and money the first three customers actually consume.',
      'Whether customers stay after the first month.',
    ],
    experiments,
    testingBudget: experiments.reduce((sum, e) => sum + e.budget, 0),
    successCriteria: ['One paid pilot within 30 days', 'Delivery cost at or below 40% of price', 'At least 5/10 pilot customers say they would pay again', 'CAC below first-month gross profit'],
    failureCriteria: ['No paid pilot after 50 qualified conversations', 'Delivery cost consistently above 60% of price', 'Fewer than 3/10 pilot customers would continue', 'Owner time above 20 hours per week with no path to delegation'],
    nextStep: `Run the customer interviews and competitor mystery shop this week. Do not spend more than $150 before one customer pays.`,
    note: 'This is a preliminary rule-based assessment created from planning assumptions. It is not verified market research and not a promise of success.',
  };
}
