import { Car, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import type { PipelineDeal } from '@/hooks/usePipeline';
import { cate } from '@/lib/numarRo';
import { getDealTitle, masinaDeLead } from '@/lib/pipelineDealLabel';
import { cn } from '@/lib/utils';
import { PipelineActionsDropdown } from './PipelineActionsDropdown';

type PipelineStage = {
  value: string;
  label: string;
  color: string;
  probability: number;
};

interface MobilePipelineViewProps {
  stages: readonly PipelineStage[];
  dealsByStage: Record<string, PipelineDeal[]>;
  selectedStage: string;
  onStageChange: (stage: string) => void;
  onDealClick: (deal: PipelineDeal) => void;
  onEditDeal?: (deal: PipelineDeal) => void;
  onDeleteDeal?: (deal: PipelineDeal) => void;
  onDealStageChange?: (dealId: string, stage: string) => void;
  onAddDeal: (stage: string) => void;
  onPrefetch?: (dealId: string) => void;
}

const STAGE_BORDER_COLORS: Record<string, string> = {
  nou: 'border-t-slate-500',
  contactat: 'border-t-blue-500',
  interesat: 'border-t-cyan-500',
  oferta_trimisa: 'border-t-yellow-500',
  negociere: 'border-t-amber-500',
  castigat: 'border-t-green-500',
  pierdut: 'border-t-red-500',
};

const STAGE_DOT_COLORS: Record<string, string> = {
  nou: 'bg-slate-500',
  contactat: 'bg-blue-500',
  interesat: 'bg-cyan-500',
  oferta_trimisa: 'bg-yellow-500',
  negociere: 'bg-amber-500',
  castigat: 'bg-green-500',
  pierdut: 'bg-red-500',
};

const PRIORITY_DOT_COLORS: Record<string, string> = {
  high: 'bg-red-500',
  medium: 'bg-yellow-500',
  low: 'bg-gray-400',
};
/*
 * Aici era un `formatCurrency` local cu `currency: 'EUR'` fix. Unitatea era
 * CORECTĂ, dar scris de mână ocolea comutatorul de monedă: pe același ecran,
 * unele sume se converteau la apăsarea „RON" și astea rămâneau în euro, fără
 * nimic care s-o spună. Consumatorii folosesc acum `useCurrencyFormat(v, 'EUR')`.
 */

interface MobileDealCardProps {
  deal: PipelineDeal;
  onClick: () => void;
  onEditDeal?: (deal: PipelineDeal) => void;
  onDeleteDeal?: (deal: PipelineDeal) => void;
  onStageChange?: (dealId: string, stage: string) => void;
  onPrefetch?: (dealId: string) => void;
}

const MobileDealCard = ({
  deal,
  onClick,
  onEditDeal,
  onDeleteDeal,
  onStageChange,
  onPrefetch,
}: MobileDealCardProps) => {
  const fmt = useCurrencyFormat();
  const customerName = deal.customer
    ? deal.customer.customer_type === 'business'
      ? deal.customer.company_name
      : `${deal.customer.first_name || ''} ${deal.customer.last_name || ''}`.trim()
    : 'Client necunoscut';

  const masina = masinaDeLead(deal);
  const carInfo = masina.fel === 'nealeasa' ? null : masina.text;

  const initials =
    deal.assigned?.full_name
      ?.split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) || '?';

  const formattedPrice = deal.expected_price ? fmt(deal.expected_price, 'EUR') : null;

  const priorityDotColor = deal.priority ? PRIORITY_DOT_COLORS[deal.priority] : null;

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onClick();
  };

  return (
    <Card
      className="cursor-pointer hover:bg-muted/50 transition-colors"
      role="button"
      tabIndex={0}
      aria-label={`Deschide lead-ul ${getDealTitle(deal)}`}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      onMouseEnter={onPrefetch ? () => onPrefetch(deal.id) : undefined}
      onFocus={onPrefetch ? () => onPrefetch(deal.id) : undefined}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              {priorityDotColor && (
                <div className={cn('w-2 h-2 rounded-full shrink-0', priorityDotColor)} />
              )}
              <p className="font-medium truncate">{getDealTitle(deal)}</p>
            </div>
            <p className="text-sm text-muted-foreground truncate">{customerName}</p>
            {carInfo && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-1">
                <Car className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{carInfo}</span>
              </div>
            )}
          </div>
          <div className="flex items-start gap-1">
            <Avatar className="h-8 w-8 shrink-0">
              <AvatarImage src={deal.assigned?.avatar_url || undefined} />
              <AvatarFallback className="text-xs">{initials}</AvatarFallback>
            </Avatar>
            {onEditDeal && onDeleteDeal && (
              <PipelineActionsDropdown
                deal={deal}
                onView={() => onClick()}
                onEdit={onEditDeal}
                onDelete={onDeleteDeal}
                onStageChange={onStageChange}
                triggerClassName="h-8 w-8 shrink-0"
              />
            )}
          </div>
        </div>

        <div className="flex items-center justify-between mt-3 pt-3 border-t flex-wrap gap-2">
          <div className="flex items-center gap-2">
            {formattedPrice ? (
              <span className="font-semibold text-primary">{formattedPrice}</span>
            ) : (
              <span className="text-sm text-muted-foreground">Preț nespecificat</span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export const MobilePipelineView = ({
  stages,
  dealsByStage,
  selectedStage,
  onStageChange,
  onDealClick,
  onEditDeal,
  onDeleteDeal,
  onDealStageChange,
  onAddDeal,
  onPrefetch,
}: MobilePipelineViewProps) => {
  const fmt = useCurrencyFormat();
  const currentStage = stages.find((s) => s.value === selectedStage);
  const deals = dealsByStage[selectedStage] || [];

  const totalValue = useMemo(() => {
    return deals.reduce((acc, deal) => acc + (deal.expected_price || 0), 0);
  }, [deals]);

  const stageBorderColor = STAGE_BORDER_COLORS[selectedStage] || 'border-t-gray-400';

  return (
    <div className="space-y-4">
      <Card className={cn('border-t-4 rounded-md', stageBorderColor)}>
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-3">
            <Select value={selectedStage} onValueChange={onStageChange}>
              <SelectTrigger
                className="w-auto min-w-[140px] gap-2 font-medium"
                aria-label="Alege etapa"
              >
                <SelectValue>{currentStage?.label || 'Selectează'}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {stages.map((stage) => (
                  <SelectItem key={stage.value} value={stage.value}>
                    <div className="flex items-center gap-2">
                      <div
                        className={cn(
                          'h-2 w-2 rounded-full',
                          STAGE_DOT_COLORS[stage.value] || 'bg-gray-400'
                        )}
                      />
                      {stage.label} ({dealsByStage[stage.value]?.length || 0})
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => onAddDeal(selectedStage)}
              aria-label={`Adaugă lead în ${currentStage?.label || 'etapa selectată'}`}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          <div className="text-sm text-muted-foreground mt-2">
            {cate(deals.length, 'lead', 'lead-uri')} • {fmt(totalValue, 'EUR')}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {deals.map((deal) => (
          <MobileDealCard
            key={deal.id}
            deal={deal}
            onClick={() => onDealClick(deal)}
            onEditDeal={onEditDeal}
            onDeleteDeal={onDeleteDeal}
            onStageChange={onDealStageChange}
            onPrefetch={onPrefetch}
          />
        ))}

        {deals.length === 0 && (
          <Card className="p-8 text-center text-muted-foreground">
            <p>Niciun lead în această etapă</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => onAddDeal(selectedStage)}
            >
              <Plus className="h-4 w-4 mr-2" />
              Adaugă primul lead
            </Button>
          </Card>
        )}
      </div>
    </div>
  );
};
