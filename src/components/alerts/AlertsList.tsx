import { format, isValid, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Car,
  Check,
  CheckCircle2,
  Copy,
  MoreVertical,
  Pencil,
  Receipt,
  Search,
  User,
  X,
} from 'lucide-react';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { AlertaDocument } from '@/hooks/useAlertsPaginated';
import { useInchideriAlerte } from '@/hooks/useInchideriAlerte';
import { cn } from '@/lib/utils';

/**
 * Un rând = o treabă de făcut, nu o mașină.
 *
 * Ca la lista de cumpărături: scrii „pâine" și „lapte" pe două rânduri, nu
 * „Profi" pe un rând și bifezi jumătate din el. O mașină cu ITP-ul expirat ȘI
 * RCA-ul aproape de expirare apare de două ori — sunt două termene diferite,
 * cu două date diferite și două lucruri de spus clientului.
 *
 * 🟥 Nu se socotește nimic aici: `stare` și `zile_ramase` vin gata făcute din
 * vederea `v_alerte_itp_rca`, calculate pe ora României.
 */

const CAR_STATUS_LABELS: Record<string, { label: string; className: string }> = {
  available: {
    label: 'Disponibil',
    className:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  },
  reserved: {
    label: 'Rezervat',
    className:
      'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  },
  /* 🟥 Fără intrarea asta, rezerva de mai jos o arăta „Disponibil", VERDE — o
     mașină cu contract semnat scria pe ecran că e liberă. */
  sold_pending: {
    label: 'Contract semnat',
    className:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  sold: {
    label: 'Vândut',
    className:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  in_transit: {
    label: 'Pe drum',
    className:
      'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  in_compliance: {
    label: 'Conformizare',
    className:
      'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800',
  },
};

/**
 * Ziua de pe ecran e ziua din calendar, nu un moment în timp.
 *
 * `new Date('2026-08-16')` înseamnă miezul nopții la Greenwich; desenat în
 * fusul unui om din Brazilia, ar scrie 15 august. `parseISO` pe o dată fără
 * oră dă miezul nopții LOCAL, deci ziua rămâne aceeași oriunde ar fi omul.
 */
function zi(data: string | null): string {
  if (!data) return '—';
  const parsata = parseISO(data);
  if (!isValid(parsata)) return '—';
  return format(parsata, 'd MMM yyyy', { locale: ro });
}

/** Roșu pentru ce a trecut, galben pentru ce vine. Un singur prag: 30 de zile. */
function textulStarii(alerta: AlertaDocument): { text: string; className: string } {
  if (alerta.stare === 'expirat') {
    return { text: 'Expirat', className: 'text-red-600 dark:text-red-400' };
  }
  if (alerta.zile_ramase === 0) {
    return { text: 'Expiră azi', className: 'text-yellow-600 dark:text-yellow-400' };
  }
  return {
    text: `${alerta.zile_ramase} ${alerta.zile_ramase === 1 ? 'zi' : 'zile'}`,
    className: 'text-yellow-600 dark:text-yellow-400',
  };
}

interface AlertsListProps {
  alerte: AlertaDocument[];
  totalCount: number | null;
  isLoading: boolean;
  hasActiveFilters: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  isFetchingNextPage?: boolean;
}

export const AlertsList = ({
  alerte,
  totalCount,
  isLoading,
  hasActiveFilters,
  hasMore,
  onLoadMore,
  isFetchingNextPage,
}: AlertsListProps) => {
  const navigate = useNavigate();
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [copiedVinId, setCopiedVinId] = useState<string | null>(null);
  const copyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { inchide, seScrie } = useInchideriAlerte();

  useEffect(
    () => () => {
      if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    },
    []
  );

  const handleCopyVIN = (alerta: AlertaDocument, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!alerta.vin) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(alerta.vin)
        .then(() => {
          toast.success(`VIN copiat: ${alerta.vin}`);
          setCopiedVinId(alerta.id);
          if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
          copyTimeoutRef.current = setTimeout(() => {
            setCopiedVinId((current) => (current === alerta.id ? null : current));
            copyTimeoutRef.current = null;
          }, 2000);
        })
        .catch(() => toast.error('Eroare: Nu am putut copia VIN-ul'));
    } else {
      toast.error('Clipboard indisponibil (necesită HTTPS)');
    }
  };

  // INV-pagination: IntersectionObserver on sentinel — auto-loads next server
  // page when user scrolls near the bottom of the loaded list. Without this the
  // list is capped at the first 25 rows from useServerPaginatedQuery.
  useEffect(() => {
    if (!onLoadMore || !hasMore || isFetchingNextPage) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onLoadMore();
      },
      { rootMargin: '300px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [onLoadMore, hasMore, isFetchingNextPage]);

  /**
   * ⚠️ `alerta.car_id`, NU `alerta.id`. `id` e sintetic (`car_id:tip`) — dacă
   * l-ai pune în adresă, ai cere fișa unei mașini care nu există.
   */
  const undeDuce = (alerta: AlertaDocument) =>
    alerta.vanzare_id ? `/vanzari/${alerta.vanzare_id}` : `/masini/${alerta.car_id}`;

  if (!isLoading && alerte.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        {hasActiveFilters ? (
          <>
            <div className="rounded-full bg-muted p-4">
              <Search className="h-12 w-12 text-muted-foreground" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">
              Nu există rezultate pentru filtrele curente.
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Încearcă să modifici sau să resetezi filtrele.
            </p>
          </>
        ) : (
          <>
            <div className="rounded-full bg-muted p-4">
              <CheckCircle2 className="h-12 w-12 text-green-500" />
            </div>
            <h3 className="mt-4 text-lg font-semibold">Toate documentele sunt în regulă</h3>
            <p className="mt-1 text-sm text-muted-foreground">Nu există alerte ITP/RCA active.</p>
          </>
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-[52px] w-full rounded-md" />
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" ref={listRef}>
      {/* Mobile: Card view */}
      <div className="grid gap-3 lg:hidden">
        {alerte.map((alerta) => {
          const statusInfo = CAR_STATUS_LABELS[alerta.status] ?? CAR_STATUS_LABELS.available;
          const stare = textulStarii(alerta);

          return (
            <Card
              key={alerta.id}
              className="p-4 cursor-pointer"
              onClick={() => navigate(undeDuce(alerta))}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="font-medium truncate">
                    {alerta.make} {alerta.model} {alerta.year ?? ''}
                  </div>
                  {alerta.vin && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground truncate">
                      <span className="inline-flex items-center gap-0.5 font-mono">
                        <span className="truncate max-w-[160px]">{alerta.vin}</span>
                        <button
                          type="button"
                          onClick={(e) => handleCopyVIN(alerta, e)}
                          className="inline-flex items-center justify-center h-5 w-5 rounded hover:bg-primary/15 hover:text-primary transition-colors shrink-0"
                          title="Copiază VIN"
                          aria-label="Copiază VIN"
                        >
                          {copiedVinId === alerta.id ? (
                            <Check className="h-3 w-3 text-green-600 dark:text-green-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold uppercase">{alerta.tip}</span>
                    <span className="text-muted-foreground">·</span>
                    <span className="text-muted-foreground">{zi(alerta.data_expirare)}</span>
                    <span className="text-muted-foreground">·</span>
                    <span className={cn('font-medium', stare.className)}>{stare.text}</span>
                  </div>
                  {alerta.la_client && (
                    <div className="text-xs">
                      {alerta.client_nume ? (
                        <span>
                          Vândută lui{' '}
                          <button
                            type="button"
                            className="text-primary hover:underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/clienti/${alerta.destinatar_id}`);
                            }}
                          >
                            {alerta.client_nume}
                          </button>
                          {alerta.data_vanzare ? ` pe ${zi(alerta.data_vanzare)}` : ''}
                        </span>
                      ) : (
                        <span className="text-muted-foreground italic">
                          Vândută · client necunoscut
                        </span>
                      )}
                    </div>
                  )}
                  <div
                    className={cn(
                      'inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-medium',
                      statusInfo.className
                    )}
                  >
                    {statusInfo.label}
                  </div>
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    disabled={seScrie}
                    aria-label="Închide alerta"
                    title="Am văzut — închide alerta"
                    onClick={(e) => {
                      e.stopPropagation();
                      inchide(alerta);
                    }}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/masini/${alerta.car_id}/editare?tab=detalii`);
                    }}
                    title="Editează ITP/RCA"
                    aria-label="Editează ITP/RCA"
                  >
                    <Pencil className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Desktop: Table view — matches CustomersList structure */}
      <div className="hidden lg:block rounded-md border overflow-auto bg-white dark:bg-background">
        <Table className="table-fixed w-full">
          <colgroup>
            <col style={{ width: '26%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '10%' }} />
            {/* 10%, nu 8%: al treilea buton nu încăpea la 1366px. */}
            <col style={{ width: '10%' }} />
          </colgroup>
          <TableHeader className="sticky top-0 z-10">
            <TableRow className="bg-muted/40 dark:bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead className="text-xs uppercase tracking-wider">Mașină</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Document</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Expiră</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Stare</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Client</TableHead>
              <TableHead className="text-xs uppercase tracking-wider">Status</TableHead>
              <TableHead className="text-xs uppercase tracking-wider whitespace-nowrap">
                Acțiuni
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {alerte.map((alerta) => {
              const statusInfo = CAR_STATUS_LABELS[alerta.status] ?? CAR_STATUS_LABELS.available;
              const stare = textulStarii(alerta);

              return (
                <TableRow
                  key={alerta.id}
                  onClick={() => navigate(undeDuce(alerta))}
                  className="h-[57px] cursor-pointer bg-white dark:bg-background hover:bg-muted/50 [&>td]:py-2 even:bg-muted/30"
                >
                  <TableCell>
                    <div className="text-xs font-medium truncate">
                      {alerta.make} {alerta.model} {alerta.year ?? ''}
                    </div>
                    {alerta.vin && (
                      <div className="flex items-center gap-0.5 text-xs text-muted-foreground font-mono">
                        <span className="truncate max-w-[140px]">{alerta.vin}</span>
                        <button
                          type="button"
                          onClick={(e) => handleCopyVIN(alerta, e)}
                          className="inline-flex items-center justify-center h-5 w-5 rounded hover:bg-primary/15 hover:text-primary transition-colors shrink-0"
                          title="Copiază VIN"
                          aria-label="Copiază VIN"
                        >
                          {copiedVinId === alerta.id ? (
                            <Check className="h-3 w-3 text-green-600 dark:text-green-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="text-xs font-semibold uppercase">{alerta.tip}</span>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs truncate">
                    {zi(alerta.data_expirare)}
                  </TableCell>
                  <TableCell>
                    <span className={cn('text-xs font-medium', stare.className)}>{stare.text}</span>
                  </TableCell>
                  <TableCell>
                    {alerta.la_client ? (
                      alerta.client_nume ? (
                        <>
                          <button
                            type="button"
                            className="text-xs text-primary hover:underline truncate block max-w-full text-left"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/clienti/${alerta.destinatar_id}`);
                            }}
                          >
                            {alerta.client_nume}
                          </button>
                          {alerta.data_vanzare && (
                            <div className="text-[11px] text-muted-foreground truncate">
                              vândută pe {zi(alerta.data_vanzare)}
                            </div>
                          )}
                        </>
                      ) : (
                        /* Regulă de proiect: rândurile vechi se arată INCOMPLETE, nu
                           goale. Măsurat: din 29 de mașini vândute, 22 n-au client ȘI
                           n-au nicio vânzare — au intrat prin import, pe lângă flux.
                           Alerta rămâne pe listă: poate omul știe cine e. */
                        <span className="text-xs text-muted-foreground italic">
                          client necunoscut
                        </span>
                      )
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div
                      className={cn(
                        'h-7 text-xs font-medium px-2.5 py-1 rounded-md border inline-flex items-center whitespace-nowrap',
                        statusInfo.className
                      )}
                    >
                      {statusInfo.label}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        disabled={seScrie}
                        title="Am văzut — închide alerta"
                        aria-label="Închide alerta"
                        onClick={(e) => {
                          e.stopPropagation();
                          inchide(alerta);
                        }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/masini/${alerta.car_id}/editare?tab=detalii`);
                        }}
                        title="Editează ITP/RCA"
                        aria-label="Editează ITP/RCA"
                      >
                        <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            aria-label="Mai multe acțiuni"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {alerta.vanzare_id && (
                            <DropdownMenuItem
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/vanzari/${alerta.vanzare_id}`);
                              }}
                            >
                              <Receipt className="h-4 w-4 mr-2" />
                              Vezi vânzarea
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/masini/${alerta.car_id}`);
                            }}
                          >
                            <Car className="h-4 w-4 mr-2" />
                            Vezi mașina
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/masini/${alerta.car_id}/editare?tab=detalii`);
                            }}
                          >
                            <Pencil className="h-4 w-4 mr-2" />
                            Editează ITP/RCA
                          </DropdownMenuItem>
                          {alerta.destinatar_id && (
                            <DropdownMenuItem
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/clienti/${alerta.destinatar_id}`);
                              }}
                            >
                              <User className="h-4 w-4 mr-2" />
                              Vezi client
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Infinite-scroll sentinel + loading indicator */}
      {hasMore && <div ref={sentinelRef} aria-hidden="true" className="h-px" />}
      {isFetchingNextPage && (
        <p className="text-center text-sm text-muted-foreground py-2">Se încarcă…</p>
      )}

      {/* Numărătoarea spune totalul REAL, nu câte rânduri s-au încărcat. */}
      {alerte.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-2">
          <p className="text-sm text-muted-foreground">
            {`Se afișează ${alerte.length} din ${totalCount ?? alerte.length} alerte`}
          </p>
        </div>
      )}
    </div>
  );
};
