import { useMemo } from 'react';
import { Plus, Car, Calendar } from 'lucide-react';
import { format, isToday, isPast, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PipelineDeal, PIPELINE_STAGES } from '@/hooks/usePipeline';
import { cn } from '@/lib/utils';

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
  onAddDeal: (stage: string) => void;
}

const STAGE_COLORS: Record<string, string> = {
  nou: '#64748b',
  contactat: '#3b82f6',
  interesat: '#06b6d4',
  oferta_trimisa: '#eab308',
  negociere: '#f59e0b',
  castigat: '#22c55e',
  pierdut: '#ef4444',
};

const PRIORITY_DOT_COLORS: Record<string, string> = {
  high: 'bg-red-500',
  medium: 'bg-yellow-500',
  low: 'bg-gray-400',
};

const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

interface MobileDealCardProps {
  deal: PipelineDeal;
  onClick: () => void;
}

const MobileDealCard = ({ deal, onClick }: MobileDealCardProps) => {
  const customerName = deal.customer
    ? deal.customer.customer_type === 'business'
      ? deal.customer.company_name
      : `${deal.customer.first_name || ''} ${deal.customer.last_name || ''}`.trim()
    : 'Client necunoscut';

  const carInfo = deal.car
    ? `${deal.car.make} ${deal.car.model} ${deal.car.year}`
    : null;

  const initials = deal.assigned?.full_name
    ?.split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';

  const formattedPrice = deal.expected_price
    ? formatCurrency(deal.expected_price)
    : null;

  const priorityDotColor = deal.priority ? PRIORITY_DOT_COLORS[deal.priority] : null;

  return (
    <Card
      className="cursor-pointer hover:bg-muted/50 transition-colors"
      onClick={onClick}
    >
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              {priorityDotColor && (
                <div className={cn('w-2 h-2 rounded-full shrink-0', priorityDotColor)} />
              )}
              <p className="font-medium truncate">{deal.deal_name}</p>
            </div>
            <p className="text-sm text-muted-foreground truncate">
              {customerName}
            </p>
            {carInfo && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-1">
                <Car className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{carInfo}</span>
              </div>
            )}
          </div>
          <Avatar className="h-8 w-8 shrink-0">
            <AvatarImage src={deal.assigned?.avatar_url || undefined} />
            <AvatarFallback className="text-xs">{initials}</AvatarFallback>
          </Avatar>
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
  onAddDeal,
}: MobilePipelineViewProps) => {
  const currentStage = stages.find((s) => s.value === selectedStage);
  const deals = dealsByStage[selectedStage] || [];

  const totalValue = useMemo(() => {
    return deals.reduce((acc, deal) => acc + (deal.expected_price || 0), 0);
  }, [deals]);

  const stageColor = STAGE_COLORS[selectedStage] || '#9ca3af';

  return (
    <div className="space-y-4">
      {/* Header cu Dropdown */}
      <Card
        className="border-t-4 rounded-md"
        style={{ borderTopColor: stageColor }}
      >
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-3">
            <Select value={selectedStage} onValueChange={onStageChange}>
              <SelectTrigger className="w-auto min-w-[140px] gap-2 font-medium">
                <SelectValue>
                  {currentStage?.label || 'Selectează'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {stages.map((stage) => (
                  <SelectItem key={stage.value} value={stage.value}>
                    <div className="flex items-center gap-2">
                      <div
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: STAGE_COLORS[stage.value] }}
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
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          <div className="text-sm text-muted-foreground mt-2">
            {deals.length} {deals.length === 1 ? 'deal' : 'deal-uri'} •{' '}
            {formatCurrency(totalValue)}
          </div>
        </CardContent>
      </Card>

      {/* Lista de deal-uri */}
      <div className="space-y-3">
        {deals.map((deal) => (
          <MobileDealCard
            key={deal.id}
            deal={deal}
            onClick={() => onDealClick(deal)}
          />
        ))}

        {deals.length === 0 && (
          <Card className="p-8 text-center text-muted-foreground">
            <p>Niciun deal în această etapă</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => onAddDeal(selectedStage)}
            >
              <Plus className="h-4 w-4 mr-2" />
              Adaugă primul deal
            </Button>
          </Card>
        )}
      </div>
    </div>
  );
};
