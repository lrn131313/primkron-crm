import { CheckCircle2, Clock, FileText } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { Contract } from '@/hooks/useContracts';

interface ContractKPICardsProps {
  contracts: Contract[];
}

export const ContractKPICards = ({ contracts }: ContractKPICardsProps) => {
  const total = contracts.length;
  const finalized = contracts.filter((c) => c.status === 'signed').length;
  const inProgress = contracts.filter(
    (c) => c.status === 'draft' || c.status === 'generated'
  ).length;

  const cards = [
    {
      value: total,
      label: 'Total Documente',
      icon: FileText,
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      value: finalized,
      label: 'Semnate / Finalizate',
      icon: CheckCircle2,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-100 dark:bg-green-900/30',
    },
    {
      value: inProgress,
      label: 'În Așteptare',
      icon: Clock,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-100 dark:bg-amber-900/30',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-lg font-bold">{card.value.toLocaleString('ro-RO')}</p>
                <p className="text-xs text-muted-foreground">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
