import { Handshake, Phone, Send, Sparkles, Target, Trophy, UserPlus, XCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { PipelineDeal } from '@/hooks/usePipeline';

interface PipelineKpiCardsProps {
  deals: PipelineDeal[];
}

export const PipelineKpiCards = ({ deals }: PipelineKpiCardsProps) => {
  const total = deals.length;
  const nou = deals.filter((d) => d.stage === 'nou').length;
  const contactat = deals.filter((d) => d.stage === 'contactat').length;
  const interesat = deals.filter((d) => d.stage === 'interesat').length;
  const ofertaTrimisa = deals.filter((d) => d.stage === 'oferta_trimisa').length;
  const negociere = deals.filter((d) => d.stage === 'negociere').length;
  const castigat = deals.filter((d) => d.stage === 'castigat').length;
  const pierdut = deals.filter((d) => d.stage === 'pierdut').length;

  const cards = [
    {
      label: 'Total Lead-uri',
      value: total,
      icon: Target,
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      label: 'Noi',
      value: nou,
      icon: UserPlus,
      color: 'text-slate-600 dark:text-slate-400',
      bg: 'bg-slate-100 dark:bg-slate-900/30',
    },
    {
      label: 'Contactați',
      value: contactat,
      icon: Phone,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-100 dark:bg-blue-900/30',
    },
    {
      label: 'Interesați',
      value: interesat,
      icon: Sparkles,
      color: 'text-cyan-600 dark:text-cyan-400',
      bg: 'bg-cyan-100 dark:bg-cyan-900/30',
    },
    {
      label: 'Ofertă trimisă',
      value: ofertaTrimisa,
      icon: Send,
      color: 'text-yellow-600 dark:text-yellow-400',
      bg: 'bg-yellow-100 dark:bg-yellow-900/30',
    },
    {
      label: 'Negociere',
      value: negociere,
      icon: Handshake,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-100 dark:bg-amber-900/30',
    },
    {
      label: 'Câștigate',
      value: castigat,
      icon: Trophy,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-100 dark:bg-green-900/30',
    },
    {
      label: 'Pierdute',
      value: pierdut,
      icon: XCircle,
      color: 'text-red-600 dark:text-red-400',
      bg: 'bg-red-100 dark:bg-red-900/30',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-3">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-lg font-bold">{card.value}</p>
                <p className="text-xs text-muted-foreground">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
