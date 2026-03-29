# Mașini / Test Drive / Rezervări — Tabs Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract 3 inline tab implementations from CustomerDetailsPage.tsx into standalone gradient-card components (CarsTab, TestDriveTab, ReservationsTab) + add contextual KPIs + create ReservationEditDialog.

**Architecture:** Pure frontend extraction — no migrations or backend changes. Each tab becomes a self-contained component with its own data fetching, matching the established pattern from SalesTab/TasksTab/CommunicationTab. CustomerDetailsPage.tsx drops ~800 lines of inline code.

**Tech Stack:** React 18, TypeScript, TanStack Query, shadcn/ui, TailwindCSS, Supabase client, react-hook-form + zod (for ReservationEditDialog)

---

## File Structure

| File | Action | Responsibility |
|------|--------|---------------|
| `src/components/customers/CarsTab.tsx` | CREATE | Gradient card showing customer's cars grouped by relation type |
| `src/components/customers/TestDriveTab.tsx` | CREATE | Gradient card showing test drives grouped by status |
| `src/components/customers/ReservationsTab.tsx` | CREATE | Gradient card showing reservations with expiry countdown |
| `src/components/customers/ReservationEditDialog.tsx` | CREATE | Dialog for editing reservation type/deposit |
| `src/components/customers/CustomerDetailKPIs.tsx` | MODIFY | Add masini/testdrives/reserved KPI configs |
| `src/pages/customers/CustomerDetailsPage.tsx` | MODIFY | Replace inline code with component imports |

---

### Task 1: CarsTab Component

**Files:**
- Create: `src/components/customers/CarsTab.tsx`

- [ ] **Step 1: Create CarsTab component**

Create `src/components/customers/CarsTab.tsx` with the full implementation:

```tsx
import { Car, ChevronRight, Lock, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';

interface CarsTabProps {
  customerId: string;
  enabled: boolean;
  onReserve?: () => void;
}

interface UnifiedCar {
  car: {
    id: string;
    make: string;
    model: string;
    year: number;
    vin: string | null;
    stock_number: string;
    primary_image_url: string | null;
    status: string | null;
    list_price: number | null;
  };
  relations: string[];
  group: 'interest' | 'purchased' | 'history';
  contextDate?: string;
}

const RELATION_BADGE_STYLES: Record<string, string> = {
  Rezervată: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800',
  'Test Drive': 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800',
  'În vânzare': 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:border-purple-800',
  Cumpărată: 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800',
};

const formatEur = (price: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
  }).format(price);

export function CarsTab({ customerId, enabled, onReserve }: CarsTabProps) {
  const navigate = useNavigate();

  const { data: cars = [], isLoading, isError } = useQuery({
    queryKey: ['customer-cars-unified', customerId],
    queryFn: async () => {
      if (!customerId) return [];

      const [salesRes, tdRes, resRes] = await Promise.all([
        supabase
          .from('sales')
          .select(
            'car_id, status, created_at, car:cars!car_id(id, make, model, year, vin, stock_number, primary_image_url, status, list_price)'
          )
          .eq('customer_id', customerId)
          .neq('status', 'cancelled'),
        supabase
          .from('test_drives')
          .select(
            'car_id, status, test_drive_date, car:cars!test_drives_car_id_fkey(id, make, model, year, vin, stock_number, primary_image_url, status, list_price)'
          )
          .eq('customer_id', customerId),
        supabase
          .from('car_reservations')
          .select(
            'car_id, reserved_at, car:cars!car_reservations_car_id_fkey(id, make, model, year, vin, stock_number, primary_image_url, status, list_price)'
          )
          .eq('customer_id', customerId)
          .is('released_at', null),
      ]);

      const carMap = new Map<string, UnifiedCar>();

      // Sales
      for (const sale of salesRes.data || []) {
        if (!sale.car) continue;
        const existing = carMap.get(sale.car.id) || {
          car: sale.car,
          relations: [],
          group: 'interest' as const,
          contextDate: undefined,
        };
        const isPurchased = ['delivered', 'livrat'].includes(sale.status);
        existing.relations.push(isPurchased ? 'Cumpărată' : 'În vânzare');
        if (isPurchased) {
          existing.group = 'purchased';
          existing.contextDate = sale.created_at;
        }
        carMap.set(sale.car.id, existing);
      }

      // Test drives
      for (const td of tdRes.data || []) {
        if (!td.car) continue;
        const existing = carMap.get(td.car.id) || {
          car: td.car,
          relations: [],
          group: 'history' as const,
          contextDate: td.test_drive_date || undefined,
        };
        if (!existing.relations.includes('Test Drive')) {
          existing.relations.push('Test Drive');
        }
        if (!existing.contextDate && td.test_drive_date) {
          existing.contextDate = td.test_drive_date;
        }
        carMap.set(td.car.id, existing);
      }

      // Reservations
      for (const res of resRes.data || []) {
        if (!res.car) continue;
        const existing = carMap.get(res.car.id) || {
          car: res.car,
          relations: [],
          group: 'interest' as const,
          contextDate: res.reserved_at,
        };
        if (!existing.relations.includes('Rezervată')) {
          existing.relations.push('Rezervată');
        }
        // Active reservation bumps to interest
        if (existing.group === 'history') {
          existing.group = 'interest';
        }
        carMap.set(res.car.id, existing);
      }

      return Array.from(carMap.values());
    },
    enabled: !!customerId && enabled,
  });

  if (!enabled) return null;

  if (isError) {
    return (
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="text-sm text-muted-foreground">Eroare la încărcarea mașinilor.</p>
      </div>
    );
  }

  const count = cars.length;
  const interestCars = cars.filter((c) => c.group === 'interest');
  const purchasedCars = cars.filter((c) => c.group === 'purchased');
  const historyCars = cars.filter((c) => c.group === 'history');

  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Car className="h-4 w-4 text-primary" />
          Mașini asociate
          {count > 0 && (
            <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
              {count}
            </span>
          )}
        </h3>
        {onReserve && (
          <Button variant="outline" size="xs" onClick={onReserve}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Rezervă
          </Button>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="rounded-md border border-border/60 p-3">
              <div className="flex items-center gap-3">
                <Skeleton className="w-14 h-10 rounded-md" />
                <div className="flex-1">
                  <Skeleton className="h-4 w-32 mb-1.5" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : count === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Car className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">Nicio mașină asociată acestui client.</p>
        </div>
      ) : (
        <div>
          {interestCars.length > 0 && (
            <CarSection title="Mașini de interes" cars={interestCars} navigate={navigate} />
          )}
          {purchasedCars.length > 0 && (
            <CarSection title="Mașini achiziționate" cars={purchasedCars} navigate={navigate} />
          )}
          {historyCars.length > 0 && (
            <CarSection title="Istoric" cars={historyCars} navigate={navigate} />
          )}
        </div>
      )}
    </div>
  );
}

function CarSection({
  title,
  cars,
  navigate,
}: {
  title: string;
  cars: UnifiedCar[];
  navigate: ReturnType<typeof import('react-router-dom').useNavigate>;
}) {
  return (
    <>
      <div className="flex items-center gap-2 mb-2 mt-4 first:mt-0">
        <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{title}</h4>
        <div className="flex-1 border-t border-border/40" />
      </div>
      <div className="space-y-2">
        {cars.map(({ car, relations }) => (
          <div
            key={car.id}
            className="border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 cursor-pointer group"
            onClick={() => navigate(`/cars/${car.id}`)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') navigate(`/cars/${car.id}`);
            }}
            role="button"
            tabIndex={0}
          >
            <div className="flex items-center gap-3">
              {/* Thumbnail */}
              {car.primary_image_url ? (
                <img
                  src={car.primary_image_url}
                  alt={`${car.make} ${car.model}`}
                  className="w-14 h-10 rounded-md object-cover shrink-0 border"
                />
              ) : (
                <div className="w-14 h-10 rounded-md bg-muted flex items-center justify-center shrink-0 border">
                  <Car className="h-4 w-4 text-muted-foreground" />
                </div>
              )}

              {/* Info */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-sm font-medium">
                    {car.make} {car.model} ({car.year})
                  </span>
                  {car.vin && (
                    <span className="text-xs text-muted-foreground font-mono hidden sm:block">
                      ...{car.vin.slice(-6)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {relations.map((rel) => (
                    <Badge
                      key={rel}
                      variant="outline"
                      className={`text-xs px-1.5 py-0 h-4 ${RELATION_BADGE_STYLES[rel] || ''}`}
                    >
                      {rel}
                    </Badge>
                  ))}
                  {car.stock_number && (
                    <span className="text-xs text-muted-foreground">#{car.stock_number}</span>
                  )}
                </div>
              </div>

              {/* Price + Arrow */}
              <div className="flex items-center gap-2 shrink-0">
                {car.list_price != null && car.list_price > 0 && (
                  <span className="text-sm font-semibold hidden sm:block">
                    {formatEur(car.list_price)}
                  </span>
                )}
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: 0 errors (or only pre-existing ones unrelated to CarsTab)

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/CarsTab.tsx
git commit -m "feat: extract CarsTab component with gradient card design and 3-group layout"
```

