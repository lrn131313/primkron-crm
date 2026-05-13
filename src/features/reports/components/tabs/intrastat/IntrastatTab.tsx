import {
  Archive,
  Download,
  Euro,
  FileSpreadsheet,
  FileText,
  Globe,
  Info,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/features/reports/components/_shared/EmptyState';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import { useAuth } from '@/hooks/useAuth';
import { useCars } from '@/hooks/useCars';
import { useIntrastatReports } from '@/hooks/useIntrastatReports';
import type { ReportFilters } from '@/hooks/useReportData';
import { exportToCSV } from '@/lib/csvExport';
import { safeFormatDate } from '@/lib/utils';

interface IntrastatTabProps {
  filters: ReportFilters;
  exportSlotRef: HTMLDivElement | null;
}

type FlowType = 'introduceri' | 'expedieri';

interface IntrastatRow {
  transport_date: string;
  vin: string;
  make: string;
  model: string;
  dealer: string;
  nc8_code: string;
  engine_cc: string;
  horsepower: string;
  net_weight_kg: string;
  fuel_type: string;
  country_origin: string;
  country_dispatch: string;
  invoice_value: string;
  transport_mode: string;
  delivery_conditions: string;
  transaction_nature: string;
  seller: string;
}

const FUEL_LABELS: Record<string, string> = {
  gasoline: 'Benzină',
  diesel: 'Diesel',
  electric: 'Electric',
  hybrid: 'Hybrid',
  plugin_hybrid: 'Plugin Hybrid',
  lpg: 'GPL',
  cng: 'GNC',
};

const TRANSPORT_LABELS: Record<string, string> = {
  '1': 'Maritim',
  '2': 'Feroviar',
  '3': 'Rutier',
  '4': 'Aerian',
  '5': 'Poștal',
  '7': 'Instalații fixe',
  '8': 'Naval interior',
  '9': 'Autopropulsie',
};

const NATURE_LABELS: Record<string, string> = {
  '11': 'Vânzare/cumpărare definitivă',
  '12': 'Vânzare/cumpărare directă PF',
  '21': 'Retur de bunuri',
  '22': 'Înlocuire bunuri returnate',
  '31': 'Leasing financiar',
  '91': 'Alte tranzacții',
};

function getMonthOptions(): { value: string; label: string }[] {
  const options: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
    options.push({ value, label: label.charAt(0).toUpperCase() + label.slice(1) });
  }
  return options;
}

function getCSVColumns(flow: FlowType) {
  return [
    { header: 'Dată transport', accessor: (r: IntrastatRow) => r.transport_date },
    { header: 'COD VIN', accessor: (r: IntrastatRow) => r.vin },
    { header: 'Marca', accessor: (r: IntrastatRow) => r.make },
    { header: 'Model', accessor: (r: IntrastatRow) => r.model },
    { header: 'DEALER', accessor: (r: IntrastatRow) => r.dealer },
    { header: 'Cod NC8', accessor: (r: IntrastatRow) => r.nc8_code },
    { header: 'Cilindree/CMC', accessor: (r: IntrastatRow) => r.engine_cc },
    { header: 'Putere/CP', accessor: (r: IntrastatRow) => r.horsepower },
    { header: 'Masa netă KG', accessor: (r: IntrastatRow) => r.net_weight_kg },
    { header: 'Combustibil', accessor: (r: IntrastatRow) => r.fuel_type },
    { header: 'Țara origine', accessor: (r: IntrastatRow) => r.country_origin },
    {
      header: flow === 'introduceri' ? 'Țara expediere' : 'Țara destinație',
      accessor: (r: IntrastatRow) => r.country_dispatch,
    },
    { header: 'Valoare factură (lei)', accessor: (r: IntrastatRow) => r.invoice_value },
    { header: 'Natura tranzacției', accessor: (r: IntrastatRow) => r.transaction_nature },
    { header: 'Mod transport', accessor: (r: IntrastatRow) => r.transport_mode },
    { header: 'Condiții livrare', accessor: (r: IntrastatRow) => r.delivery_conditions },
    { header: 'Vânzător', accessor: (r: IntrastatRow) => r.seller },
  ];
}

