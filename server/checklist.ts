import type { ChecklistPhase, Idea } from '../src/types';
import { materialize, partOne } from './checklist-part1';
import { partTwo } from './checklist-part2';

export function buildChecklist(idea: Idea): ChecklistPhase[] {
  return materialize(idea, [...partOne(idea), ...partTwo(idea)]);
}
