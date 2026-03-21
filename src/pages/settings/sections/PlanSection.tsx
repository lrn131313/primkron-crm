import { AlertTriangle, Car, CreditCard, HardDrive, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useTeamMembers } from '@/hooks/useTeamMembers';

const PlanSection = () => {
  const navigate = useNavigate();
  const { members } = useTeamMembers();
  const activeCount = members.filter((m) => m.is_active).length;
  const maxSeats = 3;
  const seatPercent = Math.min((activeCount / maxSeats) * 100, 100);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        {/* Plan Curent */}
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Planul Curent</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Trial Gratuit</span>
              <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-600">
                Activ
              </Badge>
            </div>

            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Data expirare</p>
              <p className="text-sm font-medium">31 Martie 2026</p>
            </div>

            <Button
              variant="outline"
              className="w-full rounded-md"
              onClick={() => navigate('/planuri')}
            >
              Schimbă Plan
            </Button>
          </CardContent>
        </Card>

        {/* Utilizare */}
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Utilizare</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  Locuri
                </span>
                <span className="font-medium">
                  {activeCount} / {maxSeats}
                </span>
              </div>
              <Progress value={seatPercent} className="h-2" />
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Car className="h-3.5 w-3.5" />
                Mașini
              </span>
              <span className="font-medium">24 / ∞</span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5" />
                Stocare
              </span>
              <span className="font-medium">— / —</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Trial Banner */}
      <Card className="rounded-md border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30">
        <CardContent className="flex flex-col items-center gap-3 py-6 sm:flex-row sm:justify-between">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                14 zile rămase din perioada de trial
              </p>
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Alege un plan pentru a continua să folosești Primkron.
              </p>
            </div>
          </div>
          <Button
            className="rounded-md bg-amber-600 hover:bg-amber-700 text-white"
            onClick={() => navigate('/planuri')}
          >
            Alege un plan
          </Button>
        </CardContent>
      </Card>

      {/* Anulează Abonament */}
      <Card className="rounded-md">
        <CardContent className="flex items-center justify-between py-4">
          <div>
            <p className="text-sm font-medium">Anulează Abonament</p>
            <p className="text-xs text-muted-foreground">
              Integrarea cu plăți va fi disponibilă în curând.
            </p>
          </div>
          <Button variant="outline" className="rounded-md text-destructive" disabled>
            Anulează
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default PlanSection;
