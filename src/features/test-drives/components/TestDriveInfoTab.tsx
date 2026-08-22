import { addMinutes, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  ChevronDown,
  ExternalLink,
  HandCoins,
  Info,
  Signature,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FieldGrid } from '@/components/customers/FieldGrid';
import { Button } from '@/components/ui/button';
import type { AcordulProgramarii } from '@/features/test-drives/hooks/useAcordulTestDrive';
import type { TestDriveDetail } from '@/features/test-drives/hooks/useTestDriveById';
import { parseChecklist } from '@/features/test-drives/hooks/useTestDriveExtras';
import { arePretDeVanzare } from '@/lib/cars/pretVanzare';
import { SALE_STATUS_DELIVERED } from '@/lib/sales/saleStatus';
import { cn } from '@/lib/utils';
import { TestDriveChecklistCard } from './TestDriveChecklist';

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

const CHECKLIST_LABELS: Record<string, string> = {
  id_verified: 'Permis conducere',
  agreement_signed: 'Consimțământ GDPR',
  insurance_active: 'Asigurare RCA/CASCO',
};

export interface TestDriveInfoTabProps {
  td: TestDriveDetail;
  linkedSale: { id: string; status: string } | null | undefined;
  /** Acordul VIU al programării, dacă s-a emis unul. Vezi banda de mai jos. */
  acord: AcordulProgramarii | null | undefined;
  isInterestedPending: boolean;
  onMarkInterested: (interested: boolean) => void;
}

