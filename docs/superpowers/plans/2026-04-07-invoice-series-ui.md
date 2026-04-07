# Invoice Series UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Serii Facturi Fiscale" card on Setări → Serii documente for managing ANAF-declared invoice series (create, edit, deactivate, delete).

**Architecture:** New `InvoiceSeriesCard` component rendered below existing `DocumentSeriesTab` content. Data layer via `useInvoiceSeries` hook (query + 4 mutation hooks) following the existing `useDocumentSeries` pattern. Validation logic in a pure utility for testability.

**Tech Stack:** React 18, TanStack Query, Supabase, TailwindCSS, shadcn/ui, Vitest

---

## File Structure

**New files:**
- `src/lib/invoiceSeriesValidation.ts` — pure validation functions (prefix regex, declared_at constraints)
- `src/hooks/useInvoiceSeries.ts` — query + mutation hooks
- `src/components/settings/InvoiceSeriesCard.tsx` — card component with table/mobile view
- `src/components/settings/AddInvoiceSeriesDialog.tsx` — add dialog
- `src/test/invoice-series-validation.test.ts` — unit tests for validation
- `src/test/invoice-series.test.ts` — unit tests for component logic

**Modified files:**
- `src/lib/queryKeys.ts` — add `invoiceSeries` key
- `src/components/settings/DocumentSeriesTab.tsx` — render `InvoiceSeriesCard` below existing card

---

### Task 1: Validation utilities + tests

**Files:**
- Create: `src/lib/invoiceSeriesValidation.ts`
- Create: `src/test/invoice-series-validation.test.ts`

- [ ] **Step 1: Write validation tests**

```ts
// src/test/invoice-series-validation.test.ts
import { describe, expect, it } from 'vitest';
import {
  isValidPrefix,
  normalizePrefix,
  isValidDeclaredAt,
} from '@/lib/invoiceSeriesValidation';

describe('normalizePrefix', () => {
  it('converts to uppercase', () => {
    expect(normalizePrefix('fv')).toBe('FV');
    expect(normalizePrefix('Abc123')).toBe('ABC123');
  });

  it('strips non-alphanumeric characters', () => {
    expect(normalizePrefix('FV-01')).toBe('FV01');
    expect(normalizePrefix('F V')).toBe('FV');
  });

  it('returns empty string for empty input', () => {
    expect(normalizePrefix('')).toBe('');
  });
});

describe('isValidPrefix', () => {
  it('accepts uppercase letters and digits', () => {
    expect(isValidPrefix('FV')).toBe(true);
    expect(isValidPrefix('FS01')).toBe(true);
    expect(isValidPrefix('A')).toBe(true);
    expect(isValidPrefix('ABC1234567')).toBe(true);
  });

  it('rejects empty string', () => {
    expect(isValidPrefix('')).toBe(false);
  });

  it('rejects strings longer than 10 chars', () => {
    expect(isValidPrefix('ABCDEFGHIJK')).toBe(false);
  });

  it('rejects lowercase', () => {
    expect(isValidPrefix('fv')).toBe(false);
  });

  it('rejects special characters', () => {
    expect(isValidPrefix('FV-01')).toBe(false);
    expect(isValidPrefix('FV 01')).toBe(false);
  });
});

describe('isValidDeclaredAt', () => {
  it('accepts today', () => {
    const today = new Date().toISOString().split('T')[0];
    expect(isValidDeclaredAt(today)).toBe(true);
  });

  it('accepts past dates', () => {
    expect(isValidDeclaredAt('2025-01-01')).toBe(true);
  });

  it('rejects future dates', () => {
    const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    expect(isValidDeclaredAt(future)).toBe(false);
  });

  it('accepts null (optional)', () => {
    expect(isValidDeclaredAt(null)).toBe(true);
  });

  it('accepts empty string (treated as null)', () => {
    expect(isValidDeclaredAt('')).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests — verify they fail**

Run: `npx vitest run src/test/invoice-series-validation.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement validation utilities**

