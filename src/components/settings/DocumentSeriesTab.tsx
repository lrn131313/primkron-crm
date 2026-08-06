import { Eye, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  DOCUMENT_TYPE_LABELS,
  SERII_CARE_CHIAR_NUMEROTEAZA,
  useDocumentSeries,
  useUpdateDocumentSeries,
} from '@/hooks/useDocumentSeries';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { InvoiceSeriesCard } from './InvoiceSeriesCard';

function formatPreview(prefix: string, nextNumber: number, padding: number): string {
  return `${prefix}${String(nextNumber).padStart(padding, '0')}`;
}

interface SeriesEdit {
  prefix: string;
  next_number: number;
}

export function DocumentSeriesTab() {
  /* Seriile de FACTURI sunt de Platinum, dar stau pe ecranul de Documente, care
     e de Gold. Un dealer Gold vedea aici rubrici pe care n-avea cum să le
     folosească — o promisiune goală pe propriul ecran de setări.

     Poarta se pune o singură dată, aici sus, şi se foloseşte în amândouă
     locurile unde se desenează cardul (mobil şi desktop). Pusă în componenta
     copil, ar fi însemnat un hook după o ieşire timpurie; pusă de două ori în
     JSX, ar fi driftat la prima schimbare. */
  const { allowed: areFacturi } = useFeatureGate('module.invoices');
  const { data: toateSeriile, isLoading } = useDocumentSeries();
  const updateSeries = useUpdateDocumentSeries();
  const [edits, setEdits] = useState<Record<string, SeriesEdit>>({});

  // Se arată DOAR seriile pe care le citește cineva. Vezi
  // SERII_CARE_CHIAR_NUMEROTEAZA: celelalte cinci rânduri erau căsuțe care se
  // salvau frumos și nu schimbau nimic pe hârtia clientului.
  const series = toateSeriile?.filter((s) =>
    SERII_CARE_CHIAR_NUMEROTEAZA.includes(s.document_type)
  );

  // Initialize edits from data — only on first load, not on background refetch
  useEffect(() => {
    if (series && series.length > 0 && Object.keys(edits).length === 0) {
      const initial: Record<string, SeriesEdit> = {};
      for (const s of series) {
        initial[s.id] = { prefix: s.prefix, next_number: s.next_number };
      }
      setEdits(initial);
    }
  }, [series, edits]);

  const hasChanges = series
    ? series.some((s) => {
        const edit = edits[s.id];
        return edit && (edit.prefix !== s.prefix || edit.next_number !== s.next_number);
      })
    : false;

  const handleChange = (id: string, field: keyof SeriesEdit, value: string | number) => {
    setEdits((prev) => ({
      ...prev,
      [id]: { ...prev[id], [field]: value },
    }));
  };

  const handleSave = () => {
    if (!series) return;
    const updates = series
      .filter((s) => {
        const edit = edits[s.id];
        return edit && (edit.prefix !== s.prefix || edit.next_number !== s.next_number);
      })
      .map((s) => ({
        id: s.id,
        prefix: edits[s.id].prefix,
        next_number: edits[s.id].next_number,
      }));

    if (updates.length === 0) return;
    updateSeries.mutate(updates, {
      onSuccess: () => {
        // Reset edits to match saved data - will be refreshed by query invalidation
        const fresh: Record<string, SeriesEdit> = {};
        for (const s of series) {
          const edit = edits[s.id];
          fresh[s.id] = edit
            ? { prefix: edit.prefix, next_number: edit.next_number }
            : { prefix: s.prefix, next_number: s.next_number };
        }
        setEdits(fresh);
      },
    });
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-6 w-48" />
        </CardHeader>
        <CardContent>
          {/* Un singur rând, cât se și arată după încărcare. Cu cinci, ecranul
              sărea vizibil: cinci dungi gri, apoi un rând. */}
          <div className="flex items-center gap-4">
            <Skeleton className="h-10 w-40" />
            <Skeleton className="h-10 w-24" />
            <Skeleton className="h-10 w-24" />
            <Skeleton className="h-6 w-32" />
          </div>
        </CardContent>
      </Card>
    );
  }

  // Fără serie de stoc nu se ascunde tot ecranul: seria facturilor stă în
  // cardul de dedesubt și trebuie să rămână la vedere, altfel dealerul nu poate
  // emite facturi fiscale.
  if (!series || series.length === 0) {
    return (
      <div className="space-y-5">
        <Card>
          <CardContent className="py-10 text-center">
            <div className="rounded-full bg-muted p-4 mx-auto w-fit">
              <FileText className="h-10 w-10 text-muted-foreground" />
            </div>
            <h3 className="mt-4 text-base font-semibold">
              Numerotarea stocului se creează automat
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Prima mașină adăugată își primește numărul de stoc singură.
            </p>
          </CardContent>
        </Card>
        {areFacturi && <InvoiceSeriesCard />}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Numerotarea mașinilor din stoc
            </h3>
          </div>
          <p className="mb-4 text-sm text-muted-foreground">
            Numerele documentelor se dau automat, câte un prefix pe fiecare tip — contractul cadru
            primește <span className="font-mono">CC</span>, oferta{' '}
            <span className="font-mono">OFR</span>, procesul-verbal{' '}
            <span className="font-mono">PVR</span> — și nu se pot schimba de aici. Seria facturilor
            se declară la ANAF, deci se configurează mai jos.
          </p>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-md border overflow-auto">
            <Table className="table-fixed w-full">
              <colgroup>
                <col style={{ width: '35%' }} />
                <col style={{ width: '20%' }} />
                <col style={{ width: '20%' }} />
                <col style={{ width: '25%' }} />
              </colgroup>
              <TableHeader className="sticky top-0 z-10">
                <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
                  <TableHead className="text-xs uppercase tracking-wider">Tip Document</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Prefix</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">Nr. Următor</TableHead>
                  <TableHead className="text-xs uppercase tracking-wider">
                    <div className="flex items-center gap-1">
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </div>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {series.map((s) => {
                  const edit = edits[s.id] || { prefix: s.prefix, next_number: s.next_number };
                  return (
                    <TableRow key={s.id} className="border-b">
                      <TableCell className="align-middle font-medium">
                        {DOCUMENT_TYPE_LABELS[s.document_type] || s.document_type}
                      </TableCell>
                      <TableCell className="align-middle">
                        <Input
                          value={edit.prefix}
                          onChange={(e) => handleChange(s.id, 'prefix', e.target.value)}
                          className="w-24 h-8 text-sm"
                          maxLength={10}
                        />
                      </TableCell>
                      <TableCell className="align-middle">
                        <Input
                          type="number"
                          value={edit.next_number}
                          onChange={(e) =>
                            handleChange(s.id, 'next_number', parseInt(e.target.value, 10) || 0)
                          }
                          onBlur={() => {
                            const ed = edits[s.id];
                            if (ed && ed.next_number < 1) {
                              handleChange(s.id, 'next_number', 1);
                            }
                          }}
                          className="w-28 h-8 text-sm"
                          min={1}
                        />
                      </TableCell>
                      <TableCell className="align-middle">
                        <Badge variant="outline" className="rounded-md font-mono text-sm">
                          {formatPreview(edit.prefix, edit.next_number, s.padding)}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="grid gap-3 md:hidden">
            {series.map((s) => {
              const edit = edits[s.id] || { prefix: s.prefix, next_number: s.next_number };
              return (
                <div key={s.id} className="rounded-md border p-3">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-sm">
                        {DOCUMENT_TYPE_LABELS[s.document_type] || s.document_type}
                      </span>
                      <Badge variant="outline" className="rounded-md font-mono text-xs">
                        {formatPreview(edit.prefix, edit.next_number, s.padding)}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor={`prefix-${s.id}`} className="text-xs text-muted-foreground">
                          Prefix
                        </label>
                        <Input
                          id={`prefix-${s.id}`}
                          value={edit.prefix}
                          onChange={(e) => handleChange(s.id, 'prefix', e.target.value)}
                          maxLength={10}
                          className="h-8 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor={`next-${s.id}`} className="text-xs text-muted-foreground">
                          Nr. Următor
                        </label>
                        <Input
                          id={`next-${s.id}`}
                          type="number"
                          value={edit.next_number}
                          onChange={(e) =>
                            handleChange(s.id, 'next_number', parseInt(e.target.value, 10) || 0)
                          }
                          onBlur={() => {
                            const ed = edits[s.id];
                            if (ed && ed.next_number < 1) {
                              handleChange(s.id, 'next_number', 1);
                            }
                          }}
                          min={1}
                          className="h-8 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
      {hasChanges && (
        <div className="sticky bottom-0 z-10 flex items-center justify-between rounded-md border bg-card p-3 shadow-sm mt-4">
          <span className="text-sm text-muted-foreground">Ai modificări nesalvate</span>
          <Button size="sm" className="h-8" onClick={handleSave} disabled={updateSeries.isPending}>
            {updateSeries.isPending ? 'Se salvează...' : 'Salvează Modificările'}
          </Button>
        </div>
      )}
      {areFacturi && <InvoiceSeriesCard />}
    </div>
  );
}
