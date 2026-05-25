import { type ReactNode, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { FEATURE_LABELS, type FeatureKey } from '@/lib/featurePlans';

// Route-level gate. If the current user's plan doesn't include `feature`,
// redirects to /planuri?highlight=<feature> with a Romanian toast.
// While loading, renders null (outer SubscriptionGate already shows skeleton).

interface FeatureGuardProps {
  feature: FeatureKey;
  children: ReactNode;
}

export function FeatureGuard({ feature, children }: FeatureGuardProps) {
  const { allowed, isLoading, minPlan } = useFeatureGate(feature);
  const { toast } = useToast();
  const denied = !isLoading && !allowed;

  useEffect(() => {
    if (!denied) return;
    const label = FEATURE_LABELS[feature];
    toast({
      title: `${label.title} este în planul ${minPlan ?? label.minPlan}`,
      description: 'Te-am redirecționat la pagina cu planuri.',
    });
  }, [denied, feature, minPlan, toast]);

  if (isLoading) return null;
  if (!allowed) {
    return <Navigate to={`/planuri?highlight=${encodeURIComponent(feature)}`} replace />;
  }
  return <>{children}</>;
}
