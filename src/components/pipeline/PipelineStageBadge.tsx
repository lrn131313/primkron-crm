import { Badge } from '@/components/ui/badge';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';
import { cn } from '@/lib/utils';

interface PipelineStageBadgeProps {
  stage: string | null;
  className?: string;
}

const stageStyles: Record<string, string> = {
  nou: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-950 dark:text-slate-300 dark:border-slate-800',
  contactat:
    'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  interesat:
    'bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-950 dark:text-cyan-300 dark:border-cyan-800',
  oferta_trimisa:
    'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-950 dark:text-yellow-300 dark:border-yellow-800',
  negociere:
    'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  castigat:
    'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  pierdut:
    'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
};

export const PipelineStageBadge = ({ stage, className }: PipelineStageBadgeProps) => {
  const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
  const label = stageInfo?.label ?? stage ?? 'Necunoscut';
  const style = stage ? stageStyles[stage] : stageStyles.nou;

  return (
    <Badge variant="outline" className={cn('rounded-md', style, className)}>
      {label}
    </Badge>
  );
};
