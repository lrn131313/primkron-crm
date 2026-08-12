import { BranchesTab } from '@/components/settings/BranchesTab';
import { TeamTab } from '@/components/settings/TeamTab';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { caLimitaDeLocuri, useLocurileDeAgent } from '@/hooks/useLocurileDeAgent';
import { PUNCTE_DE_LUCRU_ACTIVE } from '@/lib/features/launchScope';
import { describeSeats } from '@/lib/subscription/seats';

const TeamSection = () => {
  const { data: locuri, isLoading } = useLocurileDeAgent();
  // Cifrele vin din BAZĂ, din aceeaşi numărătoare pe care o face poarta când
  // cineva încearcă să adauge un agent. Până azi se socoteau aici: se numărau
  // TOŢI membrii activi (deci şi patronul) şi se comparau cu `max_agents`, care
  // numără doar agenţi. Un patron + 4 agenţi pe un plan de 5 arăta „5 din 5
  // ocupate", deşi mai încăpea unul.
  const seats = describeSeats(locuri?.folosite ?? 0, caLimitaDeLocuri(locuri));

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Locuri</CardTitle>
          <CardDescription>{isLoading ? 'Se încarcă...' : seats.text}</CardDescription>
        </CardHeader>
        {seats.progress !== null && !isLoading && (
          <CardContent className="space-y-2">
            <Progress value={seats.progress} className="h-2" />
            {/* Motivul e scris de bază, nu de pagină: aceeaşi frază pe care o
                primeşte omul dacă totuşi apasă butonul. */}
            {locuri?.deCe && <p className="text-xs text-muted-foreground">{locuri.deCe}</p>}
          </CardContent>
        )}
      </Card>
      <TeamTab />
      {/* Punctele de lucru sunt stinse până la o decizie de produs
          (`PUNCTE_DE_LUCRU_ACTIVE`). Datele rămân în bază, neatinse. */}
      {PUNCTE_DE_LUCRU_ACTIVE && <BranchesTab />}
    </div>
  );
};

export default TeamSection;
