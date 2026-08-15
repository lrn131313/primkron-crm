import { type ReactNode, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { FEATURE_LABELS, type FeatureKey } from '@/lib/featurePlans';

/**
 * Portarul de rută: dacă planul dealerului nu include funcţia, îl mută în altă
 * parte şi îi SPUNE de ce.
 *
 *   plan_required        → /planuri?highlight=<key>  (drumul spre planul mai mare)
 *   no_subscription      → /planuri                  (n-are abonament deloc)
 *   disabled_by_override → /dashboard                (oprit de administrator)
 *
 * Mesajul şi mutarea stau în acelaşi efect, ca mesajul să fie înregistrat
 * ÎNAINTE ca ruta să se schimbe şi componenta să dispară.
 *
 * ## 🟥 De ce nu mai foloseşte `useToast`
 *
 * Măsurat pe 15 aug 2026: **mesajele astea nu se vedeau niciodată.** Aplicaţia
 * are DOUĂ sisteme de notificări, iar portarul scria în cel greşit:
 *
 * | sistem | cine scrie în el | cine îl arată |
 * |---|---|---|
 * | `sonner` | 641 de locuri | `<Sonner />` din `App.tsx` |
 * | shadcn (`@/hooks/use-toast`) | DOAR fişierul ăsta | **nimeni** |
 *
 * Al doilea e o magazie: `toast({...})` punea mesajul pe raft, dar
 * `<Toaster />`-ul care goleşte raftul nu era randat nicăieri. E ca şi cum ai
 * lăsa un bilet într-o cutie poştală pe care n-o deschide nimeni.
 *
 * Ce vedea dealerul: apăsa „Facturi" în meniu şi se trezea pe tabloul de bord,
 * **fără un cuvânt**. Cel mai rău caz era `disabled_by_override` — acolo nici
 * pagina de destinaţie n-are ce explica (pagina de planuri măcar aprinde
 * cartonaşul cerut, prin `?highlight=`).
 *
 * Cele patru fişiere ale sistemului mort au fost şterse odată cu reparaţia, ca
 * să nu mai poată nimeni scrie într-o cutie zidită. Firul care ţine minte:
 * `src/test/portarulChiarVorbeste.test.tsx`.
 */

interface FeatureGuardProps {
  feature: FeatureKey;
  children: ReactNode;
}

export function FeatureGuard({ feature, children }: FeatureGuardProps) {
  const { allowed, isLoading, reason, minPlan } = useFeatureGate(feature);
  const navigate = useNavigate();
  const denied = !isLoading && !allowed;

  useEffect(() => {
    if (!denied) return;
    const label = FEATURE_LABELS[feature];

    if (reason === 'no_subscription') {
      toast.warning('Necesită un abonament activ', {
        description: 'Te-am redirecționat la pagina cu planuri.',
      });
      navigate('/planuri', { replace: true });
      return;
    }

    if (reason === 'disabled_by_override') {
      toast.warning(`${label?.title ?? 'Această funcție'} a fost dezactivată`, {
        description: 'Contactează administratorul dealership-ului.',
      });
      navigate('/dashboard', { replace: true });
      return;
    }

    // Default: plan_required → upgrade path
    toast.info(
      `${label?.title ?? 'Această funcție'} este în planul ${minPlan ?? label?.minPlan ?? 'superior'}`,
      { description: 'Te-am redirecționat la pagina cu planuri.' }
    );
    navigate(`/planuri?highlight=${encodeURIComponent(feature)}`, { replace: true });
  }, [denied, feature, reason, minPlan, navigate]);

  if (isLoading || denied) return null;
  return <>{children}</>;
}
