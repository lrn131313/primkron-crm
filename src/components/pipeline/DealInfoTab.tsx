import { Info } from 'lucide-react';
import { FieldGrid } from '@/components/customers/FieldGrid';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import {
  DEAL_PRIORITIES,
  LEAD_SOURCES,
  PIPELINE_STAGES,
  type PipelineDeal,
} from '@/hooks/usePipeline';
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

/*
 * Aici era un `formatCurrency` local cu `currency: 'EUR'` fix. Unitatea era
 * CORECTĂ, dar scris de mână ocolea comutatorul de monedă: pe același ecran,
 * unele sume se converteau la apăsarea „RON" și astea rămâneau în euro, fără
 * nimic care s-o spună. Consumatorii folosesc acum `useCurrencyFormat(v, 'EUR')`.
 */

export function DealInfoTab({
  deal,
  weightedValue,
  daysInStage,
  isFollowUpOverdue,
}: DealInfoTabProps) {
  const fmt = useCurrencyFormat();
  const sourceLabel = LEAD_SOURCES.find((source) => source.value === deal.source)?.label || '—';
  const priorityLabel =
    DEAL_PRIORITIES.find((priority) => priority.value === deal.priority)?.label || '—';
  const stageLabel = PIPELINE_STAGES.find((stage) => stage.value === deal.stage)?.label || '—';

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Info className="h-4 w-4 text-primary" />
          Detalii lead
        </h3>
      </div>

      <FieldGrid
        bare
        title="Date lead"
        fields={[
          { label: 'Etapă', value: stageLabel },
          { label: 'Sursă', value: sourceLabel },
          { label: 'Prioritate', value: priorityLabel },
          { label: 'Agent', value: deal.assigned?.full_name || '—' },
          { label: 'Valoare așteptată', value: fmt(deal.expected_price, 'EUR') },
          { label: 'Probabilitate', value: `${deal.probability_percentage ?? 0}%` },
          { label: 'Valoare ponderată', value: fmt(weightedValue, 'EUR') },
          { label: 'Timp în etapă', value: daysInStage == null ? '—' : `${daysInStage} zile` },
        ]}
      />

      <FieldGrid
        bare
        title="Semnale"
        fields={[
          { label: 'Probabilitate', value: `${deal.probability_percentage ?? 0}%` },
          { label: 'În etapă', value: daysInStage == null ? '—' : `${daysInStage} zile` },
          {
            label: 'Follow-up',
            value: deal.follow_up_date
              ? `${safeFormatDate(deal.follow_up_date, 'dd MMM yyyy')}${isFollowUpOverdue ? ' (restant)' : ''}`
              : '—',
          },
          { label: 'Preț', value: fmt(deal.expected_price, 'EUR') },
        ]}
      />

      <FieldGrid
        bare
        title="Client"
        fields={[
          {
            label: 'Nume',
            value: getCustomerName(deal),
            href: deal.customer ? `/clienti/${deal.customer.id}` : undefined,
            hrefTarget: '_blank',
          },
          {
            label: 'Tip',
            value:
              deal.customer?.customer_type === 'business' ? 'Persoană juridică' : 'Persoană fizică',
          },
          { label: 'Telefon', value: deal.customer?.phone, copyable: true, linkType: 'phone' },
          { label: 'Email', value: deal.customer?.email, copyable: true, linkType: 'email' },
        ]}
      />

      <FieldGrid
        bare
        title="Mașină"
        fields={[
          {
            label: 'Model',
            value: getCarLabel(deal),
            href: deal.car ? `/masini/${deal.car.id}` : undefined,
            hrefTarget: '_blank',
          },
          {
            label: 'Preț listă',
            value: deal.car ? fmt(deal.car.list_price, 'EUR', { zeroCaLiniuta: true }) : '—',
          },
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
  );
}
