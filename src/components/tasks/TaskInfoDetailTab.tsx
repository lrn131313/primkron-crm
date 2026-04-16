import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Check, ChevronDown, Copy, ExternalLink, Info } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { TaskPriorityBadge } from '@/components/tasks/TaskPriorityBadge';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { formatAssigneeNames } from '@/hooks/useTasks';
import { cn } from '@/lib/utils';

// ---------------------------------------------------------------------------
// Types (mirror the select shape in TaskDetailPage query)
// ---------------------------------------------------------------------------

export interface TaskDetailCustomer {
  id: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  customer_type: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  county: string | null;
  cnp: string | null;
  cui: string | null;
  lead_status: string | null;
}

export interface TaskDetailCar {
  id: string;
  make: string;
  model: string;
  year: number | null;
  stock_number: string | null;
  vin: string | null;
  mileage: number | null;
  list_price: number | null;
  fuel_type: string | null;
  transmission: string | null;
  horsepower: number | null;
  status: string | null;
  vehicle_condition: string | null;
  primary_image_url: string | null;
}

export interface TaskDetailData {
  id: string;
  title: string;
  description: string | null;
  task_type: string | null;
  priority: string;
  status: string;
  due_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string | null;
  created_by: string | null;
  recurrence_type: string | null;
  recurrence_interval: number | null;
  recurrence_end_date: string | null;
  related_sale_id: string | null;
  task_assignees: {
    user_id: string;
    profile: { id: string; full_name: string; avatar_url: string | null } | null;
  }[];
  assigned_profile: { id: string; full_name: string; avatar_url: string | null } | null;
  creator: { id: string; full_name: string } | null;
  customer: TaskDetailCustomer | null;
  car: TaskDetailCar | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

const recurrenceLabel = (type: string | null | undefined, interval: number | null | undefined) => {
  if (!type || type === 'none') return null;
  const labels: Record<string, string> = {
    daily: 'Zilnic',
    weekly: 'Săptămânal',
    monthly: 'Lunar',
  };
  let text = labels[type] || type;
  if (interval && interval > 1) text += ` (la fiecare ${interval})`;
  return text;
};

const customerDisplayName = (
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null
) => {
  if (!customer) return EMPTY;
  if (customer.customer_type === 'business' && customer.company_name) return customer.company_name;
  return [customer.first_name, customer.last_name].filter(Boolean).join(' ') || EMPTY;
};

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

interface TaskInfoDetailTabProps {
  task: TaskDetailData;
  isOverdue: boolean;
}

const eurFormatter = new Intl.NumberFormat('ro-RO', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
});

type SectionKey = 'detalii' | 'client' | 'masina';

