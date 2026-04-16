import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Building2,
  Car,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Gauge,
  Hash,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { TaskPriorityBadge } from '@/components/tasks/TaskPriorityBadge';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { Button } from '@/components/ui/button';
import { formatAssigneeNames } from '@/hooks/useTasks';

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

export function TaskInfoDetailTab({ task, isOverdue }: TaskInfoDetailTabProps) {
  const taskTypeLabels: Record<string, string> = {
    contact: 'Contact',
    documentation: 'Documentație',
    delivery: 'Livrare',
    other: 'Altele',
  };
  const recurrence = recurrenceLabel(task.recurrence_type, task.recurrence_interval);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        {/* Task Details */}
        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-4 h-8">
            <FileText className="h-4 w-4 text-primary" /> Detalii Task
          </h3>
          <div className="space-y-0">
            {task.description && (
              <div className="pb-2 mb-2 border-b">
                <p className="text-sm whitespace-pre-line break-words">{task.description}</p>
              </div>
            )}
            <DetailRow label="Tip task">
              {taskTypeLabels[task.task_type || ''] || task.task_type || EMPTY}
            </DetailRow>
            <DetailRow label="Prioritate">
              <TaskPriorityBadge priority={task.priority} className="text-sm" />
            </DetailRow>
            <DetailRow label="Scadență">
              <span className={isOverdue ? 'text-red-700 dark:text-red-400' : ''}>
                {safeFormat(task.due_date, 'dd MMMM yyyy, HH:mm')}
              </span>
            </DetailRow>
            {recurrence && <DetailRow label="Recurență">{recurrence}</DetailRow>}
            <DetailRow label="Creat de">{task.creator?.full_name || EMPTY}</DetailRow>
            <DetailRow label="Data creării">
              {safeFormat(task.created_at, 'dd MMM yyyy, HH:mm')}
            </DetailRow>
            {task.completed_at && (
              <DetailRow label="Finalizat la">
                {safeFormat(task.completed_at, 'dd MMMM yyyy, HH:mm')}
              </DetailRow>
            )}
          </div>
        </div>

        {/* Assignment */}
        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="text-sm font-semibold flex items-center gap-2 mb-4 h-8">
            <User className="h-4 w-4 text-primary" /> Asignare
          </h3>
          <div className="space-y-0">
            <DetailRow label="Responsabili">
              {task.task_assignees?.length > 0
                ? formatAssigneeNames(task.task_assignees, 5)
                : task.assigned_profile?.full_name || EMPTY}
            </DetailRow>
            <DetailRow label="Creat de">{task.creator?.full_name || EMPTY}</DetailRow>
            <DetailRow label="Status">
              <TaskStatusBadge status={task.status} className="text-sm" />
            </DetailRow>
            <DetailRow label="Creat la">
              {safeFormat(task.created_at, 'dd MMM yyyy, HH:mm')}
            </DetailRow>
          </div>
        </div>
      </div>

      {(task.customer || task.car) && (
        <div
          className={`grid grid-cols-1 ${task.customer && task.car ? 'md:grid-cols-2' : ''} gap-5`}
        >
          {task.customer && <CustomerCard customer={task.customer} />}
          {task.car && <CarCard car={task.car} />}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right max-w-[60%]">{children}</span>
    </div>
  );
}

function CustomerCard({ customer }: { customer: TaskDetailCustomer }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-3 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          {customer.customer_type === 'business' ? (
            <Building2 className="h-4 w-4 text-primary" />
          ) : (
            <User className="h-4 w-4 text-primary" />
          )}
          Client
        </h3>
        <Link to={`/clienti/${customer.id}`} target="_blank" rel="noopener noreferrer">
          <Button variant="ghost" size="icon" className="h-6 w-6" tabIndex={-1}>
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Link
            to={`/clienti/${customer.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-sm hover:underline"
          >
            {customerDisplayName(customer)}
          </Link>
        </div>
        {customer.phone && (
          <p className="text-sm text-muted-foreground flex items-center gap-1.5">
            <Phone className="h-3.5 w-3.5 shrink-0" />
            <a href={`tel:${customer.phone}`} className="hover:underline">
              {customer.phone}
            </a>
          </p>
        )}
        {customer.email && (
          <p className="text-sm text-muted-foreground flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <a href={`mailto:${customer.email}`} className="hover:underline truncate">
              {customer.email}
            </a>
          </p>
        )}
        {customer.city && (
          <p className="text-sm text-muted-foreground flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            {customer.city}
            {customer.county ? `, ${customer.county}` : ''}
          </p>
        )}
      </div>
    </div>
  );
}

function VinCopy({ vin }: { vin: string }) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();
  return (
    <button
      type="button"
      className="text-sm text-muted-foreground inline-flex items-center gap-1.5 font-mono cursor-pointer rounded-md hover:bg-muted/50 transition-colors"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(vin);
          setCopied(true);
          toast.success('VIN copiat');
          clearTimeout(timeoutRef.current);
          timeoutRef.current = setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error('Nu s-a putut copia VIN-ul');
        }
      }}
    >
      <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> {vin}
      {copied ? (
        <Check className="h-3.5 w-3.5 text-green-600 ml-1" />
      ) : (
        <Copy className="h-3.5 w-3.5 ml-1 hover:text-foreground" />
      )}
    </button>
  );
}

function CarCard({ car }: { car: TaskDetailCar }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-3 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Car className="h-4 w-4 text-primary" /> Mașină
        </h3>
        <Link to={`/masini/${car.id}`} target="_blank" rel="noopener noreferrer">
          <Button variant="ghost" size="icon" className="h-6 w-6" tabIndex={-1}>
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>
      <div className="space-y-2">
        <div className="flex items-start gap-3">
          {car.primary_image_url ? (
            <img
              src={car.primary_image_url}
              alt={`${car.make} ${car.model}`}
              className="w-16 h-12 rounded-md object-cover shrink-0 border"
            />
          ) : (
            <div className="w-16 h-12 rounded-md bg-muted flex items-center justify-center shrink-0 border">
              <Car className="h-5 w-5 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <Link
              to={`/masini/${car.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sm hover:underline"
            >
              {car.make} {car.model} {car.year ? `(${car.year})` : ''}
            </Link>
            {(car.horsepower || car.transmission || car.fuel_type) && (
              <p className="text-sm text-muted-foreground mt-0.5">
                {[car.horsepower ? `${car.horsepower} CP` : null, car.transmission, car.fuel_type]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
        </div>
        <div className="space-y-1.5 pt-1">
          {car.stock_number && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <Hash className="h-3.5 w-3.5 shrink-0" /> Stoc: {car.stock_number}
            </p>
          )}
          {car.vin && <VinCopy vin={car.vin} />}
          {car.mileage != null && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5 shrink-0" /> {car.mileage.toLocaleString('ro-RO')} km
            </p>
          )}
          {car.list_price != null && (
            <p className="text-sm text-muted-foreground flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5 shrink-0" />{' '}
              {new Intl.NumberFormat('ro-RO', {
                style: 'currency',
                currency: 'EUR',
                minimumFractionDigits: 0,
              }).format(car.list_price)}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
