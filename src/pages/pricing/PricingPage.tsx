import { ArrowLeft, Check, Crown, ExternalLink, Rocket, Sparkles, Star } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { FEATURE_LABELS, type FeatureKey } from '@/lib/featurePlans';
import { LINK_PRETURI } from '@/lib/marketingLinks';

interface Plan {
  // Internal id maps to DB subscription_plans.code (basic|premium|enterprise).
  id: 'basic' | 'premium' | 'enterprise';
  name: string;
  icon: typeof Star;
  monthlyPriceEur: number;
  // Included seats. `null` = unlimited.
  seats: number | null;
  extraSeatPriceEur: number | null;
  features: string[];
  cta: string;
  recommended?: boolean;
}

// Sursa de adevăr: PLANS-SPEC.md în SITE PREZENTARE PRIMKRON.
// 3 tier-uri publice: Silver / Gold / Platinum (49 / 79 / 99 € + TVA / lună).
// Trial 15 zile · 5 utilizatori incluși pentru Silver+Gold (+5€ extra) ·
// Platinum nelimitat fără supliment.
const PLANS: Plan[] = [
  {
    id: 'basic',
    name: 'Silver',
    icon: Star,
    monthlyPriceEur: 49,
    seats: 5,
    extraSeatPriceEur: 5,
    features: [
      'Gestionare Clienți (PF + PJ, validare CUI ANAF)',
      'Gestionare Stoc & vehicule',
      'Gestionare Lead-uri',
      'Raport Activitate',
      'Raport Intrastat',
      'Suport email — răspuns în 24h',
    ],
    cta: 'Alege Silver',
  },
  {
    id: 'premium',
    name: 'Gold',
    icon: Crown,
    monthlyPriceEur: 79,
    seats: 5,
    extraSeatPriceEur: 5,
    features: [
      'Tot din Silver',
      'Test Drive & programări',
      'Emitere documente: CVCS, ofertă, PVR',
      'Task-uri pentru echipă',
      'Mesaje interne',
      'Migrare date',
      'Suport email 4h + telefon Lu–Sâ, 9–18',
    ],
    cta: 'Alege Gold',
    recommended: true,
  },
  {
    id: 'enterprise',
    name: 'Platinum',
    icon: Rocket,
    monthlyPriceEur: 99,
    seats: null,
    extraSeatPriceEur: null,
    features: [
      'Tot din Gold',
      'Service & comenzi de lucru',
      'Facturare & e-Factura ANAF + e-Transport',
      'Alerte automate RCA & ITP',
      'Utilizatori nelimitați (fără supliment)',
      'Manager de cont dedicat · SLA 99,9%',
      'Suport telefon 24/7',
    ],
    cta: 'Alege Platinum',
  },
];

// Maps the FeatureKey's display tier ('Gold' | 'Platinum') back to the
// internal plan id used by the PLANS list above so the highlight pass
// can locate the matching card. (FEATURE_LABELS lives in featurePlans.ts
// and uses display names; PLANS here uses DB codes.)
const PLAN_ID_BY_TIER: Record<'Gold' | 'Platinum', Plan['id']> = {
  Gold: 'premium',
  Platinum: 'enterprise',
};

function isFeatureKey(value: string | null): value is FeatureKey {
  return value !== null && value in FEATURE_LABELS;
}

