import { BranchesTab } from '@/components/settings/BranchesTab';
import { TeamTab } from '@/components/settings/TeamTab';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useTeamMembers } from '@/hooks/useTeamMembers';

const TeamSection = () => {
  const { members, isLoading } = useTeamMembers();
  const activeCount = members.filter((m) => m.is_active).length;
  const totalSeats = 3; // placeholder until Stripe

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Locuri</CardTitle>
          <CardDescription>
            {isLoading ? 'Se încarcă...' : `${activeCount} locuri folosite / ${totalSeats} total`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Progress
            value={isLoading ? 0 : Math.min((activeCount / totalSeats) * 100, 100)}
            className="h-2"
          />
        </CardContent>
      </Card>
      <TeamTab />
      <BranchesTab />
    </div>
  );
};

export default TeamSection;
