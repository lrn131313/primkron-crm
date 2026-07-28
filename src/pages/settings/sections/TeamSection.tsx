import { BranchesTab } from '@/components/settings/BranchesTab';
import { TeamTab } from '@/components/settings/TeamTab';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { describeSeats } from '@/lib/subscription/seats';

const TeamSection = () => {
  const { members, isLoading: membersLoading } = useTeamMembers();
  const { data: subscription, isLoading: subLoading } = useSubscriptionStatus();
  const isLoading = membersLoading || subLoading;
  const activeCount = members.filter((m) => m.is_active).length;
  // Locurile vin din planul abonamentului (`subscription_plans.max_agents`).
  // Până azi numărul era scris de mână — „3 total" pentru toată lumea, deşi
  // niciun plan n-are 3: Silver are 2, Gold 5, Platinum nelimitat.
  const seats = describeSeats(activeCount, subscription?.seats ?? { kind: 'unknown' });

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Locuri</CardTitle>
          <CardDescription>{isLoading ? 'Se încarcă...' : seats.text}</CardDescription>
        </CardHeader>
        {seats.progress !== null && !isLoading && (
          <CardContent>
            <Progress value={seats.progress} className="h-2" />
          </CardContent>
        )}
      </Card>
      <TeamTab />
      <BranchesTab />
    </div>
  );
};

export default TeamSection;
