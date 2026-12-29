import type { Idea, PlanSection } from '../src/types';
import { makePlanContext, PLAN_CHAPTERS } from './plan-core';
import { PART1 } from './plan-part1';
import { PART2 } from './plan-part2';
import { PART3 } from './plan-part3';

const BUILDERS = { ...PART1, ...PART2, ...PART3 };

export function templateChapter(idea: Idea, chapterNumber: number): string {
  const meta = PLAN_CHAPTERS.find((c) => c.chapterNumber === chapterNumber);
  const builder = BUILDERS[chapterNumber];
  if (!meta || !builder) throw new Error(`Unknown chapter ${chapterNumber}`);
  return builder(makePlanContext(idea));
}

export function templatePlan(idea: Idea): PlanSection[] {
  const now = new Date().toISOString();
  return PLAN_CHAPTERS.map((c) => ({
    chapterNumber: c.chapterNumber,
    title: c.title,
    content: templateChapter(idea, c.chapterNumber),
    source: 'template' as const,
    updatedAt: now,
  }));
}

export function chapterTitle(n: number): string {
  return PLAN_CHAPTERS.find((c) => c.chapterNumber === n)?.title ?? `Chapter ${n}`;
}