---

### Task 2: TestDriveTab Component

**Files:**
- Create: `src/components/customers/TestDriveTab.tsx`

- [ ] **Step 1: Create TestDriveTab component**

Create `src/components/customers/TestDriveTab.tsx`:

```tsx
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { TestDriveAddDialog } from '@/components/test-drives/TestDriveAddDialog';
import { TestDriveEditDialog } from '@/components/test-drives/TestDriveEditDialog';
import { TestDriveViewDialog } from '@/components/test-drives/TestDriveViewDialog';
import {
  type TestDriveWithRelations,
  useAllTestDrives,
  useDeleteTestDrive,
  useUpdateTestDriveStatus,
} from '@/hooks/useAllTestDrives';

interface TestDriveTabProps {
  customerId: string;
  enabled: boolean;
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  scheduled: {
    label: 'Programat',
    className: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  },
  in_progress: {
    label: 'În desfășurare',
    className: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  completed: {
    label: 'Finalizat',
    className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800',
  },
  cancelled: {
    label: 'Anulat',
    className: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
  no_show: {
    label: 'Neprezentat',
    className: 'bg-gray-100 text-gray-800 dark:bg-gray-950 dark:text-gray-300 dark:border-gray-800',
  },
};

function safeFormatDate(dateStr: string | null, fmt: string): string {
  if (!dateStr) return '';
  try {
    return format(new Date(dateStr), fmt, { locale: ro });
  } catch {
    return dateStr;
  }
}

export function TestDriveTab({ customerId, enabled }: TestDriveTabProps) {
  const { data: testDrives = [], isLoading, isError } = useAllTestDrives({ customerId });
  const deleteTestDrive = useDeleteTestDrive();
  const updateTestDriveStatus = useUpdateTestDriveStatus();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [viewTd, setViewTd] = useState<TestDriveWithRelations | null>(null);
  const [editTd, setEditTd] = useState<TestDriveWithRelations | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  if (!enabled) return null;

  if (isError) {
    return (
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="text-sm text-muted-foreground">Eroare la încărcarea test drive-urilor.</p>
      </div>
    );
  }

  const count = testDrives.length;

  // Group test drives
  const scheduled = testDrives
    .filter((td) => td.status === 'scheduled' || td.status === 'in_progress')
    .sort((a, b) => {
      const da = a.test_drive_date ? new Date(a.test_drive_date).getTime() : 0;
      const db = b.test_drive_date ? new Date(b.test_drive_date).getTime() : 0;
      return da - db;
    });

  const completed = testDrives
    .filter((td) => td.status === 'completed')
    .sort((a, b) => {
      const da = a.test_drive_date ? new Date(a.test_drive_date).getTime() : 0;
      const db = b.test_drive_date ? new Date(b.test_drive_date).getTime() : 0;
      return db - da;
    });

  const cancelledOrNoShow = testDrives
    .filter((td) => td.status === 'cancelled' || td.status === 'no_show')
    .sort((a, b) => {
      const da = a.test_drive_date ? new Date(a.test_drive_date).getTime() : 0;
      const db = b.test_drive_date ? new Date(b.test_drive_date).getTime() : 0;
      return db - da;
    });

  const renderCard = (td: TestDriveWithRelations) => {
    const badge = STATUS_BADGE[td.status || 'scheduled'] || STATUS_BADGE.scheduled;
    const isScheduled = td.status === 'scheduled' || td.status === 'in_progress';
    const isCompleted = td.status === 'completed';
    const kmDriven =
      td.test_drive_km_end != null && td.test_drive_km_start != null
        ? td.test_drive_km_end - td.test_drive_km_start
        : null;
    const checklist = td.test_drive_checklist as Record<string, boolean> | null;

    return (
      <div
        key={td.id}
        className="border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 group"
      >
        {/* Line 1: Car + Status + Interested */}
        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
          {td.car && (
            <span className="text-sm font-medium">
              {td.car.make} {td.car.model} ({td.car.year})
            </span>
          )}
          <Badge className={`${badge.className} hover:${badge.className} rounded-md`}>
            {badge.label}
          </Badge>
          {isCompleted && td.test_drive_interested != null && (
            <Badge
              variant="outline"
              className={`text-xs px-1.5 py-0 h-4 ${
                td.test_drive_interested
                  ? 'border-green-300 text-green-600'
                  : 'border-gray-300 text-gray-500'
              }`}
            >
              {td.test_drive_interested ? '✓ Interesat' : '✕ Neinteresat'}
            </Badge>
          )}
        </div>

        {/* Line 2: Date, duration, agent, route */}
        <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground mb-1.5">
          {td.test_drive_date && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {safeFormatDate(td.test_drive_date, 'dd MMM yyyy, HH:mm')}
            </span>
          )}
          {td.test_drive_duration && (
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {td.test_drive_duration} min
            </span>
          )}
          {td.agent && (
            <span>
              Agent: {td.agent.full_name || `${td.agent.first_name || ''} ${td.agent.last_name || ''}`.trim()}
            </span>
          )}
          {td.test_drive_route && <span>Rută: {td.test_drive_route}</span>}
          {isCompleted && kmDriven != null && kmDriven > 0 && (
            <span>{kmDriven} km parcurși</span>
          )}
        </div>

        {/* Checklist summary (scheduled only) */}
        {isScheduled && checklist && (
          <div className="flex items-center gap-3 text-xs text-muted-foreground mb-1.5">
            <span className={checklist.id_verified ? 'text-green-600' : ''}>
              {checklist.id_verified ? '☑' : '☐'} Act identitate
            </span>
            <span className={checklist.agreement_signed ? 'text-green-600' : ''}>
              {checklist.agreement_signed ? '☑' : '☐'} Acord semnat
            </span>
            <span className={checklist.insurance_active ? 'text-green-600' : ''}>
              {checklist.insurance_active ? '☑' : '☐'} Asigurare
            </span>
          </div>
        )}

        {/* Customer feedback (completed only, if present) */}
        {isCompleted && td.customer_feedback && (
          <p className="text-xs text-muted-foreground italic truncate mb-1.5">
            &ldquo;{td.customer_feedback}&rdquo;
          </p>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
          {isScheduled && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-50"
              title="Finalizează"
              disabled={updateTestDriveStatus.isPending}
              onClick={() => updateTestDriveStatus.mutate({ id: td.id, status: 'completed' })}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Vezi detalii"
            onClick={() => setViewTd(td)}
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {(isScheduled || isCompleted) && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              title="Editează"
              onClick={() => setEditTd(td)}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive hover:text-destructive"
            title="Șterge"
            disabled={deleteTestDrive.isPending}
            onClick={() => setDeleteConfirm(td.id)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" />
            Test Drive-uri
            {count > 0 && (
              <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
                {count}
              </span>
            )}
          </h3>
          <Button variant="outline" size="xs" onClick={() => setIsAddOpen(true)}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Programează
          </Button>
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div key={i} className="rounded-md border border-border/60 p-3">
                <Skeleton className="h-4 w-40 mb-2" />
                <Skeleton className="h-3 w-56" />
              </div>
            ))}
          </div>
        ) : count === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <CalendarClock className="h-12 w-12 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Niciun test drive pentru acest client.</p>
          </div>
        ) : (
          <div>
            {scheduled.length > 0 && (
              <>
                <div className="flex items-center gap-2 mb-2">
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Programate
                  </h4>
                  <div className="flex-1 border-t border-border/40" />
                </div>
                <div className="space-y-2">{scheduled.map(renderCard)}</div>
              </>
            )}
            {completed.length > 0 && (
              <>
                <div className="flex items-center gap-2 mb-2 mt-4">
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Finalizate
                  </h4>
                  <div className="flex-1 border-t border-border/40" />
                </div>
                <div className="space-y-2">{completed.map(renderCard)}</div>
              </>
            )}
            {cancelledOrNoShow.length > 0 && (
              <>
                <div className="flex items-center gap-2 mb-2 mt-4">
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Anulate / Neprezentări
                  </h4>
                  <div className="flex-1 border-t border-border/40" />
                </div>
                <div className="space-y-2">{cancelledOrNoShow.map(renderCard)}</div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Dialogs */}
      <TestDriveAddDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        customerId={customerId}
      />
      {viewTd && (
        <TestDriveViewDialog
          testDriveId={viewTd.id}
          open={!!viewTd}
          onOpenChange={(open) => { if (!open) setViewTd(null); }}
        />
      )}
      {editTd && (
        <TestDriveEditDialog
          testDrive={editTd}
          open={!!editTd}
          onOpenChange={(open) => { if (!open) setEditTd(null); }}
        />
      )}
      <AlertDialog open={!!deleteConfirm} onOpenChange={(open) => { if (!open) setDeleteConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge test drive</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur vrei să ștergi acest test drive? Această acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteConfirm) deleteTestDrive.mutate(deleteConfirm);
                setDeleteConfirm(null);
              }}
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: 0 errors related to TestDriveTab

Note: The TestDriveEditDialog and TestDriveViewDialog prop shapes may need adjustment. Check the existing component interfaces:
- `TestDriveViewDialog` expects `testDriveId: string` + `open` + `onOpenChange`
- `TestDriveEditDialog` expects `testDrive: TestDriveWithRelations` + `open` + `onOpenChange`

If tsc shows errors on these props, read the actual dialog files and adjust the prop names.

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/TestDriveTab.tsx
git commit -m "feat: extract TestDriveTab component with gradient card, 3-section grouping, checklist summary"
```

