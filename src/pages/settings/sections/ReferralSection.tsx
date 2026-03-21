import { Clock, Copy, Gift, Link, Trophy, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const STEPS = [
  {
    icon: Link,
    title: 'Trimite link-ul tău unic unui prieten',
    description: 'Copiază link-ul de recomandare și trimite-l unui alt dealership.',
  },
  {
    icon: UserPlus,
    title: 'Prietenul se înregistrează pe Primkron',
    description: 'Dealership-ul recomandat își creează un cont folosind link-ul tău.',
  },
  {
    icon: Trophy,
    title: 'Amândoi primiți 1 lună gratuită',
    description: 'După activarea contului, ambele dealership-uri primesc beneficiul.',
  },
];

const ReferralSection = () => {
  return (
    <div className="space-y-6">
      {/* Recomandă Primkron */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Gift className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Recomandă Primkron</CardTitle>
          </div>
          <CardDescription>
            Invită alte dealership-uri și primiți beneficii amândoi.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Input
              value="https://primkron.ro/ref/..."
              disabled
              className="rounded-md font-mono text-sm"
            />
            <Button variant="outline" className="rounded-md shrink-0" disabled>
              <Copy className="h-4 w-4 mr-1.5" />
              Copiază
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Cum funcționează */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Cum funcționează</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <div key={step.title} className="flex flex-col items-center text-center gap-2 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <span className="text-sm font-bold">{i + 1}</span>
                </div>
                <step.icon className="h-5 w-5 text-muted-foreground" />
                <p className="text-sm font-medium">{step.title}</p>
                <p className="text-xs text-muted-foreground">{step.description}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Recompense */}
      <Card className="rounded-md border-emerald-300 bg-emerald-50 dark:border-emerald-700 dark:bg-emerald-950/30">
        <CardContent className="flex items-center gap-3 py-5">
          <Trophy className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div>
            <p className="text-sm font-medium text-emerald-800 dark:text-emerald-200">
              1 lună gratuită pentru tine și prietenul tău
            </p>
            <p className="text-xs text-emerald-600 dark:text-emerald-400">
              Recompensa se aplică automat după activarea contului recomandat.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Istoric recomandări */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Istoric recomandări</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Gift className="h-10 w-10 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Nu ai recomandări încă.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default ReferralSection;
