import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { FEATURE_LABELS, type FeatureKey } from '@/lib/featurePlans';
import { LockedBadge } from './LockedBadge';

// Wraps content that requires a specific feature. Renders children when
// the feature is allowed; otherwise renders a sized lock screen with a
// CTA to /planuri?highlight=<feature-key>.
//
// Variants:
//   full   — large card centered (URL-direct gated routes)
//   tab    — medium card (inside a detail-page tab content area)
//   widget — compact card (inside a dashboard widget slot)

interface FeatureLockProps {
  feature: FeatureKey;
  variant?: 'full' | 'tab' | 'widget';
  children: ReactNode;
}

export function FeatureLock({ feature, variant = 'tab', children }: FeatureLockProps) {
  const { allowed, isLoading, minPlan } = useFeatureGate(feature);
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Skeleton className="h-32 w-full max-w-md" />
      </div>
    );
  }

  if (allowed) return <>{children}</>;

  const label = FEATURE_LABELS[feature];
  const padY = variant === 'full' ? 'py-16' : variant === 'tab' ? 'py-10' : 'py-4';
  const iconSize = variant === 'widget' ? 'sm' : variant === 'tab' ? 'md' : 'lg';
  const titleClass = variant === 'widget' ? 'text-sm font-medium' : 'text-lg font-semibold';
  const descClass = variant === 'widget' ? 'text-xs' : 'text-sm';

  const onCta = () => navigate(`/planuri?highlight=${encodeURIComponent(feature)}`);

  return (
    <div className={`flex flex-col items-center justify-center text-center ${padY} px-4 gap-3`}>
      <LockedBadge size={iconSize} />
      <div className="max-w-md">
        <h3 className={titleClass}>
          {label.title} este în planul {minPlan ?? label.minPlan}
        </h3>
        <p className={`text-muted-foreground mt-1 ${descClass}`}>{label.description}</p>
      </div>
      <Button onClick={onCta} size={variant === 'widget' ? 'sm' : 'default'}>
        Vezi planurile →
      </Button>
    </div>
  );
}