---

### Task 3: ReservationEditDialog Component

**Files:**
- Create: `src/components/customers/ReservationEditDialog.tsx`

- [ ] **Step 1: Create ReservationEditDialog**

Create `src/components/customers/ReservationEditDialog.tsx`:

```tsx
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCarReservationMutations } from '@/hooks/useCarReservations';

const schema = z.object({
  reservation_type: z.enum(['temporary', 'deposit']),
  deposit_amount: z.coerce.number().min(0).optional().nullable(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface ReservationEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reservation: {
    id: string;
    car_id: string;
    reservation_type: string;
    deposit_amount: number | null;
  } | null;
}

export function ReservationEditDialog({
  open,
  onOpenChange,
  reservation,
}: ReservationEditDialogProps) {
  const { updateReservation } = useCarReservationMutations();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      reservation_type: (reservation?.reservation_type as 'temporary' | 'deposit') || 'temporary',
      deposit_amount: reservation?.deposit_amount || null,
      notes: '',
    },
  });

  useEffect(() => {
    if (open && reservation) {
      form.reset({
        reservation_type: (reservation.reservation_type as 'temporary' | 'deposit') || 'temporary',
        deposit_amount: reservation.deposit_amount || null,
        notes: '',
      });
    }
  }, [open, reservation, form]);

  const watchType = form.watch('reservation_type');

  const onSubmit = async (values: FormValues) => {
    if (!reservation) return;
    try {
      await updateReservation.mutateAsync({
        id: reservation.id,
        car_id: reservation.car_id,
      });
      toast.success('Rezervare actualizată.');
      onOpenChange(false);
    } catch {
      toast.error('Eroare la actualizarea rezervării.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Editează Rezervarea</DialogTitle>
          <DialogDescription className="sr-only">Formular editare rezervare</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
            <FormField
              control={form.control}
              name="reservation_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm">Tip rezervare</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="temporary">Temporară</SelectItem>
                      <SelectItem value="deposit">Cu avans</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {watchType === 'deposit' && (
              <FormField
                control={form.control}
                name="deposit_amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-sm">Sumă avans (EUR)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        className="h-8 text-sm"
                        placeholder="0"
                        {...field}
                        value={field.value ?? ''}
                        onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : null)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm">Note interne</FormLabel>
                  <FormControl>
                    <Textarea className="text-sm resize-none" rows={2} placeholder="Opțional..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="pt-3 border-t">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => onOpenChange(false)}
              >
                Anulează
              </Button>
              <Button type="submit" size="sm" className="h-8" disabled={updateReservation.isPending}>
                {updateReservation.isPending && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
                Salvează
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/ReservationEditDialog.tsx
git commit -m "feat: add ReservationEditDialog matching TaskFormDialog pattern"
```

