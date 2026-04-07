import { PIPELINE_STAGES } from '@/hooks/usePipeline';

export const DEFAULT_STAGNATION_THRESHOLDS: Record<string, number> = {
  nou: 3,
  contactat: 5,
  interesat: 7,
  oferta_trimisa: 7,
  negociere: 10,
};

/**
 * Merge custom thresholds with defaults. Custom overrides take precedence.
 */
export function mergeThresholds(
  custom: Record<string, number> | null | undefined
): Record<string, number> {
  if (!custom) return { ...DEFAULT_STAGNATION_THRESHOLDS };
  return { ...DEFAULT_STAGNATION_THRESHOLDS, ...custom };
}

/**
 * Calculate days since a given ISO date string.
 */
export function getDaysInStage(stageChangedAt: string | null): number {
  if (!stageChangedAt) return 0;
  const changed = new Date(stageChangedAt);
  const now = new Date();
  const diffMs = now.getTime() - changed.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

/**
 * Check if a deal is stagnant (days in stage > threshold).
 */
export function isStagnant(
  stage: string | null,
  stageChangedAt: string | null,
  thresholds: Record<string, number>
): boolean {
  if (!stage || !stageChangedAt) return false;
  if (stage === 'castigat' || stage === 'pierdut') return false;
  const threshold = thresholds[stage];
  if (!threshold) return false;
  return getDaysInStage(stageChangedAt) > threshold;
}

/**
 * Get the index of a stage in the pipeline progression.
 */
export function getStageIndex(stage: string): number {
  return PIPELINE_STAGES.findIndex((s) => s.value === stage);
}

/**
 * Check if transitioning from previousStage to currentStage is a regression.
 */
export function isRegression(previousStage: string | null, currentStage: string): boolean {
  if (!previousStage) return false;
  if (previousStage === currentStage) return false;
  const prevIdx = getStageIndex(previousStage);
  const currIdx = getStageIndex(currentStage);
  if (prevIdx === -1 || currIdx === -1) return false;
  return currIdx < prevIdx;
}
