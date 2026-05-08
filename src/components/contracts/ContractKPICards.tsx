import { CheckCircle2, FileQuestion, FileSpreadsheet, FileText, FileX } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { type Contract } from '@/hooks/useContracts';

interface ContractKPICardsProps {
  contracts: Contract[];
}

export const ContractKPICards = ({ contracts }: ContractKPICardsProps) => {
  const total = contracts.length;
  const draft = contracts.filter((c) => c.status === 'draft').length;
  const generated = contracts.filter((c) => c.status === 'generated').length;
  const signed = contracts.filter((c) => c.status === 'signed').length;
  const cancelled = contracts.filter((c) => c.status === 'cancelled').length;

  const cards = [
    {
      label: 'Total Documente',
      value: total,
      icon: FileText,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'Ciornă',
      value: draft,
      icon: FileQuestion,
      color: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-100 dark:bg-blue-950',
    },
    {
      label: 'Generate',
      value: generated,
      icon: FileSpreadsheet,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Semnate',
      value: signed,
      icon: CheckCircle2,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'Anulate',
      value: cancelled,
      icon: FileX,
      color: 'text-red-700 dark:text-red-300',
      bg: 'bg-red-100 dark:bg-red-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