---

### Task 4: ReservationsTab Component

**Files:**
- Create: `src/components/customers/ReservationsTab.tsx`

- [ ] **Step 1: Create ReservationsTab component**

Create `src/components/customers/ReservationsTab.tsx`:

```tsx
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Car, Lock, Pencil, Plus, X } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ReservationEditDialog } from './ReservationEditDialog';
import {
  type CarReservation,
  useCarReservationMutations,
  useCarReservations,
} from '@/hooks/useCarReservations';
import { toast } from 'sonner';

interface ReservationsTabProps {
  customerId: string;
  enabled: boolean;
  onReserve?: () => void;
}

function safeFormatDate(dateStr: string | null, fmt: string): string {
  if (!dateStr) return '';
  try {
    return format(new Date(dateStr), fmt, { locale: ro });
  } catch {
    return dateStr;
  }
}

const formatEur = (price: number) =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 0,
  }).format(price);

function getExpiryInfo(expiresAt: string | null): { label: string; className: string } | null {
  if (!expiresAt) return null;
  const now = Date.now();
  const expiry = new Date(expiresAt).getTime();
  const hoursLeft = Math.max(0, Math.round((expiry - now) / 3600000));

  if (expiry <= now) {
    return { label: 'Expirat', className: 'border-red-300 text-red-600 animate-pulse' };
  }
  if (hoursLeft <= 6) {
    return { label: `Expiră în ${hoursLeft}h`, className: 'border-red-300 text-red-600 animate-pulse' };
  }
  if (hoursLeft <= 24) {
    return { label: `Expiră în ${hoursLeft}h`, className: 'border-amber-300 text-amber-600' };
  }
  if (hoursLeft < 48) {
    return { label: `Expiră în ${hoursLeft}h`, className: 'border-blue-300 text-blue-600' };
  }
  const days = Math.round(hoursLeft / 24);
  return { label: `Expiră în ${days} zile`, className: 'border-blue-300 text-blue-600' };
}

function getReleaseReasonBadge(reason: string | null): { label: string; className: string } {
  switch (reason) {
    case 'sold':
      return { label: 'Vândut', className: 'border-green-300 text-green-600' };
    case 'replaced':
      return { label: 'Înlocuit', className: 'border-blue-300 text-blue-600' };
    case 'expired':
      return { label: 'Expirată', className: 'border-red-300 text-red-600' };
    default:
      return { label: 'Anulată', className: 'border-muted-foreground/30 text-muted-foreground' };
  }
}

export function ReservationsTab({ customerId, enabled, onReserve }: ReservationsTabProps) {
  const {
    activeReservations,
    pastReservations,
    isLoading,
    isError,
  } = useCarReservations(customerId);
  const { unreserveCarRpc } = useCarReservationMutations();

  const [editRes, setEditRes] = useState<CarReservation | null>(null);
  const [cancelConfirm, setCancelConfirm] = useState<CarReservation | null>(null);

  if (!enabled) return null;

  if (isError) {
    return (
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="text-sm text-muted-foreground">Eroare la încărcarea rezervărilor.</p>
      </div>
    );
  }

  const totalCount = activeReservations.length + pastReservations.length;

  // Sort active by expiry ascending (soonest first)
  const sortedActive = [...activeReservations].sort((a, b) => {
    const ea = a.expires_at ? new Date(a.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
    const eb = b.expires_at ? new Date(b.expires_at).getTime() : Number.MAX_SAFE_INTEGER;
    return ea - eb;
  });

  return (
    <>
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" />
            Rezervări
            {totalCount > 0 && (
              <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
                {totalCount}
              </span>
            )}
          </h3>
          {onReserve && (
            <Button variant="outline" size="xs" onClick={onReserve}>
              <Plus className="h-3.5 w-3.5 mr-1" />
              Rezervă
            </Button>
          )}
        </div>

        {/* Content */}
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div key={i} className="rounded-md border border-border/60 p-3">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-14 h-10 rounded-md" />
                  <div className="flex-1">
                    <Skeleton className="h-4 w-32 mb-1.5" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : totalCount === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Lock className="h-12 w-12 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Nicio rezervare pentru acest client.</p>
          </div>
        ) : (
          <div>
            {/* Active section */}
            {sortedActive.length > 0 && (
              <>
                <div className="flex items-center gap-2 mb-2">
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active</h4>
                  <div className="flex-1 border-t border-border/40" />
                </div>
                <div className="space-y-2">
                  {sortedActive.map((res) => {
                    const expiry = res.reservation_type === 'temporary' ? getExpiryInfo(res.expires_at) : null;
                    return (
                      <div
                        key={res.id}
                        className="border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md p-3 group"
                      >
                        <div className="flex items-start gap-3">
                          {/* Thumbnail */}
                          <div className="w-14 h-10 rounded-md bg-muted flex items-center justify-center shrink-0 border">
                            <Car className="h-4 w-4 text-muted-foreground" />
                          </div>

                          {/* Info */}
                          <div className="min-w-0 flex-1">
                            {/* Line 1: Car + badges */}
                            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                              <span className="text-sm font-medium">
                                {res.car
                                  ? `${res.car.make} ${res.car.model} (${res.car.year})`
                                  : 'Mașină ștearsă'}
                              </span>
                              <Badge className="bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/30 rounded-md">
                                <Lock className="h-3 w-3 mr-1" />
                                Rezervat
                              </Badge>
                              {expiry && (
                                <Badge variant="outline" className={`text-[10px] px-1.5 py-0 h-4 shrink-0 ${expiry.className}`}>
                                  {expiry.label}
                                </Badge>
                              )}
                              {res.reservation_type === 'deposit' && (
                                <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-green-300 text-green-600 shrink-0">
                                  Cu avans{res.deposit_amount ? ` (${formatEur(res.deposit_amount)})` : ''}
                                </Badge>
                              )}
                            </div>

                            {/* Line 2: Details */}
                            <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                              {res.car?.stock_number && <span>Stoc: #{res.car.stock_number}</span>}
                              {res.car?.vin && (
                                <span className="font-mono hidden sm:inline">...{res.car.vin.slice(-6)}</span>
                              )}
                              <span>
                                {res.reservation_type === 'deposit' ? 'Cu avans' : 'Temporară'}
                              </span>
                              <span>Rezervat: {safeFormatDate(res.reserved_at, 'dd MMM, HH:mm')}</span>
                            </div>

                            {/* Line 3: Price */}
                            {res.car?.list_price != null && res.car.list_price > 0 && (
                              <p className="text-sm font-semibold mt-1">
                                {formatEur(res.car.list_price)}
                              </p>
                            )}
                          </div>

                          {/* Actions */}
                          <div className="flex gap-0.5 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              title="Editează"
                              onClick={() => setEditRes(res)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:text-destructive"
                              title="Anulează"
                              onClick={() => setCancelConfirm(res)}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Past section */}
            {pastReservations.length > 0 && (
              <>
                <div className="flex items-center gap-2 mb-2 mt-4">
                  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Istoric</h4>
                  <div className="flex-1 border-t border-border/40" />
                </div>
                <div className="space-y-2">
                  {pastReservations.map((res) => {
                    const releaseBadge = getReleaseReasonBadge(res.release_reason);
                    return (
                      <div
                        key={res.id}
                        className="border border-border/60 rounded-md p-3 opacity-60"
                      >
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          <span className="text-sm font-medium">
                            {res.car
                              ? `${res.car.make} ${res.car.model} (${res.car.year})`
                              : 'Mașină ștearsă'}
                          </span>
                          <Badge variant="outline" className={`text-[10px] px-1.5 py-0 h-4 ${releaseBadge.className}`}>
                            {releaseBadge.label}
                          </Badge>
                          {res.reservation_type === 'deposit' && res.deposit_amount && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-green-300 text-green-600 shrink-0">
                              Avans: {formatEur(res.deposit_amount)}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                          <span>
                            {safeFormatDate(res.reserved_at, 'dd MMM yyyy')} — {safeFormatDate(res.released_at, 'dd MMM yyyy')}
                          </span>
                          {res.car?.stock_number && <span>Stoc: #{res.car.stock_number}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Edit dialog */}
      <ReservationEditDialog
        open={!!editRes}
        onOpenChange={(open) => { if (!open) setEditRes(null); }}
        reservation={editRes}
      />

      {/* Cancel confirm */}
      <AlertDialog open={!!cancelConfirm} onOpenChange={(open) => { if (!open) setCancelConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Anulează rezervarea</AlertDialogTitle>
            <AlertDialogDescription>
              {cancelConfirm?.car
                ? `Anulezi rezervarea pentru ${cancelConfirm.car.make} ${cancelConfirm.car.model}?`
                : 'Anulezi această rezervare?'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Nu</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!cancelConfirm) return;
                try {
                  await unreserveCarRpc.mutateAsync({
                    p_car_id: cancelConfirm.car_id,
                    p_new_status: 'available',
                  });
                  toast.success('Rezervare anulată!');
                } catch {
                  toast.error('Eroare la anulare.');
                }
                setCancelConfirm(null);
              }}
            >
              Anulează rezervarea
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/ReservationsTab.tsx
git commit -m "feat: extract ReservationsTab with expiry countdown, deposit badges, grouped layout"
```