export function TaskInfoDetailTab({ task, isOverdue }: TaskInfoDetailTabProps) {
  const taskTypeLabels: Record<string, string> = {
    contact: 'Contact',
    documentation: 'Documentație',
    delivery: 'Livrare',
    other: 'Altele',
  };
  const recurrence = recurrenceLabel(task.recurrence_type, task.recurrence_interval);

  const customer = task.customer;
  const car = task.car;

  const motorization = car
    ? [car.horsepower ? `${car.horsepower} CP` : null, car.fuel_type, car.transmission]
        .filter(Boolean)
        .join(' · ')
    : '';

  const [expanded, setExpanded] = useState<Record<SectionKey, boolean>>({
    detalii: true,
    client: true,
    masina: true,
  });
  const toggle = (key: SectionKey) => setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="space-y-3">
      {/* Single consolidated info card — INV-31 catchall + INV-33 FieldGrid bare sections */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Info className="h-4 w-4 text-primary" />
            Detalii Task
          </h3>
        </div>
        {task.description && (
          <div className="pb-2 mb-2 border-b">
            <p className="text-sm whitespace-pre-line break-words">{task.description}</p>
          </div>
        )}

        {/* Section: DETALII */}
        <Section title="Detalii" expanded={expanded.detalii} onToggle={() => toggle('detalii')}>
          <DetailRow label="Tip task">
            {taskTypeLabels[task.task_type || ''] || task.task_type || EMPTY}
          </DetailRow>
          <DetailRow label="Prioritate">
            <TaskPriorityBadge priority={task.priority} className="text-sm" />
          </DetailRow>
          <DetailRow label="Status">
            <TaskStatusBadge status={task.status} className="text-sm" />
          </DetailRow>
          <DetailRow label="Scadență">
            <span className={isOverdue ? 'text-red-700 dark:text-red-400' : ''}>
              {safeFormat(task.due_date, 'dd MMMM yyyy, HH:mm')}
            </span>
          </DetailRow>
          {recurrence && <DetailRow label="Recurență">{recurrence}</DetailRow>}
          <DetailRow label="Responsabili">
            {task.task_assignees?.length > 0
              ? formatAssigneeNames(task.task_assignees, 5)
              : task.assigned_profile?.full_name || EMPTY}
          </DetailRow>
          <DetailRow label="Creat de">{task.creator?.full_name || EMPTY}</DetailRow>
          <DetailRow label="Data creării">
            {safeFormat(task.created_at, 'dd MMM yyyy, HH:mm')}
          </DetailRow>
          {task.completed_at && (
            <DetailRow label="Finalizat la">
              {safeFormat(task.completed_at, 'dd MMMM yyyy, HH:mm')}
            </DetailRow>
          )}
        </Section>

        {customer && (
          <Section title="Client" expanded={expanded.client} onToggle={() => toggle('client')}>
            <DetailRow
              label="Client"
              href={`/clienti/${customer.id}`}
              value={customerDisplayName(customer)}
            />
            <DetailRow
              label="Telefon"
              href={customer.phone ? `tel:${customer.phone}` : undefined}
              external={false}
              copyable={!!customer.phone}
              value={customer.phone || EMPTY}
            />
            {customer.email && (
              <DetailRow
                label="Email"
                href={`mailto:${customer.email}`}
                external={false}
                copyable
                value={customer.email}
              />
            )}
            {(customer.city || customer.county) && (
              <DetailRow
                label="Oraș"
                value={[customer.city, customer.county].filter(Boolean).join(', ')}
              />
            )}
          </Section>
        )}

        {car && (
          <Section title="Mașină" expanded={expanded.masina} onToggle={() => toggle('masina')}>
            <DetailRow
              label="Mașină"
              href={`/masini/${car.id}`}
              value={`${car.make} ${car.model}${car.year ? ` (${car.year})` : ''}`}
            />
            {car.stock_number && <DetailRow label="Stoc" value={car.stock_number} copyable />}
            {car.vin && (
              <DetailRow label="VIN">
                <CopyableText value={car.vin} className="font-mono" toastLabel="VIN" />
              </DetailRow>
            )}
            {motorization && <DetailRow label="Motorizare" value={motorization} />}
            {car.mileage != null && (
              <DetailRow label="KM" value={`${car.mileage.toLocaleString('ro-RO')} km`} />
            )}
            {car.list_price != null && (
              <DetailRow label="Preț" value={eurFormatter.format(car.list_price)} />
            )}
          </Section>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

/**
 * Collapsible section — mirrors Customer's FieldGrid bare pattern (INV-33).
 * See src/components/customers/FieldGrid.tsx (bare variant) for canonical DOM.
 */
function Section({
  title,
  expanded,
  onToggle,
  children,
}: {
  title: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="py-5 px-3.5 first:pt-0 last:pb-0 border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex items-center gap-1.5 py-1 cursor-pointer"
      >
        <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
          {title}
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 text-muted-foreground transition-transform duration-200',
            expanded && 'rotate-180'
          )}
        />
      </button>
      <div
        className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
        style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="grid grid-cols-1 xl:grid-cols-2 mt-1">{children}</div>
        </div>
      </div>
    </div>
  );
}

interface DetailRowProps {
  label: string;
  children?: React.ReactNode;
  value?: string;
  href?: string;
  /** When true (default for href), opens in new tab. */
  external?: boolean;
  copyable?: boolean;
}

function DetailRow({
  label,
  children,
  value,
  href,
  external = true,
  copyable = false,
}: DetailRowProps) {
  const isEmpty =
    children == null && (value == null || value === '' || value === EMPTY)
      ? true
      : children === '' || children === EMPTY;

  let content: React.ReactNode = children;
  if (content == null) {
    if (href && value && value !== EMPTY) {
      const isExternal = external;
      content = (
        <Link
          to={href}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="text-sm font-medium text-primary hover:text-primary/80 hover:underline transition-colors inline-flex items-center gap-1"
          title={value}
        >
          <span className="truncate">{value}</span>
          {isExternal && <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />}
        </Link>
      );
    } else {
      content = value ?? EMPTY;
    }
  }

  return (
    <div
      className={cn(
        'group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors',
        !isEmpty && 'hover:bg-muted/50'
      )}
    >
      <span className="text-xs text-muted-foreground uppercase tracking-wide">{label}</span>
      <div className="flex items-center gap-1.5">
        <div className="text-sm font-medium min-w-0 flex-1">{content}</div>
        {!isEmpty && copyable && value && value !== EMPTY && (
          <CopyButton value={value} toastLabel={label} />
        )}
      </div>
    </div>
  );
}

function CopyButton({ value, toastLabel }: { value: string; toastLabel: string }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );
  const onClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${toastLabel} copiat`);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(`Nu s-a putut copia ${toastLabel}`);
    }
  };
  return copied ? (
    <Check className="h-3.5 w-3.5 shrink-0 text-green-600 dark:text-green-400" />
  ) : (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Copiază ${toastLabel}`}
      className="shrink-0 text-muted-foreground/0 group-hover:text-muted-foreground transition-colors hover:text-foreground"
    >
      <Copy className="h-3.5 w-3.5" />
    </button>
  );
}

function CopyableText({
  value,
  className,
  toastLabel,
}: {
  value: string;
  className?: string;
  toastLabel: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={cn('truncate', className)} title={value}>
        {value}
      </span>
      <CopyButton value={value} toastLabel={toastLabel} />
    </div>
  );
}
