import { format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Building2, CalendarClock, Car, Clock, Euro, HandCoins, User } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { PipelineDeal } from '@/hooks/usePipeline';
import { isStagnant } from '@/lib/stagnation';
import { cn } from '@/lib/utils';

interface PipelineDealCardProps {
  deal: PipelineDeal;
  onClick?: () => void;
  onDragStart: (e: React.DragEvent, dealId: string) => void;
  isDragging?: boolean;
  stagnationThresholds: Record<string, number>;
}

export const PipelineDealCard = ({
  deal,
  onClick,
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

  const carInfo = useMemo(() => {
    if (!deal.car) return null;
    return `${deal.car.make || ''} ${deal.car.model || ''} ${deal.car.year || ''}`.trim() || '—';
  }, [deal.car]);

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

  return (
    <Card
      className={cn(
        'cursor-grab active:cursor-grabbing rounded-md border hover:bg-muted/50 transition-colors',
        isDragging && 'opacity-50 rotate-2 scale-105'
      )}
      draggable
      onDragStart={(e) => onDragStart(e, deal.id)}
      onClick={onClick ?? (() => navigate(`/pipeline/oportunitati/${deal.id}`))}
    >
      <CardContent className="p-4 space-y-2.5">
        {/* Row 1: Customer name */}
        <div className="flex items-center gap-1.5 min-w-0">
          {deal.customer?.customer_type === 'business' ? (
            <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <User className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <p className="font-medium text-sm leading-tight truncate">{customerName}</p>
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
            <span>Follow-up: {followUpInfo.label}</span>
          </div>
        )}

        {/* Sale indicator for won deals — only when there's actually a sale to
            navigate to (a soft-deleted sale would land the user on the bare
            sales list with no context). */}
        {deal.stage === 'castigat' && deal.sale?.id && (
          <Badge
            variant="outline"
            className="text-[10px] border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-400 w-fit cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/vanzari/${deal.sale!.id}`);
            }}
          >
            <HandCoins className="h-3 w-3 mr-1" />
            Vânzare
          </Badge>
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