---

### Task 5: Update CustomerDetailKPIs

**Files:**
- Modify: `src/components/customers/CustomerDetailKPIs.tsx`

- [ ] **Step 1: Add new KPI props and configs**

Add new props to the `CustomerDetailKPIsProps` interface:

```tsx
// After the existing facturi props, add:
  // Mașini KPI data
  interestCarsCount?: number;
  activeReservationsCount?: number;
  purchasedCarsCount?: number;
  purchasedCarsValue?: number;
  // Test Drive KPI data
  scheduledTdCount?: number;
  completedTdCount?: number;
  interestRate?: number;
  cancelledTdCount?: number;
  // Rezervări KPI data
  activeResCount?: number;
  expiringTodayCount?: number;
  depositResCount?: number;
  totalDepositValue?: number;
```

Add the imports at the top (after existing imports):

```tsx
import {
  // ... existing imports ...
  Car,
  Lock,
  CalendarClock,
  ShoppingCart,
  XCircle,
  Banknote,
} from 'lucide-react';
```

Add three new config entries to the `configs` record inside the component:

```tsx
    masini: [
      {
        label: 'Mașini de interes',
        value: String(interestCarsCount ?? 0),
        icon: Car,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Rezervări active',
        value: String(activeReservationsCount ?? 0),
        icon: Lock,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
        onClick: () => changeTab('reserved'),
      },
      {
        label: 'Achiziționate',
        value: String(purchasedCarsCount ?? 0),
        icon: ShoppingCart,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Valoare totală',
        value: formatCurrency(purchasedCarsValue),
        icon: CreditCard,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
      },
    ],
    testdrives: [
      {
        label: 'Programate',
        value: String(scheduledTdCount ?? 0),
        icon: CalendarClock,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Finalizate',
        value: String(completedTdCount ?? 0),
        icon: CheckCircle,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Rata interes',
        value: formatPercent(interestRate),
        icon: TrendingUp,
        iconBg: colors.purple.bg,
        iconColor: colors.purple.text,
      },
      {
        label: 'Anulate',
        value: String(cancelledTdCount ?? 0),
        icon: XCircle,
        iconBg: colors.red.bg,
        iconColor: colors.red.text,
      },
    ],
    reserved: [
      {
        label: 'Active',
        value: String(activeResCount ?? 0),
        icon: Lock,
        iconBg: colors.blue.bg,
        iconColor: colors.blue.text,
      },
      {
        label: 'Expiră azi',
        value: String(expiringTodayCount ?? 0),
        icon: Clock,
        iconBg: colors.amber.bg,
        iconColor: colors.amber.text,
      },
      {
        label: 'Cu avans',
        value: String(depositResCount ?? 0),
        icon: CreditCard,
        iconBg: colors.green.bg,
        iconColor: colors.green.text,
      },
      {
        label: 'Total avans',
        value: formatCurrency(totalDepositValue),
        icon: Banknote,
        iconBg: colors.emerald.bg,
        iconColor: colors.emerald.text,
      },
    ],
```

