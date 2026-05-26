import { type ReactNode, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { FEATURE_LABELS, type FeatureKey } from '@/lib/featurePlans';

// Route-level gate. If the current user's plan doesn't include `feature`,
// redirects to a context-appropriate destination with a Romanian toast.
//
//   plan_required        → /planuri?highlight=<key>  (default upgrade path)
//   no_subscription      → /planuri                  (Layer 1 territory — defensive)
//   disabled_by_override → /dashboard                (admin disabled, upgrade won't help)
//
// Toast + navigate are colocated in one effect so the toast is registered
// in the global toast store BEFORE the route changes and this component
// unmounts (avoids a Navigate-vs-useEffect race).

interface FeatureGuardProps {
  feature: FeatureKey;
  children: ReactNode;
}

export function FeatureGuard({ feature, children }: FeatureGuardProps) {
  const { allowed, isLoading, reason, minPlan } = useFeatureGate(feature);
  const { toast } = useToast();
  const navigate = useNavigate();
  const denied = !isLoading && !allowed;

  useEffect(() => {
    if (!denied) return;
    const label = FEATURE_LABELS[feature];

    if (reason === 'no_subscription') {
      toast({
        title: 'Necesită un abonament activ',
        description: 'Te-am redirecționat la pagina cu planuri.',
      });
      navigate('/planuri', { replace: true });
      return;
    }

    if (reason === 'disabled_by_override') {
      toast({
        title: `${label?.title ?? 'Această funcție'} a fost dezactivată`,
        description: 'Contactează administratorul dealership-ului.',
      });
      navigate('/dashboard', { replace: true });
      return;
    }

    // Default: plan_required → upgrade path
    toast({
      title: `${label?.title ?? 'Această funcție'} este în planul ${minPlan ?? label?.minPlan ?? 'superior'}`,
      description: 'Te-am redirecționat la pagina cu planuri.',
    });
    navigate(`/planuri?highlight=${encodeURIComponent(feature)}`, { replace: true });
  }, [denied, feature, reason, minPlan, toast, navigate]);

  if (isLoading || denied) return null;
  return <>{children}</>;
}
