import { Calendar, Car, Euro, ExternalLink, Info, Target, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FieldGrid } from '@/components/customers/FieldGrid';
import { PipelineStageBadge } from '@/components/pipeline/PipelineStageBadge';
import { Button } from '@/components/ui/button';
import { DEAL_PRIORITIES, LEAD_SOURCES, type PipelineDeal } from '@/hooks/usePipeline';
import { safeFormatDate } from '@/lib/utils';

interface DealInfoTabProps {
  deal: PipelineDeal;
  weightedValue: number;
  daysInStage: number | null;
  isFollowUpOverdue: boolean;
}

function getCustomerName(deal: PipelineDeal) {
  if (!deal.customer) return '—';
  if (deal.customer.customer_type === 'business') return deal.customer.company_name || '—';
  return `${deal.customer.first_name || ''} ${deal.customer.last_name || ''}`.trim() || '—';
}

function getCarLabel(deal: PipelineDeal) {
  if (!deal.car) return '—';
  return `${deal.car.make} ${deal.car.model} (${deal.car.year})`;
}

function formatCurrency(value: number | null | undefined) {
  if (value == null) return '—';
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function DealInfoTab({
  deal,
  weightedValue,
  daysInStage,
  isFollowUpOverdue,
}: DealInfoTabProps) {
  const sourceLabel = LEAD_SOURCES.find((source) => source.value === deal.source)?.label || '—';
  const priorityLabel =
    DEAL_PRIORITIES.find((priority) => priority.value === deal.priority)?.label || '—';

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <FieldGrid
          bare
          title="Date lead"
          fields={[
            { label: 'Etapă', value: deal.stage || '—' },
            { label: 'Sursă', value: sourceLabel },
            { label: 'Prioritate', value: priorityLabel },
            { label: 'Agent', value: deal.assigned?.full_name || '—' },
            { label: 'Valoare așteptată', value: formatCurrency(deal.expected_price) },
            { label: 'Probabilitate', value: `${deal.probability_percentage ?? 0}%` },
            { label: 'Valoare ponderată', value: formatCurrency(weightedValue) },
            { label: 'Timp în etapă', value: daysInStage == null ? '—' : `${daysInStage} zile` },
          ]}
        />

        <FieldGrid
          bare
          title="Client"
          fields={[
            { label: 'Nume', value: getCustomerName(deal) },
            {
              label: 'Tip',
              value:
                deal.customer?.customer_type === 'business'
                  ? 'Persoană juridică'
                  : 'Persoană fizică',
            },
            { label: 'Telefon', value: deal.customer?.phone, copyable: true, linkType: 'phone' },
            { label: 'Email', value: deal.customer?.email, copyable: true, linkType: 'email' },
          ]}
        />

        <FieldGrid
          bare
          title="Mașină"
          fields={[
            { label: 'Model', value: getCarLabel(deal) },
            { label: 'Preț listă', value: deal.car ? formatCurrency(deal.car.list_price) : '—' },
          ]}
        />

        <FieldGrid
          bare
          title="Date calendar"
          fields={[
            {
              label: 'Creat la',
              value: safeFormatDate(deal.created_at, 'dd MMM yyyy, HH:mm') || '—',
            },
            {
              label: 'Actualizat la',
              value: safeFormatDate(deal.updated_at, 'dd MMM yyyy, HH:mm') || '—',
            },
            {
              label: 'Etapă schimbată la',
              value: safeFormatDate(deal.stage_changed_at, 'dd MMM yyyy, HH:mm') || '—',
            },
            {
              label: 'Follow-up',
              value: deal.follow_up_date
                ? `${safeFormatDate(deal.follow_up_date, 'dd MMM yyyy')}${isFollowUpOverdue ? ' (restant)' : ''}`
                : '—',
            },
            {
              label: 'Data închiderii',
              value: safeFormatDate(deal.closed_date, 'dd MMM yyyy') || '—',
            },
            { label: 'Motiv pierdere', value: deal.loss_reason || '—' },
          ]}
        />
      </div>

      <div className="space-y-5">
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Rezumat</h3>
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Etapă curentă</span>
              <PipelineStageBadge stage={deal.stage} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Valoare</span>
              <span className="font-medium">{formatCurrency(deal.expected_price)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Ponderată</span>
              <span className="font-medium">{formatCurrency(weightedValue)}</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Legături</h3>
          </div>
          {deal.customer && (
            <Button variant="outline" size="sm" className="h-8 w-full justify-start" asChild>
              <Link to={`/clienti/${deal.customer.id}`}>
                <ExternalLink className="mr-2 h-3.5 w-3.5" />
                Vezi client
              </Link>
            </Button>
          )}
          {deal.car && (
            <Button variant="outline" size="sm" className="h-8 w-full justify-start" asChild>
              <Link to={`/masini/${deal.car.id}`}>
                <Car className="mr-2 h-3.5 w-3.5" />
                Vezi mașină
              </Link>
            </Button>
          )}
          {!deal.customer && !deal.car && (
            <p className="text-sm text-muted-foreground">Nu există legături active.</p>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-semibold">Semnale</h3>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Probabilitate</p>
              <p className="font-semibold">{deal.probability_percentage ?? 0}%</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">În etapă</p>
              <p className="font-semibold">{daysInStage == null ? '—' : `${daysInStage} zile`}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Follow-up</p>
              <p className={isFollowUpOverdue ? 'font-semibold text-orange-600' : 'font-semibold'}>
                {deal.follow_up_date ? safeFormatDate(deal.follow_up_date, 'dd MMM') : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Preț</p>
              <p className="font-semibold">
                <Euro className="mr-1 inline h-3.5 w-3.5" />
                {deal.expected_price == null ? '—' : deal.expected_price.toLocaleString('ro-RO')}
              </p>
            </div>
          </div>
        </div>

        {deal.notes && (
          <div className="rounded-xl border border-border bg-card p-5 space-y-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold">Notă inițială</h3>
            </div>
            <p className="text-sm text-muted-foreground whitespace-pre-line">{deal.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
}
