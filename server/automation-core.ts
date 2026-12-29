import type { AutomationTask, Idea } from '../src/types';

export interface AutoDraft {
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

export type AutoBuilder = (idea: Idea) => AutoDraft[];

export function autoGroup(category: string): string {
  if (category.includes('AI-Powered')) return 'ai';
  if (category.includes('Digital')) return 'digital';
  if (category.includes('Human Leverage')) return 'leverage';
  if (category.includes('Software')) return 'software';
  if (category.includes('Local')) return 'local';
  if (category.includes('Hybrid')) return 'hybrid';
  return 'service';
}

export function makeAuto(idea: Idea, index: number, d: AutoDraft): AutomationTask {
  return { id: `${idea.id}-auto-${index + 1}`, ...d };
}

export function finishAuto(idea: Idea, drafts: AutoDraft[]): AutomationTask[] {
  return drafts.map((d, i) => makeAuto(idea, i, d));
}