export function IntrastatTab({ filters, exportSlotRef }: IntrastatTabProps) {
  const { cars } = useCars({});
  const { profile } = useAuth();
  const dealershipName =
    (profile as unknown as { dealership?: { name?: string } } | null)?.dealership?.name ||
    'Dealership';
  const [flow, setFlow] = useState<FlowType>('introduceri');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');

  const {
    reports,
    isLoading: isLoadingReports,
    saveReport,
    isSaving,
    deleteReport,
  } = useIntrastatReports();

  // Get unique countries from cars
  const availableCountries = useMemo(() => {
    const countries = new Set<string>();
    for (const car of cars) {
      if (car.country_of_origin) countries.add(car.country_of_origin);
    }
    return Array.from(countries).sort();
  }, [cars]);

  const monthOptions = useMemo(() => getMonthOptions(), []);

  const rows = useMemo<IntrastatRow[]>(() => {
    return cars
      .filter((car) => {
        if (!car.country_of_origin) return false;
        if (car.status !== 'sold' && car.status !== 'sold_pending' && !car.invoice_date)
          return false;

        const dateStr = car.invoice_date || car.sold_at;
        if (!dateStr) return false;

        // Month filter (takes priority over date range when set)
        if (selectedMonth !== 'all') {
          const d = new Date(dateStr);
          const carMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          if (carMonth !== selectedMonth) return false;
        } else if (filters.from || filters.to) {
          const d = new Date(dateStr);
          if (filters.from && d < filters.from) return false;
          if (filters.to && d > filters.to) return false;
        }

        // Country filter
        if (selectedCountry !== 'all' && car.country_of_origin !== selectedCountry) return false;

        return true;
      })
      .map((car) => {
        return {
          transport_date: safeFormatDate(car.sold_at || car.invoice_date, 'dd.MM.yyyy'),
          vin: car.vin || '',
          make: car.make || '',
          model: car.model || '',
          dealer: dealershipName,
          nc8_code: car.nc8_code || '',
          engine_cc: car.engine || '',
          horsepower: car.horsepower ? String(car.horsepower) : '',
          net_weight_kg: car.net_weight_kg ? String(car.net_weight_kg) : '',
          fuel_type: FUEL_LABELS[car.fuel_type || ''] || car.fuel_type || '',
          country_origin: car.country_of_origin || '',
          country_dispatch: car.country_of_origin || '',
          invoice_value: car.total_cost ? String(Math.round(car.total_cost)) : '',
          transport_mode: car.transport_mode || '',
          delivery_conditions: car.delivery_conditions || '',
          transaction_nature: car.transaction_nature || '',
          seller: profile?.full_name || '',
        };
      });
  }, [cars, filters, dealershipName, profile?.full_name, selectedMonth, selectedCountry]);

  const missingFields = rows.filter(
    (r) =>
      !r.nc8_code ||
      !r.net_weight_kg ||
      !r.transport_mode ||
      !r.delivery_conditions ||
      !r.transaction_nature
  );

  const handleExport = () => {
    exportToCSV(
      rows,
      getCSVColumns(flow),
      `raport_intrastat_${flow}_${new Date().toISOString().slice(0, 10)}`
    );
  };

  const handleSave = async () => {
    if (rows.length === 0) return;
    const totalValue = rows.reduce((sum, r) => sum + (Number(r.invoice_value) || 0), 0);
    await saveReport({
      flow,
      report_month: selectedMonth !== 'all' ? selectedMonth : null,
      filter_country: selectedCountry !== 'all' ? selectedCountry : null,
      row_count: rows.length,
      total_value: totalValue || null,
      snapshot_data: rows,
    });
  };

  const handleDownloadSnapshot = (report: {
    flow: string;
    snapshot_data: unknown;
    created_at: string;
  }) => {
    const snapshotRows = report.snapshot_data as IntrastatRow[];
    const reportFlow = report.flow as FlowType;
    const dateStr = new Date(report.created_at).toISOString().slice(0, 10);
    exportToCSV(
      snapshotRows,
      getCSVColumns(reportFlow),
      `raport_intrastat_${reportFlow}_${dateStr}`
    );
  };

  // KPI strip derived values
  const totalValue = rows.reduce((sum, r) => sum + (Number(r.invoice_value) || 0), 0);
  const distinctCountries = new Set(rows.map((r) => r.country_origin).filter(Boolean)).size;

  const exportButtons = (
    <div className="flex items-center gap-2">
      <Select value={flow} onValueChange={(v) => setFlow(v as FlowType)}>
        <SelectTrigger className="w-[150px] h-8 text-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="introduceri">Introduceri</SelectItem>
          <SelectItem value="expedieri">Expedieri</SelectItem>
        </SelectContent>
      </Select>
      <Button variant="outline" size="sm" className="rounded-md" onClick={handleExport}>
        <Download className="h-4 w-4 mr-1" /> Export Intrastat
      </Button>
      <Button
        variant="outline"
        size="sm"
        className="rounded-md"
        onClick={handleSave}
        disabled={isSaving || rows.length === 0}
      >
        {isSaving ? (
          <Loader2 className="h-4 w-4 mr-1 animate-spin" />
        ) : (
          <Archive className="h-4 w-4 mr-1" />
        )}
        Salvează Raport
      </Button>
    </div>
  );

  return (
    <div className="space-y-4">
      {exportSlotRef ? (
        createPortal(exportButtons, exportSlotRef)
      ) : (
        <div className="flex justify-end gap-2">{exportButtons}</div>
      )}

      {/* KPI Strip — 3 cards */}
      <KpiStrip
        cards={[
          {
            icon: FileText,
            iconColor: 'text-blue-600',
            iconBg: 'bg-blue-100 dark:bg-blue-950',
            value: rows.length,
            label: 'Total declarații',
          },
          {
            icon: Euro,
            iconColor: 'text-emerald-600',
            iconBg: 'bg-emerald-100 dark:bg-emerald-950',
            value: totalValue > 0 ? totalValue.toLocaleString('ro-RO') : '—',
            label: 'Valoare totală (lei)',
          },
          {
            icon: Globe,
            iconColor: 'text-violet-600',
            iconBg: 'bg-violet-100 dark:bg-violet-950',
            value: distinctCountries,
            label: 'Țări distincte',
          },
        ]}
      />

      {/* Intrastat-specific filters */}
      <div className="flex items-center gap-2 flex-wrap">
        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
          <SelectTrigger className="w-[180px] h-8 text-sm">
            <SelectValue placeholder="Toate lunile" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toate lunile</SelectItem>
            {monthOptions.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={selectedCountry} onValueChange={setSelectedCountry}>
          <SelectTrigger className="w-[180px] h-8 text-sm">
            <SelectValue placeholder="Toate țările" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Toate țările</SelectItem>
            {availableCountries.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(selectedMonth !== 'all' || selectedCountry !== 'all') && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-sm"
            onClick={() => {
              setSelectedMonth('all');
              setSelectedCountry('all');
            }}
          >
            <X className="h-3.5 w-3.5 mr-1" /> Resetează
          </Button>
        )}
      </div>

      {missingFields.length > 0 && (
        <div className="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded-md px-3 py-2 border border-amber-200 dark:border-amber-800">
          <Info className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            {missingFields.length} din {rows.length} mașini au câmpuri Intrastat incomplete (cod
            NC8, masă netă, mod transport, condiții livrare sau natura tranzacției). Completează-le
            din formularul de editare mașină, tab-ul Detalii.
          </span>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">
              Raport Intrastat ({flow === 'introduceri' ? 'Introduceri' : 'Expedieri'}) —{' '}
              {rows.length} înregistrări
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {rows.length > 0 ? (
            <div className="rounded-md border overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px] [&>th]:whitespace-nowrap">
                    <TableHead>Dată</TableHead>
                    <TableHead>VIN</TableHead>
                    <TableHead>Marca</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Cod NC8</TableHead>
                    <TableHead>Masă (kg)</TableHead>
                    <TableHead>Combustibil</TableHead>
                    <TableHead>Țara origine</TableHead>
                    <TableHead>{flow === 'introduceri' ? 'Țara exped.' : 'Țara dest.'}</TableHead>
                    <TableHead>Val. factură</TableHead>
                    <TableHead>Natura tr.</TableHead>
                    <TableHead>Transport</TableHead>
                    <TableHead>Livrare</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, i) => (
                    <TableRow key={row.vin || i}>
                      <TableCell className="whitespace-nowrap">{row.transport_date}</TableCell>
                      <TableCell className="font-mono text-xs">{row.vin}</TableCell>
                      <TableCell>{row.make}</TableCell>
                      <TableCell>{row.model}</TableCell>
                      <TableCell className="font-mono">
                        {row.nc8_code || <span className="text-amber-500">—</span>}
                      </TableCell>
                      <TableCell>
                        {row.net_weight_kg || <span className="text-amber-500">—</span>}
                      </TableCell>
                      <TableCell>{row.fuel_type}</TableCell>
                      <TableCell>{row.country_origin}</TableCell>
                      <TableCell>{row.country_dispatch}</TableCell>
                      <TableCell className="text-right">{row.invoice_value}</TableCell>
                      <TableCell>
                        {NATURE_LABELS[row.transaction_nature] || row.transaction_nature || (
                          <span className="text-amber-500">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {TRANSPORT_LABELS[row.transport_mode] || row.transport_mode || (
                          <span className="text-amber-500">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {row.delivery_conditions || <span className="text-amber-500">—</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <EmptyState
              icon={Globe}
              title="Nu sunt înregistrări Intrastat"
              description="Nu există mașini cu țara de origine completată în perioada selectată."
            />
          )}
        </CardContent>
      </Card>

      {/* Saved reports history */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Archive className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">Rapoarte Salvate</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {isLoadingReports ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : reports.length > 0 ? (
            <div className="rounded-md border overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px] [&>th]:whitespace-nowrap">
                    <TableHead>Data</TableHead>
                    <TableHead>Flux</TableHead>
                    <TableHead>Luna</TableHead>
                    <TableHead>Țara</TableHead>
                    <TableHead className="text-right">Înregistrări</TableHead>
                    <TableHead className="text-right">Valoare totală</TableHead>
                    <TableHead className="text-right">Acțiuni</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reports.map((report) => (
                    <TableRow key={report.id}>
                      <TableCell className="whitespace-nowrap">
                        {safeFormatDate(report.created_at, 'dd.MM.yyyy HH:mm')}
                      </TableCell>
                      <TableCell className="capitalize">{report.flow}</TableCell>
                      <TableCell>{report.report_month || 'Toate'}</TableCell>
                      <TableCell>{report.filter_country || 'Toate'}</TableCell>
                      <TableCell className="text-right">{report.row_count}</TableCell>
                      <TableCell className="text-right">
                        {report.total_value
                          ? Number(report.total_value).toLocaleString('ro-RO')
                          : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0"
                            onClick={() => handleDownloadSnapshot(report)}
                            title="Descarcă CSV"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                            onClick={() => deleteReport(report.id)}
                            title="Șterge raport"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <EmptyState
              icon={Archive}
              title="Nu ai rapoarte salvate"
              description={'Folosește butonul „Salvează Raport” pentru a crea un snapshot.'}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
