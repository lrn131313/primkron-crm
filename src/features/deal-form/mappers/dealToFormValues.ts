import type { DealFormValues } from '@/features/deal-form/schema';
import { PIPELINE_STAGES, type PipelineDeal } from '@/hooks/usePipeline';

export const normalizeDealStage = (stage?: string | null) =>
  stage && PIPELINE_STAGES.some((item) => item.value === stage) ? stage : 'nou';

export const getStageProbability = (stage: string) =>
  PIPELINE_STAGES.find((item) => item.value === stage)?.probability ?? 10;

export const dealToFormValues = (deal: PipelineDeal): DealFormValues => {
  const resolvedStage = normalizeDealStage(deal.stage);

  return {
    customer_id: deal.customer_id,
    car_id: deal.car_id || null,
    assigned_to: deal.assigned_to,
    stage: resolvedStage,
    expected_price: deal.expected_price,
    probability_percentage: deal.probability_percentage,
    source: deal.source || null,
    priority: deal.priority || 'medium',
    follow_up_date: deal.follow_up_date || null,
    loss_reason: deal.loss_reason || null,
  };
};

export const createDealFormDefaultValues = ({
  defaultStage,
  defaultCustomerId,
  defaultCarId,
  assignedTo,
}: {
  defaultStage: string;
  defaultCustomerId?: string;
  defaultCarId?: string;
  assignedTo: string;
}): DealFormValues => {
  const resolvedStage = normalizeDealStage(defaultStage);

  return {
    customer_id: defaultCustomerId || '',
    car_id: defaultCarId || null,
    assigned_to: assignedTo,
    stage: resolvedStage,
    expected_price: null,
    probability_percentage: getStageProbability(resolvedStage),
    source: null,
    priority: 'medium',
    follow_up_date: null,
    loss_reason: null,
  };
};
