import type { AutomationTask, Idea } from '../src/types';
import { autoGroup, finishAuto, type AutoBuilder } from './automation-core';
import { buildAiAutomation } from './auto-ai';
import { buildDigitalAutomation } from './auto-digital';
import { buildServiceAutomation } from './auto-service';
import { buildSoftwareAutomation } from './auto-software';
import { buildLeverageAutomation } from './auto-leverage';
import { buildLocalAutomation } from './auto-local';
import { buildHybridAutomation } from './auto-hybrid';

const BUILDERS: Record<string, AutoBuilder> = {
  ai: buildAiAutomation,
  digital: buildDigitalAutomation,
  service: buildServiceAutomation,
  software: buildSoftwareAutomation,
  leverage: buildLeverageAutomation,
  local: buildLocalAutomation,
  hybrid: buildHybridAutomation,
};

export function buildAutomationTasks(idea: Idea): AutomationTask[] {
  const builder = BUILDERS[autoGroup(idea.category)] ?? buildServiceAutomation;
  return finishAuto(idea, builder(idea));
}
