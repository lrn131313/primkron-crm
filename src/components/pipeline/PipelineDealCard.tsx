import { format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Building2, CalendarClock, Car, Clock, Euro, HandCoins, User } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { badgeVariants } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { PipelineDeal } from '@/hooks/usePipeline';
import { masinaDeLead } from '@/lib/pipelineDealLabel';
import { isStagnant } from '@/lib/stagnation';
import { cn } from '@/lib/utils';
import { PipelineActionsDropdown } from './PipelineActionsDropdown';

interface PipelineDealCardProps {
  deal: PipelineDeal;
  onClick?: () => void;
  onEdit?: (deal: PipelineDeal) => void;
  onDelete?: (deal: PipelineDeal) => void;
  onStageChange?: (dealId: string, stage: string) => void;
  /** F5: invoked on hover/focus so the detail page is hot on click. */
  onPrefetch?: (dealId: string) => void;
  onDragStart: (e: React.DragEvent, dealId: string) => void;
  isDragging?: boolean;
  stagnationThresholds: Record<string, number>;
}

export const PipelineDealCard = ({
  deal,
  onClick,
  onEdit,
  onDelete,
  onStageChange,
  onPrefetch,
  onDragStart,
  isDragging,
  stagnationThresholds,
}: PipelineDealCardProps) => {
  const navigate = useNavigate();
  const customerName = useMemo(() => {
    if (!deal.customer) return 'Client necunoscut';
    if (deal.customer.customer_type === 'business') {
      return deal.customer.company_name || 'Companie';
    }
    return `${deal.customer.first_name || ''} ${deal.customer.last_name || ''}`.trim() || 'Client';
  }, [deal.customer]);

  /* Maşina ştearsă îşi păstrează locul pe cartonaş, cu notiţa lead-ului. Doar
     lead-ul fără maşină aleasă rămâne fără rândul ăsta — n-are ce scrie. */
  const carInfo = useMemo(() => {
    const m = masinaDeLead(deal);
    return m.fel === 'nealeasa' ? null : m.text;
  }, [deal]);

  const formattedPrice = useMemo(() => {
    if (deal.expected_price === null || deal.expected_price === undefined) return null;
    return `${new Intl.NumberFormat('ro-RO', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(deal.expected_price)} €`;
  }, [deal.expected_price]);

  const stageDate = useMemo(() => {
    const dateStr = deal.stage_changed_at || deal.created_at;
    if (!dateStr) return null;
    try {
      return format(parseISO(dateStr), 'dd MMM yyyy', { locale: ro });
    } catch {
      return null;
    }
  }, [deal.stage_changed_at, deal.created_at]);

  const followUpInfo = useMemo(() => {
    if (!deal.follow_up_date) return null;
    try {
      const parsed = parseISO(deal.follow_up_date);
      const label = format(parsed, 'dd MMM', { locale: ro });
      const isOpen = deal.stage !== 'castigat' && deal.stage !== 'pierdut';
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const isOverdue = isOpen && parsed < today;
      return { label, isOverdue };
    } catch {
      return null;
    }
  }, [deal.follow_up_date, deal.stage]);

  const daysInStage = useMemo(() => {
    if (!deal.stage_changed_at) return null;
    try {
      const changed = parseISO(deal.stage_changed_at);
      const now = new Date();
      const diffMs = now.getTime() - changed.getTime();
      return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    } catch {
      return null;
    }
  }, [deal.stage_changed_at]);

  const stagnant = useMemo(() => {
    return isStagnant(deal.stage, deal.stage_changed_at || deal.created_at, stagnationThresholds);
  }, [deal.stage, deal.stage_changed_at, deal.created_at, stagnationThresholds]);
  const saleId = deal.sale?.id;

  const handleActivate = () => {
    if (onClick) {
      onClick();
      return;
    }
    navigate(`/pipeline/oportunitati/${deal.id}`);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    handleActivate();
  };

  return (
    <Card
      className={cn(
        'cursor-grab active:cursor-grabbing rounded-md border hover:bg-muted/50 transition-colors',
        isDragging && 'opacity-50 rotate-2 scale-105'
      )}
      role="button"
      tabIndex={0}
      aria-label={`Deschide lead-ul pentru ${customerName}`}
      draggable
      onDragStart={(e) => onDragStart(e, deal.id)}
      onClick={handleActivate}
      onKeyDown={handleKeyDown}
      onMouseEnter={onPrefetch ? () => onPrefetch(deal.id) : undefined}
      onFocus={onPrefetch ? () => onPrefetch(deal.id) : undefined}
    >
      <CardContent className="p-4 space-y-2.5">
        {/* Row 1: Customer name */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {deal.customer?.customer_type === 'business' ? (
              <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
            ) : (
              <User className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <p className="font-medium text-sm leading-tight truncate">{customerName}</p>
          </div>
          {onEdit && onDelete && (
            <PipelineActionsDropdown
              deal={deal}
              onView={() => handleActivate()}
              onEdit={onEdit}
              onDelete={onDelete}
              onStageChange={onStageChange}
              triggerClassName="h-7 w-7 shrink-0"
            />
          )}
        </div>

        {/* Row 2: Car info */}
        {carInfo && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Car className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{carInfo}</span>
          </div>
        )}

        {/* Row 3: Price */}
        <div className="flex items-center gap-1.5 text-xs">
          <Euro className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="font-semibold">{formattedPrice || '—'}</span>
        </div>

        {/* Follow-up indicator */}
        {followUpInfo && (
          <div
            className={cn(
              'flex items-center gap-1.5 text-xs',
              followUpInfo.isOverdue
                ? 'text-orange-600 dark:text-orange-400'
                : 'text-muted-foreground'
            )}
          >
            <CalendarClock className="h-3.5 w-3.5 shrink-0" />
            <span>Urmărire: {followUpInfo.label}</span>
          </div>
        )}

        {/* Sale indicator for won deals — only when there's actually a sale to
            navigate to (a soft-deleted sale would land the user on the bare
            sales list with no context). */}
        {deal.stage === 'castigat' && saleId && (
          <button
            type="button"
            className={cn(
              badgeVariants({ variant: 'outline' }),
              'w-fit cursor-pointer border-green-200 bg-green-50 text-[10px] text-green-700 hover:bg-green-100 dark:border-green-800 dark:bg-green-950 dark:text-green-400 dark:hover:bg-green-900'
            )}
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/vanzari/${saleId}`);
            }}
            aria-label="Deschide vânzarea asociată"
          >
            <HandCoins className="h-3 w-3 mr-1" />
            Vânzare
          </button>
        )}

        {/* Divider */}
        <div className="border-t border-border/40" />

        {/* Row 4: Agent + Date + Days in stage */}
        <div className="flex items-center justify-between text-xs">
          {deal.assigned?.full_name ? (
            <span className="truncate text-muted-foreground">{deal.assigned.full_name}</span>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2 ml-2">
            {daysInStage !== null && (
              <span
                className={cn(
                  'flex items-center gap-0.5 text-xs',
                  stagnant
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 px-1.5 py-0.5 rounded-full font-semibold'
                    : 'text-muted-foreground'
                )}
              >
                <Clock className="h-3 w-3" />
                {daysInStage}z
              </span>
            )}
            {stageDate && (
              <span className="text-muted-foreground whitespace-nowrap">{stageDate}</span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