```ts
// src/lib/invoiceSeriesValidation.ts
const PREFIX_REGEX = /^[A-Z0-9]{1,10}$/;

/**
 * Normalize prefix input: uppercase, strip non-alphanumeric.
 */
export function normalizePrefix(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Validate prefix format: 1-10 uppercase alphanumeric characters.
 */
export function isValidPrefix(prefix: string): boolean {
  return PREFIX_REGEX.test(prefix);
}

/**
 * Validate declared_at: must be ≤ today. Null/empty is valid (optional field).
 */
export function isValidDeclaredAt(date: string | null): boolean {
  if (!date || date === '') return true;
  const d = new Date(date);
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  return d <= today;
}
```

- [ ] **Step 4: Run tests — verify they pass**

Run: `npx vitest run src/test/invoice-series-validation.test.ts`
Expected: all PASS

- [ ] **Step 5: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 6: Commit**

```bash
git add src/lib/invoiceSeriesValidation.ts src/test/invoice-series-validation.test.ts
git commit -m "feat: invoice series prefix and date validation utilities"
```

---

### Task 2: Query key + `useInvoiceSeries` hook

**Files:**
- Modify: `src/lib/queryKeys.ts`
- Create: `src/hooks/useInvoiceSeries.ts`

- [ ] **Step 1: Add query key**

In `src/lib/queryKeys.ts`, add after `documentSeries`:

```ts
invoiceSeries: (dealershipId?: string) => ['invoice-series', dealershipId] as const,
```

- [ ] **Step 2: Create useInvoiceSeries hook**

```ts
// src/hooks/useInvoiceSeries.ts
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface InvoiceSeries {
  id: string;
  dealership_id: string;
  prefix: string;
  description: string | null;
  current_number: number;
  is_active: boolean;
  declared_at: string | null;
  created_at: string;
  updated_at: string;
}

export function useInvoiceSeries() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: queryKeys.invoiceSeries(dealershipId),
    queryFn: async () => {
      if (!dealershipId) return [];

      const { data, error } = await supabase
        .from('invoice_series')
        .select('*')
        .eq('dealership_id', dealershipId)
        .order('created_at');

      if (error) throw error;
      return (data || []) as InvoiceSeries[];
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60 * 1000,
  });
}

export function useAddInvoiceSeries() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      prefix: string;
      description?: string;
      declared_at?: string | null;
    }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID lipsă');

      const { data, error } = await supabase
        .from('invoice_series')
        .insert({
          dealership_id: profile.dealership_id,
          prefix: input.prefix,
          description: input.description || null,
          declared_at: input.declared_at || null,
        })
        .select()
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new Error('Prefix-ul există deja pentru acest dealership');
        }
        throw error;
      }
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceSeries(profile?.dealership_id) });
      toast.success('Serie de facturi adăugată');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useUpdateInvoiceSeries() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      id: string;
      prefix?: string;
      description?: string | null;
      declared_at?: string | null;
    }) => {
      const { id, ...updateData } = input;
      const { error } = await supabase
        .from('invoice_series')
        .update(updateData)
        .eq('id', id);

      if (error) {
        if (error.code === '23505') {
          throw new Error('Prefix-ul există deja pentru acest dealership');
        }
        throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceSeries(profile?.dealership_id) });
      toast.success('Serie actualizată');
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

export function useDeleteInvoiceSeries() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('invoice_series')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceSeries(profile?.dealership_id) });
      toast.success('Serie ștearsă');
    },
    onError: () => {
      toast.error('Eroare la ștergerea seriei');
    },
  });
}

export function useToggleInvoiceSeries() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from('invoice_series')
        .update({ is_active })
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoiceSeries(profile?.dealership_id) });
      toast.success(variables.is_active ? 'Serie activată' : 'Serie dezactivată');
    },
    onError: () => {
      toast.error('Eroare la actualizarea seriei');
    },
  });
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 4: Commit**

```bash
git add src/lib/queryKeys.ts src/hooks/useInvoiceSeries.ts
git commit -m "feat: useInvoiceSeries hook with CRUD mutations"
```

---

### Task 3: AddInvoiceSeriesDialog component

**Files:**
- Create: `src/components/settings/AddInvoiceSeriesDialog.tsx`

- [ ] **Step 1: Create the dialog**

```tsx
// src/components/settings/AddInvoiceSeriesDialog.tsx
import { CalendarIcon, Loader2, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAddInvoiceSeries } from '@/hooks/useInvoiceSeries';
import { isValidDeclaredAt, isValidPrefix, normalizePrefix } from '@/lib/invoiceSeriesValidation';

