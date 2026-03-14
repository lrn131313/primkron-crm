import { format, formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Pencil, Trash2, Car, User, Calendar, Euro, Percent, Clock } from 'lucide-react';

const safeFormatDate = (dateStr: string | null | undefined, fmt: string): string | null => {
  if (!dateStr) return null;
  try {
    return format(new Date(dateStr), fmt, { locale: ro });
  } catch {
    return null;
  }
};
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PipelineStageBadge } from './PipelineStageBadge';
import { PipelineDeal, PIPELINE_STAGES, LEAD_SOURCES, DEAL_PRIORITIES } from '@/hooks/usePipeline';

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
  low: 'bg-gray-400',
  medium: 'bg-yellow-400',
  high: 'bg-red-500',
};

interface DealDetailsSheetProps {
  deal: PipelineDeal | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (deal: PipelineDeal) => void;
  onDelete: (deal: PipelineDeal) => void;
  onUpdateStage?: (dealId: string, stage: string) => void;
}

export const DealDetailsSheet = ({
  deal,
  open,
  onOpenChange,
  onEdit,
  onDelete,
  onUpdateStage,
}: DealDetailsSheetProps) => {
  if (!deal) return null;

  const formatCurrency = (value: number | null) => {
    if (!value) return '—';
    return new Intl.NumberFormat('ro-RO', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const getCustomerName = () => {
    if (!deal.customer) return '—';
    if (deal.customer.customer_type === 'business') {
      return deal.customer.company_name || '—';
    }
    return `${deal.customer.first_name || ''} ${deal.customer.last_name || ''}`.trim() || '—';
  };

  const getCarInfo = () => {
    if (!deal.car) return null;
    return `${deal.car.make} ${deal.car.model} ${deal.car.year}`;
  };

  const initials = deal.assigned?.full_name
    ?.split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';

  const sourceLabel = deal.source
    ? LEAD_SOURCES.find(s => s.value === deal.source)?.label || deal.source
    : '—';

  const priorityInfo = deal.priority
    ? DEAL_PRIORITIES.find(p => p.value === deal.priority)
    : null;

  const timeInStage = deal.stage_changed_at
    ? formatDistanceToNow(new Date(deal.stage_changed_at), { locale: ro, addSuffix: false })
    : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:w-[450px] sm:max-w-[450px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="text-left">
            {getCarInfo() || getCustomerName()}
          </SheetTitle>
          {getCarInfo() && (
            <p className="text-sm text-muted-foreground text-left">{getCustomerName()}</p>
          )}
        </SheetHeader>

        <div className="mt-6 space-y-6">
          {/* Stage Dropdown */}
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-muted-foreground">Etapă curentă</h4>
            <Select
              value={deal.stage || 'nou'}
              onValueChange={(newStage) => onUpdateStage?.(deal.id, newStage)}
            >
              <SelectTrigger className="w-full">
                <SelectValue>
                  <PipelineStageBadge stage={deal.stage} />
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {PIPELINE_STAGES.map((stage) => (
                  <SelectItem key={stage.value} value={stage.value}>
                    <div className="flex items-center gap-2">
                      <div
                        className="w-2 h-2 rounded-full flex-shrink-0"
                        style={{ backgroundColor: STAGE_COLORS[stage.value] }}
                      />
                      {stage.label}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Sursă și Prioritate */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-muted-foreground">Sursă</h4>
              <span className="text-sm">{sourceLabel}</span>
            </div>
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-muted-foreground">Prioritate</h4>
              {priorityInfo ? (
                <div className="flex items-center gap-2">
                  <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${PRIORITY_DOT_COLORS[priorityInfo.value] || 'bg-gray-400'}`} />
                  <span className="text-sm">{priorityInfo.label}</span>
                </div>
              ) : (
                <span className="text-sm">—</span>
              )}
            </div>
          </div>

          <Separator />

          {/* Client */}
          <div className="space-y-3">
            <h4 className="text-sm font-medium text-muted-foreground">Client</h4>
            <div className="flex items-center gap-3">
              <User className="h-4 w-4 text-muted-foreground" />
              <span>{getCustomerName()}</span>
            </div>
          </div>

          {/* Mașină */}
          {getCarInfo() && (
            <div className="space-y-3">
              <h4 className="text-sm font-medium text-muted-foreground">Mașină</h4>
              <div className="flex items-center gap-3">
                <Car className="h-4 w-4 text-muted-foreground" />
                <span>{getCarInfo()}</span>
              </div>
              {deal.car?.list_price && (
                <p className="text-sm text-muted-foreground ml-7">
                  Preț listă: {formatCurrency(deal.car.list_price)}
                </p>
              )}
            </div>
          )}

          <Separator />

          {/* Valoare și Probabilitate */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-muted-foreground">Valoare așteptată</h4>
              <div className="flex items-center gap-2">
                <Euro className="h-4 w-4 text-muted-foreground" />
                <span className="font-semibold">{formatCurrency(deal.expected_price)}</span>
              </div>
            </div>
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-muted-foreground">Probabilitate</h4>
              <div className="flex items-center gap-2">
                <Percent className="h-4 w-4 text-muted-foreground" />
                <span className="font-semibold">
                  {deal.probability_percentage != null ? `${deal.probability_percentage}%` : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Closed date & Timp în etapă */}
          <div className="grid grid-cols-2 gap-4">
            {deal.closed_date && (
              <div className="space-y-2">
                <h4 className="text-sm font-medium text-muted-foreground">Data închiderii</h4>
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>
                    {safeFormatDate(deal.closed_date, 'dd MMM yyyy')}
                  </span>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-muted-foreground">Timp în etapă</h4>
              {timeInStage ? (
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm">{timeInStage}</span>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">—</span>
              )}
            </div>
          </div>

          <Separator />

          {/* Agent asignat */}
          <div className="space-y-3">
            <h4 className="text-sm font-medium text-muted-foreground">Agent asignat</h4>
            <div className="flex items-center gap-3">
              <Avatar className="h-8 w-8">
                <AvatarImage src={deal.assigned?.avatar_url || undefined} />
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <span>{deal.assigned?.full_name || '—'}</span>
            </div>
          </div>

          {/* Note */}
          {deal.notes && (
            <>
              <Separator />
              <div className="space-y-3">
                <h4 className="text-sm font-medium text-muted-foreground">Note</h4>
                <p className="text-sm whitespace-pre-wrap">{deal.notes}</p>
              </div>
            </>
          )}

          {/* Motiv pierdere */}
          {deal.loss_reason && deal.stage === 'pierdut' && (
            <>
              <Separator />
              <div className="space-y-3">
                <h4 className="text-sm font-medium text-destructive">Motiv pierdere</h4>
                <p className="text-sm whitespace-pre-wrap">{deal.loss_reason}</p>
              </div>
            </>
          )}

          {/* Timestamps */}
          <Separator />
          <div className="text-xs text-muted-foreground space-y-1">
            {deal.created_at && (
              <p>Creat: {safeFormatDate(deal.created_at, 'dd MMM yyyy, HH:mm')}</p>
            )}
            {deal.updated_at && (
              <p>Actualizat: {safeFormatDate(deal.updated_at, 'dd MMM yyyy, HH:mm')}</p>
            )}
          </div>
        </div>

        <SheetFooter className="mt-6 gap-2">
          <Button variant="outline" className="flex-1" onClick={() => onEdit(deal)}>
            <Pencil className="mr-2 h-4 w-4" />
            Editează
          </Button>
          <Button variant="destructive" className="flex-1" onClick={() => onDelete(deal)}>
            <Trash2 className="mr-2 h-4 w-4" />
            Șterge
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};
