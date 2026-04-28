import { ArrowLeft } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { initials } from './helpers';

interface AgentDetailHeaderProps {
  agentName: string;
  avatarUrl: string | null;
  onBack: () => void;
}

/** Back button + agent avatar/name card shown atop the per-agent drill-down. */
export const AgentDetailHeader = ({ agentName, avatarUrl, onBack }: AgentDetailHeaderProps) => {
  return (
    <>
      <Button variant="ghost" size="sm" className="rounded-md" onClick={onBack}>
        <ArrowLeft className="h-4 w-4 mr-1.5" />
        Înapoi la echipă
      </Button>

      <Card className="rounded-md">
        <CardContent className="flex items-center gap-4 pt-6">
          <Avatar className="h-16 w-16">
            {avatarUrl && <AvatarImage src={avatarUrl} alt={agentName} />}
            <AvatarFallback className="text-lg">{initials(agentName)}</AvatarFallback>
          </Avatar>
          <div>
            <h2 className="text-xl font-semibold">{agentName}</h2>
            <p className="text-sm text-muted-foreground">Agent vânzări</p>
          </div>
        </CardContent>
      </Card>
    </>
  );
};