export function AddInvoiceSeriesDialog() {
  const [open, setOpen] = useState(false);
  const [prefix, setPrefix] = useState('');
  const [description, setDescription] = useState('');
  const [declaredAt, setDeclaredAt] = useState('');
  const addSeries = useAddInvoiceSeries();

  const normalizedPrefix = normalizePrefix(prefix);
  const prefixValid = isValidPrefix(normalizedPrefix);
  const dateValid = isValidDeclaredAt(declaredAt || null);
  const canSubmit = prefixValid && dateValid && !addSeries.isPending;

  const handleSubmit = () => {
    if (!canSubmit) return;
    addSeries.mutate(
      {
        prefix: normalizedPrefix,
        description: description.trim() || undefined,
        declared_at: declaredAt || null,
      },
      {
        onSuccess: () => {
          setPrefix('');
          setDescription('');
          setDeclaredAt('');
          setOpen(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus className="h-4 w-4 mr-1.5" />
          Adaugă serie
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Serie nouă de facturi fiscale</DialogTitle>
          <DialogDescription>
            Adăugați o serie declarată la ANAF pentru numerotarea facturilor fiscale.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="ais-prefix">Prefix *</Label>
            <Input
              id="ais-prefix"
              value={prefix}
              onChange={(e) => setPrefix(normalizePrefix(e.target.value))}
              placeholder="Ex: FV, FS"
              maxLength={10}
              className="uppercase"
            />
            {prefix && !prefixValid && (
              <p className="text-xs text-destructive">1-10 caractere, doar litere mari și cifre</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ais-desc">Descriere</Label>
            <Input
              id="ais-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Facturi vânzări auto"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ais-date">Declarată la ANAF</Label>
            <Input
              id="ais-date"
              type="date"
              value={declaredAt}
              onChange={(e) => setDeclaredAt(e.target.value)}
              max={new Date().toISOString().split('T')[0]}
            />
            {declaredAt && !dateValid && (
              <p className="text-xs text-destructive">Data nu poate fi în viitor</p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Anulează
          </Button>
          <Button onClick={handleSubmit} disabled={!canSubmit}>
            {addSeries.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Plus className="h-4 w-4 mr-1.5" />
            )}
            Adaugă
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/settings/AddInvoiceSeriesDialog.tsx
git commit -m "feat: AddInvoiceSeriesDialog for fiscal invoice series"
```

---

### Task 4: InvoiceSeriesCard component

**Files:**
- Create: `src/components/settings/InvoiceSeriesCard.tsx`

- [ ] **Step 1: Create the card component**

```tsx
// src/components/settings/InvoiceSeriesCard.tsx
import { format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  CheckCircle2,
  Loader2,
  PauseCircle,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  type InvoiceSeries,
  useDeleteInvoiceSeries,
  useInvoiceSeries,
  useToggleInvoiceSeries,
  useUpdateInvoiceSeries,
} from '@/hooks/useInvoiceSeries';
import { AddInvoiceSeriesDialog } from './AddInvoiceSeriesDialog';

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd MMM yyyy', { locale: ro });
  } catch {
    return '—';
  }
}

function SeriesActions({ series }: { series: InvoiceSeries }) {
  const toggleSeries = useToggleInvoiceSeries();
  const deleteSeries = useDeleteInvoiceSeries();
  const canDelete = series.current_number === 0;

  return (
    <div className="flex items-center gap-1">
      {series.is_active ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="sm" className="h-7 text-xs">
              <PauseCircle className="h-3.5 w-3.5 mr-1" />
              Dezactivează
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Dezactivezi seria {series.prefix}?</AlertDialogTitle>
              <AlertDialogDescription>
                Dezactivarea oprește emiterea facturilor pe această serie. Facturile storno vor putea
                folosi în continuare seria originală.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Anulează</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => toggleSeries.mutate({ id: series.id, is_active: false })}
              >
                Dezactivează
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 text-xs"
          onClick={() => toggleSeries.mutate({ id: series.id, is_active: true })}
        >
          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
          Activează
        </Button>
      )}
      {canDelete && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive">
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Ștergi seria {series.prefix}?</AlertDialogTitle>
              <AlertDialogDescription>
                Seria nu a fost folosită și poate fi ștearsă definitiv.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Anulează</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => deleteSeries.mutate(series.id)}
              >
                Șterge
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}

function InlineEditCell({
  series,
  field,
  value,
  type = 'text',
}: {
  series: InvoiceSeries;
  field: 'description' | 'declared_at' | 'prefix';
  value: string;
  type?: string;
}) {
  const updateSeries = useUpdateInvoiceSeries();
  const disabled = field === 'prefix' && series.current_number > 0;

  const handleBlur = (newValue: string) => {
    const currentValue = series[field] ?? '';
    if (newValue === currentValue) return;
    updateSeries.mutate({ id: series.id, [field]: newValue || null });
  };

  return (
    <Input
      type={type}
      defaultValue={value}
      disabled={disabled}
      onBlur={(e) => handleBlur(e.target.value)}
      className="h-8 text-xs"
      max={field === 'declared_at' ? new Date().toISOString().split('T')[0] : undefined}
    />
  );
}

export function InvoiceSeriesCard() {
  const { data: series, isLoading } = useInvoiceSeries();

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-6 w-56" />
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-8 w-40" />
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-6 w-24" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <ReceiptText className="h-5 w-5" />
              Serii Facturi Fiscale
            </CardTitle>
            <CardDescription className="mt-1">
              Serii declarate la ANAF pentru numerotarea facturilor fiscale. Numerotarea este
              secvențială și fără goluri.
            </CardDescription>
          </div>
          <AddInvoiceSeriesDialog />
        </div>
      </CardHeader>
      <CardContent>
        {!series || series.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <ReceiptText className="h-8 w-8 mb-2 opacity-50" />
            <p className="text-sm">Nicio serie de facturi configurată.</p>
            <p className="text-xs mt-1">Adăugați o serie pentru a putea emite facturi fiscale.</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block rounded-md border overflow-auto">
              <Table className="table-fixed w-full">
                <colgroup>
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '25%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '18%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '25%' }} />
                </colgroup>
                <TableHeader className="bg-muted/40">
                  <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                    <TableHead className="h-10 px-3 font-medium text-muted-foreground">
                      Prefix
                    </TableHead>
                    <TableHead className="h-10 px-3 font-medium text-muted-foreground">
                      Descriere
                    </TableHead>
                    <TableHead className="h-10 px-3 font-medium text-muted-foreground">
                      Nr. Curent
                    </TableHead>
                    <TableHead className="h-10 px-3 font-medium text-muted-foreground">
                      Declarată la
                    </TableHead>
                    <TableHead className="h-10 px-3 font-medium text-muted-foreground">
                      Status
                    </TableHead>
                    <TableHead className="h-10 px-3 font-medium text-muted-foreground">
                      Acțiuni
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {series.map((s) => (
                    <TableRow key={s.id} className="border-b">
                      <TableCell className="p-3 align-middle">
                        {s.current_number > 0 ? (
                          <Badge variant="outline" className="font-mono text-sm">
                            {s.prefix}
                          </Badge>
                        ) : (
                          <InlineEditCell
                            series={s}
                            field="prefix"
                            value={s.prefix}
                          />
                        )}
                      </TableCell>
                      <TableCell className="p-3 align-middle">
                        <InlineEditCell
                          series={s}
                          field="description"
                          value={s.description || ''}
                        />
                      </TableCell>
                      <TableCell className="p-3 align-middle text-center">
                        <span className="font-mono text-sm font-medium">{s.current_number}</span>
                      </TableCell>
                      <TableCell className="p-3 align-middle">
                        <InlineEditCell
                          series={s}
                          field="declared_at"
                          value={s.declared_at || ''}
                          type="date"
                        />
                      </TableCell>
                      <TableCell className="p-3 align-middle">
                        {s.is_active ? (
                          <Badge className="bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400 border-green-200 dark:border-green-800">
                            Activă
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Inactivă</Badge>
                        )}
                      </TableCell>
                      <TableCell className="p-3 align-middle">
                        <SeriesActions series={s} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile Cards */}
            <div className="grid gap-3 md:hidden">
              {series.map((s) => (
                <div key={s.id} className="rounded-md border p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono">{s.prefix}</Badge>
                      {s.is_active ? (
                        <Badge className="bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400 border-green-200 dark:border-green-800 text-[10px]">
                          Activă
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px]">Inactivă</Badge>
                      )}
                    </div>
                    <span className="font-mono text-sm font-medium">#{s.current_number}</span>
                  </div>
                  {s.description && (
                    <p className="text-xs text-muted-foreground">{s.description}</p>
                  )}
                  {s.declared_at && (
                    <p className="text-xs text-muted-foreground">
                      Declarată: {formatDate(s.declared_at)}
                    </p>
                  )}
                  <SeriesActions series={s} />
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/settings/InvoiceSeriesCard.tsx
git commit -m "feat: InvoiceSeriesCard with inline edit, status toggle, delete"
```

---

### Task 5: Wire InvoiceSeriesCard into DocumentSeriesTab

**Files:**
- Modify: `src/components/settings/DocumentSeriesTab.tsx`

- [ ] **Step 1: Import and render InvoiceSeriesCard**

At the top of `DocumentSeriesTab.tsx`, add:

```ts
import { InvoiceSeriesCard } from './InvoiceSeriesCard';
```

At the end of the component return, after the closing `</>` fragment (line 276), wrap the existing return in a parent fragment and add InvoiceSeriesCard. Change the return from:

```tsx
  return (
    <>
      <Card>
        {/* existing document series card content */}
      </Card>
      {hasChanges && (
        <div className="sticky bottom-0 ...">...</div>
      )}
    </>
  );
```

To:

```tsx
  return (
    <div className="space-y-5">
      <Card>
        {/* existing document series card content — unchanged */}
      </Card>
      {hasChanges && (
        <div className="sticky bottom-0 z-10 flex items-center justify-between rounded-md border bg-card p-3 shadow-sm">
          <span className="text-sm text-muted-foreground">Ai modificări nesalvate</span>
          <Button size="sm" onClick={handleSave} disabled={updateSeries.isPending}>
            <Save className="h-4 w-4 mr-1" />
            {updateSeries.isPending ? 'Se salvează...' : 'Salvează Modificările'}
          </Button>
        </div>
      )}
      <InvoiceSeriesCard />
    </div>
  );
```

The key changes: wrap in `<div className="space-y-5">` instead of `<>`, remove `mt-4` from sticky bar (space-y handles it), add `<InvoiceSeriesCard />` at the end.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Verify in browser**

Open `http://localhost:8080/setari/serii`. Should show existing document series card PLUS new "Serii Facturi Fiscale" card below with empty state.

- [ ] **Step 4: Commit**

```bash
git add src/components/settings/DocumentSeriesTab.tsx
git commit -m "feat: render InvoiceSeriesCard on document series settings page"
```

---

### Task 6: Final verification

**Files:** none (verification only)

- [ ] **Step 1: Run all tests**

Run: `npx vitest run src/test/invoice-series-validation.test.ts`
Expected: all PASS

- [ ] **Step 2: Run full test suite**

Run: `npx vitest run`
Expected: no new failures

- [ ] **Step 3: TypeScript check**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 4: Browser verification — empty state**

1. Open `http://localhost:8080/setari/serii`
2. Verify "Serii Facturi Fiscale" card appears below document series
3. Verify empty state: icon + "Nicio serie de facturi configurată"

- [ ] **Step 5: Browser verification — add series**

1. Click "Adaugă serie"
2. Enter prefix "FV", description "Facturi vânzări", date today
3. Click "Adaugă" → toast success
4. Verify series appears in table with status "Activă", Nr. Curent = 0

- [ ] **Step 6: Browser verification — edit and actions**

1. Edit description inline → blur → toast success
2. Click "Dezactivează" → confirmation dialog → confirm → status changes to "Inactivă"
3. Click "Activează" → status back to "Activă"
4. Click delete (trash icon, only visible since current_number = 0) → confirm → series removed

- [ ] **Step 7: Biome format**

Run: `npx @biomejs/biome format --write src/lib/invoiceSeriesValidation.ts src/hooks/useInvoiceSeries.ts src/components/settings/InvoiceSeriesCard.tsx src/components/settings/AddInvoiceSeriesDialog.tsx src/components/settings/DocumentSeriesTab.tsx src/test/invoice-series-validation.test.ts`
Expected: formatted