Note: `Banknote` is from `lucide-react`. If it doesn't exist, use `Receipt` instead.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/CustomerDetailKPIs.tsx
git commit -m "feat: add contextual KPIs for masini, testdrives, reserved tabs"
```

---

### Task 6: Wire Components into CustomerDetailsPage

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

This is the most critical task — removing ~800 lines of inline code and replacing with component imports.

- [ ] **Step 1: Add imports for new components**

At the top of CustomerDetailsPage.tsx, add:

```tsx
import { CarsTab } from '@/components/customers/CarsTab';
import { TestDriveTab } from '@/components/customers/TestDriveTab';
import { ReservationsTab } from '@/components/customers/ReservationsTab';
```

- [ ] **Step 2: Remove inline tab state variables**

Remove these `useState` declarations (lines ~265-279):

```tsx
// REMOVE these lines:
const [isReserveDialogOpen, setIsReserveDialogOpen] = useState(false);
const [reserveSearch, setReserveSearch] = useState('');
const [selectedReserveCarId, setSelectedReserveCarId] = useState<string | null>(null);
const [selectedCancelCarIds, setSelectedCancelCarIds] = useState<Set<string>>(new Set());
const [viewingRes, setViewingRes] = useState<(typeof allReservations)[0] | null>(null);
const [isEditingRes, setIsEditingRes] = useState(false);
const [editCarId, setEditCarId] = useState<string | null>(null);
const [editCarSearch, setEditCarSearch] = useState('');
const [editCarSearchOpen, setEditCarSearchOpen] = useState(false);
const [viewTestDrive, setViewTestDrive] = useState<TestDriveWithRelations | null>(null);
const [editTestDrive, setEditTestDrive] = useState<TestDriveWithRelations | null>(null);
const [isAddTestDriveOpen, setIsAddTestDriveOpen] = useState(false);
```

Keep the `isReserveDialogOpen` state since it's used by the CarsTab and ReservationsTab `onReserve` prop. Actually, keep a simpler version:

```tsx
const [isReserveDialogOpen, setIsReserveDialogOpen] = useState(false);
```

- [ ] **Step 3: Remove inline data hooks that are now encapsulated**

The `useAllTestDrives`, `useDeleteTestDrive`, `useUpdateTestDriveStatus` calls can be removed since TestDriveTab handles its own data. However, check if `allTestDrives` is used elsewhere on the page (e.g., KPI calculations). If it is, keep the hook call but remove the test-drive-specific mutation hooks.

Similarly, `useCarReservations` data is used for:
1. The reservations tab (now encapsulated in ReservationsTab)
2. The `reservedCars` filter for sidebar badge count
3. KPI calculations

Keep `useCarReservations` for KPI/sidebar data, remove the mutation hooks (`updateReservation`, `unreserveCarRpc`).

The `customerCarsUnified` query is used for:
1. The cars tab (now encapsulated in CarsTab)
2. Sidebar badge count

Keep it for sidebar badge count OR rely on the query cache from CarsTab (same query key: `['customer-cars-unified', id]`). Simplest: keep the query since the sidebar needs the count.

- [ ] **Step 4: Replace inline masini tab content**

Replace the `<TabsContent value="masini">` block (lines ~1363-1425) with:

```tsx
<TabsContent
  value="masini"
  className="flex-1 min-h-0 data-[state=inactive]:hidden px-4 pb-4 mt-0"
