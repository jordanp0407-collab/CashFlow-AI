import type { Idea, Role } from '../src/types';
import { autoGroup } from './automation-core';

interface RoleDraft {
  position: string;
  type: Role['type'];
  responsibilities: string[];
  skills: string[];
  hourlyCost: number;
  hours: number;
  monthlyCost?: number;
  priority: number;
  training: string;
  expectations: string;
  qualityControl: string;
}

const r = (d: RoleDraft): RoleDraft => d;
const monthly = (hourly: number, hours: number) => Math.round(hourly * hours);

export function buildRoles(idea: Idea): Role[] {
  const group = autoGroup(idea.category);
  const client = idea.targetCustomer;
  const tool = idea.category.includes('AI') ? 'the AI workflow, shared inbox and client CRM' : 'the delivery checklist, shared inbox and client workspace';

  const owner: RoleDraft = r({
    position: 'Owner / Account Lead', type: 'Owner',
    responsibilities: ['Approve new clients and scope', 'Own sales conversations and renewals', 'Review exceptions and quality flags', 'Check weekly cash-flow numbers', 'Improve offers and pricing'],
    skills: ['Offer knowledge', 'Sales conversation', 'Basic spreadsheet finance', 'Clear written communication'],
    hourlyCost: 0, hours: Math.round(idea.ownerHours * 4.33), monthlyCost: 0, priority: 1,
    training: 'Read the business profile, SOP library and first-week launch plan before selling.',
    expectations: 'Spend owner time on sales, quality review and improvements, not repetitive admin.',
    qualityControl: 'Weekly 30-minute review of pipeline, delivery exceptions, cash flow and one client outcome.',
  });

  const dashes: Record<string, RoleDraft[]> = {
    ai: [
      r({ position: 'Automation Support VA', type: 'Virtual Assistant', responsibilities: ['Monitor the approval queue for AI drafts', 'Update client FAQs and routing rules', 'Prepare monthly performance reports', 'Follow up on missing client information'], skills: ['Clear English writing', 'Comfort with spreadsheets', 'Basic prompt editing', 'Checklist discipline'], hourlyCost: 9, hours: 12, priority: 2, training: 'Two days on the workflow, approval queue and escalation rules.', expectations: 'Clear the queue twice each business day and escalate low-confidence items.', qualityControl: 'Team lead samples five handled items per week.' }),
      r({ position: 'Conversation Script Designer', type: 'Freelancer', responsibilities: ['Write and test call, chat and SMS scripts', 'Improve qualification questions', 'Update scripts after client feedback', 'Document prompt and script changes'], skills: ['Conversation design', 'Prompt writing', 'Customer research', 'Plain-language editing'], hourlyCost: 35, hours: 8, priority: 3, training: 'Walk through three client accounts and the script style guide.', expectations: 'Deliver tested script updates within five business days.', qualityControl: 'Owner reviews and test-calls every script before release.' }),
      r({ position: 'Implementation Contractor', type: 'Contractor', responsibilities: ['Configure new client workflows', 'Test calendar, inbox and CRM connections', 'Complete the launch checklist with the client', 'Hand over clean documentation'], skills: ['Workflow tools such as Make or Zapier', 'Calendar and CRM setup', 'Structured testing', 'Client communication'], hourlyCost: 40, hours: 10, priority: 4, training: 'Shadow two implementations and pass the setup test.', expectations: 'Complete setup within the promised onboarding window with zero untested connections.', qualityControl: 'Owner signs off on the go-live checklist.' }),
      r({ position: 'Overflow Monitoring Partner', type: 'Agency', responsibilities: ['Cover after-hours approval alerts', 'Handle overflow support tickets', 'Follow the same escalation runbook', 'Report incidents within one hour'], skills: ['Documented support process', 'Secure access controls', 'Incident reporting'], hourlyCost: 0, hours: 0, monthlyCost: 650, priority: 5, training: 'Share runbook, escalation matrix and test tickets.', expectations: 'Respond within the agreed service window.', qualityControl: 'Monthly review of incidents and response times.' }),
    ],
    digital: [
      r({ position: 'Member Support VA', type: 'Virtual Assistant', responsibilities: ['Answer access and billing questions', 'Tag and report common issues', 'Welcome new members in the community', 'Maintain the help page'], skills: ['Friendly writing', 'Help desk basics', 'Payment platform basics', 'Organization'], hourlyCost: 8, hours: 10, priority: 2, training: 'One day on the library, help page and refund policy.', expectations: 'Reply within one business day; escalate refunds and complaints.', qualityControl: 'Owner reviews weekly ticket themes and five replies.' }),
      r({ position: 'Content Production Freelancer', type: 'Freelancer', responsibilities: ['Draft templates and guides from the content calendar', 'Format files in brand templates', 'Revise based on member requests', 'Check links and usability'], skills: ['Niche knowledge or strong research', 'Template design', 'Editing', 'File organization'], hourlyCost: 28, hours: 10, priority: 3, training: 'Review the style guide, top ten resources and quality checklist.', expectations: 'Deliver two reviewed resources per week or the agreed sprint scope.', qualityControl: 'Owner or niche reviewer checks accuracy and usefulness before release.' }),
      r({ position: 'Community Moderator', type: 'Contractor', responsibilities: ['Welcome new members', 'Answer routine questions', 'Collect resource requests', 'Flag complaints and refund risks'], skills: ['Community tone', 'Clear writing', 'Basic problem solving'], hourlyCost: 18, hours: 6, priority: 4, training: 'Community guidelines and escalation examples.', expectations: 'Respond to new posts within 24 hours on weekdays.', qualityControl: 'Owner reviews flagged threads and a weekly sentiment summary.' }),
      r({ position: 'Niche Expert Reviewer', type: 'Freelancer', responsibilities: ['Review resources for accuracy', 'Add practical examples', 'Flag outdated or risky advice', 'Suggest high-value additions'], skills: ['Direct experience in the niche', 'Editing', 'Attention to detail'], hourlyCost: 55, hours: 2, priority: 5, training: 'Review checklist and two previous resources.', expectations: 'Return a written review within three business days.', qualityControl: 'Owner keeps review notes for each published resource.' }),
    ],
    service: [
      r({ position: 'Client Onboarding VA', type: 'Virtual Assistant', responsibilities: ['Review intake forms', 'Send welcome messages and reminders', 'Create client workspaces', 'Keep the task board current'], skills: ['Clear writing', 'Calendar and form tools', 'Checklist discipline'], hourlyCost: 8, hours: 14, priority: 2, training: 'One day on intake, workspace templates and tone.', expectations: 'Every signed client receives access and a kickoff date within one business day.', qualityControl: 'Owner reviews the onboarding board twice a week.' }),
      r({ position: 'Delivery Specialist', type: 'Freelancer', responsibilities: ['Complete the core service work', 'Record delivery notes and proof', 'Flag scope changes before doing extra work', 'Meet the agreed turnaround'], skills: ['Role-specific technical skill', 'Client communication', 'Time management', 'Documentation'], hourlyCost: 32, hours: 14, priority: 3, training: 'Shadow one delivery and complete one supervised job.', expectations: 'Meet scope, quality checklist and deadline for each assigned task.', qualityControl: 'Owner samples one completed task per client per month.' }),
      r({ position: 'Overflow Delivery Contractor', type: 'Contractor', responsibilities: ['Take overflow jobs when capacity is full', 'Follow the same quality checklist', 'Send brief status updates', 'Return clean handover notes'], skills: ['Same core service skill', 'Reliability', 'Independent work'], hourlyCost: 35, hours: 8, priority: 4, training: 'Complete the paid test job and review the SOP library.', expectations: 'Accept jobs only within the promised capacity window.', qualityControl: 'Every overflow deliverable passes the owner’s checklist.' }),
      r({ position: 'Overflow Agency Partner', type: 'Agency', responsibilities: ['Handle peak demand or specialist tasks', 'Sign confidentiality and quality terms', 'Provide a named contact', 'Report hours and outcomes'], skills: ['Documented process', 'Backup staff', 'Relevant specialism'], hourlyCost: 0, hours: 0, monthlyCost: 900, priority: 5, training: 'Share SOPs and run one small paid test.', expectations: 'Meet the agreed response and quality terms.', qualityControl: 'Quarterly review and per-project acceptance check.' }),
    ],
    software: [
      r({ position: 'Support VA', type: 'Virtual Assistant', responsibilities: ['Triage support tickets', 'Answer how-to questions from the help center', 'Reproduce reported bugs', 'Update ticket status'], skills: ['Technical curiosity', 'Clear writing', 'Structured troubleshooting'], hourlyCost: 10, hours: 12, priority: 2, training: 'Product walkthrough, help center and bug reproduction steps.', expectations: 'First response within one business day; bugs reproduced with steps.', qualityControl: 'Weekly review of tickets older than 48 hours.' }),
      r({ position: 'Product Developer', type: 'Freelancer', responsibilities: ['Build and maintain the application', 'Fix confirmed bugs', 'Review security and backups', 'Document releases'], skills: ['Frontend and backend development', 'Database design', 'Testing', 'Security basics'], hourlyCost: 55, hours: 14, priority: 3, training: 'Code and architecture walkthrough; access only to needed systems.', expectations: 'Ship small tested releases on the agreed schedule.', qualityControl: 'Owner checks acceptance criteria; no direct production changes without a backup.' }),
      r({ position: 'QA Tester', type: 'Contractor', responsibilities: ['Test new features against acceptance criteria', 'Check billing and signup flows', 'Record bugs with clear steps', 'Re-test fixes'], skills: ['Exploratory testing', 'Attention to detail', 'Clear bug reports'], hourlyCost: 25, hours: 4, priority: 4, training: 'Test checklist and top five user journeys.', expectations: 'Every release has a completed test checklist before launch.', qualityControl: 'Owner reviews critical-path test results before release.' }),
      r({ position: 'Customer Success Contractor', type: 'Contractor', responsibilities: ['Run activation check-ins for new accounts', 'Collect feedback themes', 'Flag accounts at risk', 'Suggest help articles'], skills: ['Product knowledge', 'Empathetic communication', 'Basic analytics'], hourlyCost: 28, hours: 6, priority: 5, training: 'Product training and onboarding checklist.', expectations: 'Contact every new account in week one and log the outcome.', qualityControl: 'Monthly review of activation and churn reasons.' }),
    ],
    leverage: [
      r({ position: 'Recruiting VA', type: 'Virtual Assistant', responsibilities: ['Post job listings', 'Screen applications against the rubric', 'Schedule interviews', 'Keep the applicant pipeline updated'], skills: ['Structured screening', 'Interview coordination', 'Careful record keeping'], hourlyCost: 9, hours: 14, priority: 2, training: 'Rubric, job descriptions, interview questions and record-keeping rules.', expectations: 'Provide three qualified candidates per open role within five business days.', qualityControl: 'Owner interviews every shortlisted candidate and records the decision reason.' }),
      r({ position: 'Team Lead', type: 'Contractor', responsibilities: ['Assign work to specialists', 'Run quality audits', 'Coach workers on flags', 'Own weekly client status reports'], skills: ['People management', 'Quality review', 'Client communication', 'Process improvement'], hourlyCost: 28, hours: 20, priority: 3, training: 'Shadow the owner for two weeks and lead one account under review.', expectations: 'All client deliverables pass the scorecard and reports arrive on time.', qualityControl: 'Owner reviews client health and audit results weekly.' }),
      r({ position: 'Delivery Specialist', type: 'Contractor', responsibilities: ['Complete assigned client work', 'Follow the SOP and checklist', 'Log hours and task status', 'Raise blockers early'], skills: ['Role-specific skill', 'Reliability', 'Written communication', 'Time tracking'], hourlyCost: 14, hours: 30, priority: 4, training: 'Onboarding course, SOP library and a paid test task.', expectations: 'Pass the first quality audit at 90% or higher and submit on time.', qualityControl: 'Team lead audits five items per month; replacement after two failed improvement plans.' }),
      r({ position: 'Backup Bench Partner', type: 'Agency', responsibilities: ['Provide replacement workers within an agreed window', 'Pre-screen substitutes', 'Cover vacation and peak demand', 'Follow client confidentiality terms'], skills: ['Established recruiting pipeline', 'Documented onboarding', 'Contract coverage'], hourlyCost: 0, hours: 0, monthlyCost: 750, priority: 5, training: 'Share role scorecards and client confidentiality rules.', expectations: 'Provide a suitable replacement within three business days.', qualityControl: 'Trial task and 30-day performance review for every replacement.' }),
    ],
    local: [
      r({ position: 'Scheduling VA', type: 'Virtual Assistant', responsibilities: ['Call or message new requests', 'Book visits into the calendar', 'Send reminders and payment links', 'Update the job sheet'], skills: ['Phone confidence', 'Calendar tools', 'Friendly writing', 'Organization'], hourlyCost: 8, hours: 12, priority: 2, training: 'Service area, price ranges and booking rules.', expectations: 'Every request gets a response within two business hours.', qualityControl: 'Owner reviews next-day schedule and any custom quote requests.' }),
      r({ position: 'Field Service Contractor', type: 'Contractor', responsibilities: ['Perform the on-site service', 'Take before-and-after photos', 'Collect payment or confirm payment link', 'Report extra issues with a quote'], skills: ['Relevant trade skill', 'Reliability', 'Customer service', 'Insurance and local permits where required'], hourlyCost: 38, hours: 16, priority: 3, training: 'Ride-along on two jobs and sign the quality and safety checklist.', expectations: 'Arrive in the promised window and complete the service checklist.', qualityControl: 'Owner reviews photos on every job for the first month.' }),
      r({ position: 'Local Field Helper', type: 'Contractor', responsibilities: ['Assist on larger jobs', 'Prepare supplies and site protection', 'Capture photos and notes', 'Clean the work area'], skills: ['Physical fitness', 'Dependability', 'Basic customer courtesy'], hourlyCost: 22, hours: 10, priority: 4, training: 'Safety orientation and helper checklist.', expectations: 'Be on time and complete assigned checklist items.', qualityControl: 'Lead contractor signs off after each job.' }),
      r({ position: 'Overflow Service Partner', type: 'Agency', responsibilities: ['Take jobs outside core capacity', 'Meet the same service checklist', 'Use the same booking and photo process', 'Report completion and issues'], skills: ['Licensed and insured local service', 'Reliable scheduling', 'Photo documentation'], hourlyCost: 0, hours: 0, monthlyCost: 700, priority: 5, training: 'Share service standards and do one supervised trial job.', expectations: 'Represent the brand on time and to checklist.', qualityControl: 'Owner reviews partner photos and customer feedback for every job.' }),
    ],
    hybrid: [
      r({ position: 'Partner Support VA', type: 'Virtual Assistant', responsibilities: ['Review listing forms for completeness', 'Help partners update details', 'Answer billing questions', 'Maintain the partner directory'], skills: ['Clear writing', 'Form and spreadsheet tools', 'Friendly persistence'], hourlyCost: 8, hours: 12, priority: 2, training: 'Listing rules, review queue and partner tone.', expectations: 'Every new listing is reviewed within two business days.', qualityControl: 'Owner samples five approved listings per week.' }),
      r({ position: 'Content Producer', type: 'Freelancer', responsibilities: ['Write buyer-focused articles and category pages', 'Format posts from real examples', 'Update outdated content quarterly', 'Suggest topics from partner questions'], skills: ['SEO writing', 'Interviewing', 'Fact checking', 'Editing'], hourlyCost: 28, hours: 10, priority: 3, training: 'Style guide, fact-check rules and disclosure requirements.', expectations: 'Deliver two useful, sourced pieces per week.', qualityControl: 'Owner checks facts, disclosures and claims before publishing.' }),
      r({ position: 'Demand Outreach Contractor', type: 'Contractor', responsibilities: ['Reach potential buyers or partners', 'Explain the platform honestly', 'Track outreach and replies', 'Report feedback themes'], skills: ['Outreach writing', 'Phone comfort', 'CRM tracking', 'Resilience'], hourlyCost: 22, hours: 10, priority: 4, training: 'Positioning, objection guide and anti-spam rules.', expectations: 'Create agreed conversations without misleading claims.', qualityControl: 'Owner reviews outreach lists and samples messages weekly.' }),
      r({ position: 'Marketplace Moderation Partner', type: 'Agency', responsibilities: ['Review flagged listings or messages', 'Handle after-hours abuse reports', 'Apply marketplace policy', 'Record actions and reasons'], skills: ['Policy application', 'Careful judgment', 'Written reporting'], hourlyCost: 0, hours: 0, monthlyCost: 650, priority: 5, training: 'Policy manual and ten example cases.', expectations: 'Resolve routine flags within 24 hours.', qualityControl: 'Owner reviews every account ban or payment dispute.' }),
    ],
  };

  const others = dashes[group] ?? dashes.service;
  return [owner, ...others].map((d, i) => ({
    id: `${idea.id}-role-${i + 1}`,
    position: d.position,
    type: d.type,
    responsibilities: d.responsibilities,
    skills: d.skills,
    hourlyCost: d.hourlyCost,
    monthlyCost: d.monthlyCost ?? monthly(d.hourlyCost, d.hours),
    hours: d.hours,
    priority: d.priority,
    training: d.training.replace('{tool}', tool),
    expectations: d.expectations,
    qualityControl: d.qualityControl,
  }));
}
