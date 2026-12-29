import type { Idea } from '../src/types';
import { makeSeedIdea, type SeedCore } from './seed-core';
import { AI_SEEDS } from './seed-ai';
import { DIGITAL_SEEDS } from './seed-digital';
import { SERVICE_SEEDS } from './seed-service';
import { SOFTWARE_SEEDS } from './seed-software';
import { LEVERAGE_SEEDS } from './seed-leverage';
import { LOCAL_SEEDS } from './seed-local';
import { HYBRID_SEEDS } from './seed-hybrid';

const ALL_SEEDS: SeedCore[] = [
  ...AI_SEEDS,
  ...DIGITAL_SEEDS,
  ...SERVICE_SEEDS,
  ...SOFTWARE_SEEDS,
  ...LEVERAGE_SEEDS,
  ...LOCAL_SEEDS,
  ...HYBRID_SEEDS,
];

export const SEED_IDEAS: Idea[] = ALL_SEEDS.map(makeSeedIdea);

export function validateSeedCatalog(): void {
  const ids = new Set<string>();
  for (const idea of SEED_IDEAS) {
    if (ids.has(idea.id)) throw new Error(`Duplicate seed idea id: ${idea.id}`);
    ids.add(idea.id);
    if (idea.revenueLow > idea.revenueHigh) throw new Error(`Invalid revenue range: ${idea.id}`);
    if (idea.profitLow > idea.profitHigh) throw new Error(`Invalid profit range: ${idea.id}`);
    if (idea.profitHigh > idea.revenueHigh) throw new Error(`Profit exceeds revenue: ${idea.id}`);
  }
}