>
  <CarsTab
    customerId={customer.id}
    enabled={activeTab === 'masini'}
    onReserve={() => setIsReserveDialogOpen(true)}
  />
</TabsContent>
```

- [ ] **Step 5: Replace inline testdrives tab content**

Replace the `<TabsContent value="testdrives">` block (lines ~1437-1724) with:

```tsx
<TabsContent
  value="testdrives"
  className="flex-1 min-h-0 data-[state=inactive]:hidden px-4 pb-4 mt-0"
>
  <TestDriveTab
    customerId={customer.id}
    enabled={activeTab === 'testdrives'}
  />
</TabsContent>
```

- [ ] **Step 6: Replace inline reserved tab content**

Replace the `<TabsContent value="reserved">` block (lines ~1752-2080+) with:

```tsx
<TabsContent
  value="reserved"
  className="flex-1 min-h-0 data-[state=inactive]:hidden px-4 pb-4 mt-0"
>
  <ReservationsTab
    customerId={customer.id}
    enabled={activeTab === 'reserved'}
    onReserve={() => setIsReserveDialogOpen(true)}
  />
</TabsContent>
```

- [ ] **Step 7: Remove the inline reservation view/edit dialog**

The large `<Dialog>` block for reservation viewing/editing (lines ~2082-2500+) should be removed since ReservationsTab now handles its own dialogs.

- [ ] **Step 8: Remove the inline TestDrive dialog instances**

Remove the `<TestDriveAddDialog>`, `<TestDriveEditDialog>`, `<TestDriveViewDialog>` instances that were rendered from the page level — they're now rendered inside `TestDriveTab`.

- [ ] **Step 9: Clean up unused imports**

Remove imports that are no longer used after the extraction:
- `TestDriveAddDialog`, `TestDriveEditDialog`, `TestDriveViewDialog` (if only used by the inline tabs)
- `TestDriveWithRelations` type import (if only used for state variables)
- `useAllTestDrives`, `useDeleteTestDrive`, `useUpdateTestDriveStatus` (if fully encapsulated)
- Various lucide icons only used by the removed inline code: `CalendarClock`, `Lock`, `Eye`, `CheckCircle2`, etc. (check each before removing)
- `Checkbox` import (if only used by the bulk cancel feature)

- [ ] **Step 10: Pass new KPI data to CustomerDetailKPIs**

In the `<CustomerDetailKPIs>` component call, add the new props. The data comes from the hooks that are still on the page:

```tsx
<CustomerDetailKPIs
  // ... existing props ...
  // Mașini KPIs
  interestCarsCount={customerCarsUnified.filter(c => c.relations?.some(r => r !== 'Cumpărată')).length}
  activeReservationsCount={activeReservations.length}
  purchasedCarsCount={customerCarsUnified.filter(c => c.relations?.includes('Cumpărată')).length}
  purchasedCarsValue={/* sum of list_price for purchased cars */}
  // Test Drive KPIs
  scheduledTdCount={allTestDrives.filter(td => td.status === 'scheduled' || td.status === 'in_progress').length}
  completedTdCount={allTestDrives.filter(td => td.status === 'completed').length}
  interestRate={/* % of completed with interested=true */}
  cancelledTdCount={allTestDrives.filter(td => td.status === 'cancelled' || td.status === 'no_show').length}
  // Rezervări KPIs
  activeResCount={activeReservations.length}
  expiringTodayCount={activeReservations.filter(r => r.reservation_type === 'temporary' && r.expires_at && (new Date(r.expires_at).getTime() - Date.now()) < 86400000).length}
  depositResCount={activeReservations.filter(r => r.reservation_type === 'deposit').length}
  totalDepositValue={activeReservations.reduce((sum, r) => sum + (r.deposit_amount || 0), 0)}