const PricingPage = () => {
  const navigate = useNavigate();
  const { data: sub } = useSubscriptionStatus();
  const currentPlanId = sub?.planCode as Plan['id'] | undefined;

  // Slice 9 — `?highlight=module.<key>` deep-links from FeatureLock /
  // FeatureGuard / RPC-blocked toasts. Render an amber ring + banner on
  // the plan card that unlocks the requested feature.
  const [params] = useSearchParams();
  const highlightParam = params.get('highlight');
  const highlightKey: FeatureKey | null = isFeatureKey(highlightParam) ? highlightParam : null;
  const highlightLabel = highlightKey ? FEATURE_LABELS[highlightKey] : null;
  const highlightedPlanId: Plan['id'] | null = highlightLabel
    ? PLAN_ID_BY_TIER[highlightLabel.minPlan]
    : null;

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      {/* Back link */}
      <Button
        variant="ghost"
        className="mb-6 rounded-md -ml-2"
        onClick={() => navigate('/setari/plan')}
      >
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Înapoi la setări
      </Button>

      {/* Header */}
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Planuri și prețuri</h1>
        <p className="text-muted-foreground mt-2">
          Alege planul potrivit pentru dealership-ul tău. Anulezi oricând.
        </p>
      </div>

      {/* Plan cards */}
      <div className="grid gap-6 md:grid-cols-3 mb-12">
        {PLANS.map((plan) => {
          const isRecommended = plan.recommended;
          const isCurrent = plan.id === currentPlanId;
          // Highlight wins over recommended/current borders to make the
          // deep-link affordance unmistakable. Current-plan emerald ring
          // still renders inside the card via the badge below.
          const isHighlighted = plan.id === highlightedPlanId;
          const seatLine =
            plan.seats === null
              ? 'Utilizatori nelimitați (fără supliment)'
              : `${plan.seats} utilizatori incluși · +€${plan.extraSeatPriceEur} / utilizator extra`;

          return (
            <Card
              key={plan.id}
              className={`rounded-md relative flex flex-col ${
                isHighlighted
                  ? 'border-amber-500 ring-2 ring-amber-500/50 shadow-lg'
                  : isCurrent
                    ? 'border-emerald-500 ring-2 ring-emerald-500/40'
                    : isRecommended
                      ? 'border-primary shadow-lg ring-1 ring-primary/20'
                      : ''
              }`}
            >
              {isHighlighted && highlightLabel ? (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-amber-500 text-white rounded-md px-3 flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />
                    Recomandat pentru tine
                  </Badge>
                </div>
              ) : isCurrent ? (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-emerald-600 text-white rounded-md px-3">
                    Planul tău actual
                  </Badge>
                </div>
              ) : (
                isRecommended && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <Badge className="bg-primary text-primary-foreground rounded-md px-3">
                      Cel mai popular
                    </Badge>
                  </div>
                )
              )}
              <CardHeader className="pb-4 pt-6">
                <div className="flex items-center gap-2">
                  <plan.icon className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                </div>
                {isHighlighted && highlightLabel && (
                  <p className="text-xs text-amber-700 dark:text-amber-400 font-medium mt-1">
                    ← Deblochează „{highlightLabel.title}"
                  </p>
                )}
                <div className="mt-3">
                  <span className="text-3xl font-bold">€{plan.monthlyPriceEur}</span>
                  <span className="text-muted-foreground text-sm"> + TVA / lună</span>
                </div>
                <CardDescription className="mt-1">{seatLine}</CardDescription>
              </CardHeader>

              <CardContent className="flex-1 flex flex-col">
                <ul className="space-y-2.5 flex-1">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm">
                      <Check className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-6">
                  {isCurrent ? (
                    <Button variant="outline" className="w-full rounded-md" disabled>
                      Planul tău actual
                    </Button>
                  ) : (
                    /* Butonul ducea nicăieri: era `disabled`, fără nicio
                       explicaţie. Iar aici ajung tocmai oamenii pe care i-am
                       oprit la un modul care nu le e în plan — le arătam un zid
                       la capătul singurului drum pe care li-l lăsasem deschis.

                       Plata se face pe site, nu aici: acolo e casa de marcat
                       care chiar funcţionează (preţurile din aplicaţie duceau
                       la produse arhivate, iar Stripe le refuză textual). */
                    <Button
                      variant={isRecommended ? 'default' : 'outline'}
                      className="w-full rounded-md"
                      asChild
                    >
                      <a href={LINK_PRETURI} target="_blank" rel="noopener noreferrer">
                        {plan.cta}
                        <ExternalLink className="h-4 w-4 ml-1.5" />
                      </a>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Contact */}
      <div className="text-center text-sm text-muted-foreground">
        <p>
          Prețurile nu includ TVA. Pentru oferte custom, contactează-ne:{' '}
          <a href="mailto:sales@primkron.ro" className="text-primary underline underline-offset-4">
            sales@primkron.ro
          </a>
        </p>
      </div>
    </div>
  );
};

export default PricingPage;
