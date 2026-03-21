import { useState } from 'react';
import { ArrowLeft, Check, Crown, Rocket, Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

interface Plan {
  name: string;
  icon: typeof Star;
  monthlyPrice: number | null;
  priceLabel: string;
  seats: number;
  extraSeatPrice: number;
  features: string[];
  cta: string;
  recommended?: boolean;
  current?: boolean;
}

const PLANS: Plan[] = [
  {
    name: 'Start',
    icon: Star,
    monthlyPrice: 79,
    priceLabel: '€79',
    seats: 3,
    extraSeatPrice: 29,
    features: [
      'Dashboard',
      'Inventar',
      'Clienți',
      'Lead-uri',
      'Documente',
      'Calendar',
      '1 punct de lucru',
    ],
    cta: 'Alege Start',
    current: true,
  },
  {
    name: 'Pro',
    icon: Crown,
    monthlyPrice: 199,
    priceLabel: '€199',
    seats: 8,
    extraSeatPrice: 25,
    features: [
      'Totul din Start +',
      'Rapoarte avansate',
      'Automatizări',
      'e-Factura',
      'Service',
      '3 puncte de lucru',
      'Suport prioritar',
    ],
    cta: 'Alege Pro',
    recommended: true,
  },
  {
    name: 'Business',
    icon: Rocket,
    monthlyPrice: null,
    priceLabel: 'De la €399',
    seats: 20,
    extraSeatPrice: 20,
    features: [
      'Totul din Pro +',
      'API access',
      'Puncte de lucru nelimitate',
      'Manager dedicat',
      'SLA garantat',
      'Onboarding personalizat',
    ],
    cta: 'Contactează-ne',
  },
];

const SETUP_TIERS = [
  {
    name: 'Start Rapid',
    price: '€500',
    features: ['Configurare inițială', 'Import date', 'Training 2h'],
  },
  {
    name: 'Implementare Pro',
    price: '€1.250',
    features: ['Configurare completă', 'Import date', 'Training 4h', '2 săptămâni suport'],
  },
  {
    name: 'Parteneriat Strategic',
    price: '€2.000+',
    features: ['Custom workflows', 'Integrări custom', 'Training echipă', 'Suport dedicat 1 lună'],
  },
];

function formatPrice(monthlyPrice: number | null, annual: boolean): string {
  if (monthlyPrice === null) return 'De la €399';
  if (annual) {
    const annualMonthly = Math.round((monthlyPrice * 10) / 12);
    return `€${annualMonthly}`;
  }
  return `€${monthlyPrice}`;
}

const PricingPage = () => {
  const navigate = useNavigate();
  const [annual, setAnnual] = useState(false);

  return (
    <div className="container mx-auto max-w-6xl px-4 py-8">
      {/* Back link */}
      <Button
        variant="ghost"
        className="mb-6 rounded-md -ml-2"
        onClick={() => navigate('/settings/plan')}
      >
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Înapoi la setări
      </Button>

      {/* Header */}
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Planuri și prețuri</h1>
        <p className="text-muted-foreground mt-2">
          Alege planul potrivit pentru dealership-ul tău.
        </p>
      </div>

      {/* Billing toggle */}
      <div className="flex items-center justify-center gap-3 mb-8">
        <Label htmlFor="billing-toggle" className="text-sm cursor-pointer">
          Lunar
        </Label>
        <Switch id="billing-toggle" checked={annual} onCheckedChange={setAnnual} />
        <Label htmlFor="billing-toggle" className="text-sm cursor-pointer">
          Anual
        </Label>
        {annual && (
          <Badge variant="secondary" className="ml-1 text-xs">
            Economisești 2 luni
          </Badge>
        )}
      </div>

      {/* Plan cards */}
      <div className="grid gap-6 md:grid-cols-3 mb-12">
        {PLANS.map((plan) => {
          const price = formatPrice(plan.monthlyPrice, annual);
          const isRecommended = plan.recommended;

          return (
            <Card
              key={plan.name}
              className={`rounded-md relative flex flex-col ${
                isRecommended ? 'border-primary shadow-lg ring-1 ring-primary/20' : ''
              }`}
            >
              {isRecommended && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-primary text-primary-foreground rounded-md px-3">
                    Recomandat
                  </Badge>
                </div>
              )}
              <CardHeader className="pb-4 pt-6">
                <div className="flex items-center gap-2">
                  <plan.icon className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">{plan.name}</CardTitle>
                </div>
                <div className="mt-3">
                  <span className="text-3xl font-bold">{price}</span>
                  {plan.monthlyPrice !== null && (
                    <span className="text-muted-foreground text-sm"> / lună</span>
                  )}
                </div>
                <CardDescription className="mt-1">
                  {plan.seats} utilizatori incluși · €{plan.extraSeatPrice}/utilizator extra
                </CardDescription>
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
                  {plan.current ? (
                    <Button variant="outline" className="w-full rounded-md" disabled>
                      Planul tău actual
                    </Button>
                  ) : (
                    <Button
                      variant={isRecommended ? 'default' : 'outline'}
                      className="w-full rounded-md"
                      disabled
                    >
                      {plan.cta}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Setup fee section */}
      <Card className="rounded-md mb-12">
        <CardHeader>
          <CardTitle className="text-lg">Taxă de configurare (setup fee)</CardTitle>
          <CardDescription>
            Pachete de implementare pentru a te ajuta să pornești rapid.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            {SETUP_TIERS.map((tier) => (
              <div key={tier.name} className="rounded-md border p-4 space-y-3">
                <div>
                  <p className="font-medium text-sm">{tier.name}</p>
                  <p className="text-lg font-bold text-primary">{tier.price}</p>
                </div>
                <ul className="space-y-1.5">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <Check className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Contact */}
      <div className="text-center text-sm text-muted-foreground">
        <p>
          Ai întrebări? Contactează-ne:{' '}
          <a href="mailto:sales@primkron.ro" className="text-primary underline underline-offset-4">
            sales@primkron.ro
          </a>
        </p>
      </div>
    </div>
  );
};

export default PricingPage;