/>
```

Compute `interestRate` and `purchasedCarsValue` as local variables before the JSX:

```tsx
const completedTds = allTestDrives.filter(td => td.status === 'completed');
const interestedTds = completedTds.filter(td => td.test_drive_interested);
const interestRate = completedTds.length > 0 ? (interestedTds.length / completedTds.length) * 100 : undefined;

const purchasedCarsValue = customerCarsUnified
  .filter(c => c.relations?.includes('Cumpărată'))
  .reduce((sum, c) => sum + (c.car?.list_price || 0), 0);
```

- [ ] **Step 11: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Fix any remaining type errors from the refactoring.

- [ ] **Step 12: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "refactor: replace inline masini/testdrives/reserved tabs with extracted components"
```

---

### Task 7: Verify in Browser + Fix Issues

**Files:**
- Possibly any of the 4 new files + CustomerDetailsPage.tsx

- [ ] **Step 1: Start dev server and navigate to a customer with data**

Run: `npm run dev` (port 8080)

Navigate to a customer detail page that has:
- At least 1 car linked (via sale or reservation)
- At least 1 test drive
- At least 1 reservation

- [ ] **Step 2: Check CarsTab (Mașini)**

Verify:
- Gradient card renders with correct header (Car icon + "Mașini asociate" + count badge)
- Cars are grouped into sections (interest/purchased/history)
- Section headers show with horizontal line
- Each car card shows: thumbnail (or fallback), make/model/year, VIN last 6, relation badges, price, ChevronRight
- Click navigates to `/cars/:id`
- Empty state shows when customer has no cars
- "Rezervă" button works → opens ReserveCarDialog
- Responsive: VIN hidden on mobile, price always visible

- [ ] **Step 3: Check TestDriveTab**

Verify:
- Gradient card renders with CalendarClock icon + "Test Drive-uri" + count badge
- Test drives grouped into Programate/Finalizate/Anulate sections
- Scheduled cards show: car, date, status badge, agent, duration, route, checklist indicators
- Completed cards show: interested badge (green/gray), km driven, customer feedback (italic, truncated)
- Cancelled/no_show cards show minimal info
- "Programează" button → opens TestDriveAddDialog with customerId pre-filled
- Finalizează button (green check) → changes status to completed
- Edit/View/Delete buttons work correctly
- Hover-visible actions on desktop, always visible on mobile

- [ ] **Step 4: Check ReservationsTab**

Verify:
- Gradient card renders with Lock icon + "Rezervări" + count badge
- Active section sorted by expiry (soonest first)
- Active cards show: car thumbnail (fallback), car name, "Rezervat" badge, expiry countdown, deposit badge
- Expiry countdown colors: blue (>24h), amber (<24h), red (<6h, pulsing), "Expirat" if past
- Deposit badge shows amount
- Past cards show: release reason badge, date range, opacity-60
- Edit button → opens ReservationEditDialog
- Cancel button → confirm dialog → unreserves
- "Rezervă" button → opens ReserveCarDialog

- [ ] **Step 5: Check KPIs**

Verify:
- Default tab (info/notes/etc): shows original 4 KPIs
- Mașini tab: shows Mașini de interes / Rezervări active / Achiziționate / Valoare totală
- Test Drive tab: shows Programate / Finalizate / Rata interes / Anulate
- Rezervări tab: shows Active / Expiră azi / Cu avans / Total avans

- [ ] **Step 6: Fix any issues found**

Fix TypeScript errors, visual bugs, spacing issues. Common things to check:
- Badge hover states (should preserve background on hover)
- Section spacing (mt-4 between sections, space-y-2 between cards)
- Dialog opening/closing (no stale state)
- Mobile responsive (single column, no overflow)

- [ ] **Step 7: Commit fixes**

```bash
git add -A
git commit -m "fix: address visual and functional issues found during browser verification"
```

---

### Task 8: Biome Format + TypeScript Check

- [ ] **Step 1: Run Biome formatter**

```bash
npx @biomejs/biome format --write src/components/customers/CarsTab.tsx src/components/customers/TestDriveTab.tsx src/components/customers/ReservationsTab.tsx src/components/customers/ReservationEditDialog.tsx src/components/customers/CustomerDetailKPIs.tsx src/pages/customers/CustomerDetailsPage.tsx
```

- [ ] **Step 2: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: 0 errors

- [ ] **Step 3: Run existing tests**

```bash
npx vitest run --reporter=verbose 2>&1 | tail -20
```

Expected: All existing tests pass. No new tests needed since we're extracting existing functionality.

- [ ] **Step 4: Commit if any formatting changes**

```bash
git add -A
git commit -m "style: biome format new tab components"
```