export function TestDriveInfoTab({
  td,
  linkedSale,
  acord,
  isInterestedPending,
  onMarkInterested,
}: TestDriveInfoTabProps) {
  const navigate = useNavigate();

  // Per-TD persistent collapse for the details card
  const storageKey = `crm:td_details_expanded:${td.id}`;
  const [expanded, setExpanded] = useState(true);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setExpanded(saved !== null ? saved === 'true' : true);
    } catch {
      setExpanded(true);
    }
  }, [storageKey]);
  const toggleExpanded = () => {
    const next = !expanded;
    setExpanded(next);
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      /* ignore */
    }
  };

  // Derived display values
  const carLabel = td.car ? `${td.car.make} ${td.car.model} (${td.car.year})` : EMPTY;
  const customerName = td.customer
    ? td.customer.customer_type === 'business'
      ? td.customer.company_name || EMPTY
      : `${td.customer.first_name || ''} ${td.customer.last_name || ''}`.trim() || EMPTY
    : EMPTY;
  const agentLabel = td.agent
    ? td.agent.full_name ||
      `${td.agent.first_name || ''} ${td.agent.last_name || ''}`.trim() ||
      EMPTY
    : EMPTY;

  const kmStart = td.test_drive_km_start ?? null;
  const kmEnd = td.test_drive_km_end ?? null;
  const kmDriven = kmStart != null && kmEnd != null && kmEnd >= kmStart ? kmEnd - kmStart : null;
  const kmError = kmStart != null && kmEnd != null && kmEnd < kmStart;

  const endTime =
    td.test_drive_date && td.test_drive_duration
      ? (() => {
          const start = new Date(td.test_drive_date);
          return Number.isNaN(start.getTime())
            ? null
            : format(addMinutes(start, td.test_drive_duration), 'HH:mm');
        })()
      : null;

  const checklist = parseChecklist(td.test_drive_checklist);
  const missingChecks = checklist
    ? Object.entries(CHECKLIST_LABELS).filter(([key]) => !checklist[key as keyof typeof checklist])
    : [];
  const showChecklistWarning =
    missingChecks.length > 0 && td.status !== 'cancelled' && td.status !== 'no_show';

  return (
    <div className="flex flex-col gap-5">
      {/* Sale back-link banner.

          🟥 Aici scria mereu „Acest client a cumpărat această mașină", pe orice
          vânzare. Măsurat pe ecran 17 aug 2026, pe test drive-ul Maria Ionescu —
          BMW 530d: banda verde spunea „a cumpărat", iar în bază vânzarea legată
          era în starea `negociere`. Nimeni nu cumpărase nimic.

          Un agent care citește „a cumpărat" nu mai sună clientul. Deci acum banda
          spune ce e adevărat: cumpărat DOAR când mașina e predată (`livrat`); în
          rest, că există o vânzare în lucru. */}
      {linkedSale && (
        <div className="flex items-center justify-between gap-2 text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 rounded-md px-3 py-1.5 border border-emerald-200 dark:border-emerald-800">
          <span className="flex items-center gap-2">
            <HandCoins className="h-4 w-4 shrink-0" />
            {linkedSale.status === SALE_STATUS_DELIVERED
              ? 'Acest client a cumpărat această mașină'
              : 'Există o vânzare în lucru pentru acest client și această mașină'}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-emerald-100 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 px-2"
            onClick={() => navigate(`/vanzari/${linkedSale.id}`)}
          >
            Vezi vânzarea
            <ExternalLink className="h-3.5 w-3.5 ml-1" />
          </Button>
        </div>
      )}

      {/* Acordul emis pentru plimbarea asta.

          Până pe 22 aug 2026 fişa programării n-avea de unde să ştie dacă
          hârtia s-a făcut: cele două nu erau legate deloc (33 de programări,
          49 de acorduri, ZERO legături). Un agent care nu vedea nimic aici
          tipărea încă unul „ca să fie", iar clientul semna de două ori.

          Banda arată acordul VIU. Dacă vrei altul, ăsta trebuie întâi reziliat
          sau anulat — regula e în bază (`uq_un_acord_viu_pe_test_drive`). */}
      {acord && (
        <div className="flex items-center justify-between gap-2 text-sm text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/30 rounded-md px-3 py-1.5 border border-sky-200 dark:border-sky-800">
          <span className="flex items-center gap-2">
            <Signature className="h-4 w-4 shrink-0" />
            Acord emis: {acord.contract_number}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-sky-700 dark:text-sky-300 hover:text-sky-900 dark:hover:text-sky-100 hover:bg-sky-100 dark:hover:bg-sky-900/40 px-2"
            onClick={() => navigate(`/documente/${acord.id}`)}
          >
            Vezi acordul
            <ExternalLink className="h-3.5 w-3.5 ml-1" />
          </Button>
        </div>
      )}

      {/* Pre-drive checklist warning */}
      {showChecklistWarning && (
        <div className="rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700 px-4 py-3">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
            {missingChecks.length === Object.keys(CHECKLIST_LABELS).length
              ? 'Nicio verificare pre-drive completată'
              : `${missingChecks.length} verificăr${missingChecks.length === 1 ? 'e' : 'i'} incomplet${missingChecks.length === 1 ? 'ă' : 'e'}`}
          </p>
          <ul className="mt-1 space-y-0.5">
            {missingChecks.map(([key, label]) => (
              <li
                key={key}
                className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1.5"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                {label}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
        {/* LEFT: catchall card with FieldGrid sections (INV-31, INV-33) */}
        <div className="flex flex-col gap-5">
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Info className="h-4 w-4 text-primary" />
                Detalii Test Drive
              </h3>
              <button
                type="button"
                onClick={toggleExpanded}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                {expanded ? 'Ascunde Detalii' : 'Arată Detalii'}
                <ChevronDown
                  className={cn(
                    'h-3 w-3 transition-transform duration-200',
                    expanded && 'rotate-180'
                  )}
                />
              </button>
            </div>

            <div
              className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
              style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
            >
              <div className="min-h-0 overflow-hidden">
                <FieldGrid
                  title="Client"
                  bare
                  collapsible
                  defaultExpanded
                  storageKey={`crm:td_section_client:${td.id}`}
                  fields={[
                    {
                      label: 'Nume',
                      value: customerName || null,
                      href: td.customer ? `/clienti/${td.customer.id}` : undefined,
                      hrefTarget: '_blank',
                    },
                    {
                      label: 'Tip',
                      value: td.customer?.customer_type
                        ? td.customer.customer_type === 'business'
                          ? 'Persoană Juridică'
                          : 'Persoană Fizică'
                        : null,
                    },
                    ...(td.customer?.customer_type === 'business'
                      ? [
                          {
                            label: 'CUI',
                            value: td.customer.cui,
                            copyable: true,
                          },
                          {
                            label: 'Reprezentant',
                            value:
                              td.customer.representative_first_name ||
                              td.customer.representative_last_name
                                ? `${td.customer.representative_first_name || ''} ${td.customer.representative_last_name || ''}`.trim()
                                : null,
                          },
                        ]
                      : [
                          {
                            label: 'CNP',
                            value: td.customer?.cnp,
                            copyable: true,
                          },
                        ]),
                    {
                      label: 'Telefon',
                      value: td.customer?.phone,
                      copyable: true,
                      linkType: 'phone',
                    },
                    {
                      label: 'Email',
                      value: td.customer?.email,
                      copyable: true,
                      linkType: 'email',
                    },
                    { label: 'Oraș', value: td.customer?.city },
                    { label: 'Județ', value: td.customer?.county },
                  ]}
                />

                <FieldGrid
                  title="Mașină"
                  bare
                  collapsible
                  defaultExpanded
                  storageKey={`crm:td_section_car:${td.id}`}
                  fields={[
                    {
                      label: 'Mașină',
                      value: carLabel || null,
                      href: td.car ? `/masini/${td.car.id}` : undefined,
                      hrefTarget: '_blank',
                    },
                    { label: 'VIN', value: td.car?.vin, copyable: true },
                    {
                      label: 'Nr. Stoc',
                      value: td.car?.stock_number,
                      copyable: true,
                    },
                    {
                      label: 'Nr. Înmatriculare',
                      value: td.car?.registration_number,
                      copyable: true,
                    },
                    {
                      label: 'Kilometraj',
                      value:
                        td.car?.mileage != null
                          ? `${td.car.mileage.toLocaleString('ro-RO')} km`
                          : null,
                    },
                    {
                      label: 'Preț Listat',
                      value: arePretDeVanzare(td.car?.list_price)
                        ? `${td.car.list_price.toLocaleString('ro-RO')} €`
                        : null,
                    },
                  ]}
                />

                <FieldGrid
                  title="Programare"
                  bare
                  collapsible
                  defaultExpanded
                  storageKey={`crm:td_section_programare:${td.id}`}
                  fields={[
                    {
                      label: 'Data și Ora',
                      value: safeFormat(td.test_drive_date, 'dd MMMM yyyy, HH:mm'),
                    },
                    { label: 'Rută', value: td.test_drive_route },
                    {
                      label: 'Durată',
                      value: td.test_drive_duration
                        ? `${td.test_drive_duration} minute${endTime ? ` (sfârșit ~${endTime})` : ''}`
                        : null,
                    },
                    { label: 'Agent', value: agentLabel },
                    {
                      label: 'KM Start',
                      value: kmStart != null ? kmStart.toLocaleString('ro-RO') : null,
                    },
                    {
                      label: 'KM Final',
                      value: kmEnd != null ? kmEnd.toLocaleString('ro-RO') : null,
                    },
                    ...(kmDriven != null
                      ? [
                          {
                            label: 'Distanță',
                            value: `${kmDriven.toLocaleString('ro-RO')} km`,
                          },
                        ]
                      : []),
                  ]}
                />

                {kmError && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-3 px-3.5">
                    KM final este mai mic decât KM start
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT sidebar (360px, INV-2): aux cards */}
        <div className="flex flex-col gap-5">
          {/* Interested toggle */}
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <ThumbsUp className="h-4 w-4 text-primary" />
                Client interesat?
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant={td.test_drive_interested === true ? 'default' : 'outline'}
                size="sm"
                className="h-8 flex-1"
                disabled={isInterestedPending}
                onClick={() => onMarkInterested(true)}
              >
                <ThumbsUp className="h-3.5 w-3.5 mr-1" /> Da
              </Button>
              <Button
                variant={td.test_drive_interested === false ? 'destructive' : 'outline'}
                size="sm"
                className="h-8 flex-1"
                disabled={isInterestedPending}
                onClick={() => onMarkInterested(false)}
              >
                <ThumbsDown className="h-3.5 w-3.5 mr-1" /> Nu
              </Button>
            </div>
          </div>

          {/* Pre-drive Checklist */}
          <TestDriveChecklistCard testDriveId={td.id} rawChecklist={td.test_drive_checklist} />

          {/* Metadata */}
          <div className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between mb-4 h-8">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <Info className="h-4 w-4 text-primary" />
                Informații
              </h3>
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Creat</span>
                <span>{safeFormat(td.created_at, 'dd.MM.yyyy, HH:mm')}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Actualizat</span>
                <span>{safeFormat(td.updated_at, 'dd.MM.yyyy, HH:mm')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
