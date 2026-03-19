import { Download, FileSpreadsheet } from 'lucide-react';
import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCars } from '@/hooks/useCars';
import { useAuth } from '@/hooks/useAuth';
import { type ReportFilters } from '@/hooks/useReportData';
import { exportToCSV } from '@/lib/reportExport';
import { safeFormatDate } from '@/lib/utils';

interface IntrastatReportProps {
  filters: ReportFilters;
  exportSlotRef: HTMLDivElement | null;
}

interface IntrastatRow {
  transport_date: string;
  vin: string;
  make: string;
  model: string;
  dealer: string;
  engine_cc: string;
  horsepower: string;
  weight_kg: string;
  fuel_type: string;
  country_origin: string;
  country_dispatch: string;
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

export function IntrastatReport({ filters, exportSlotRef }: IntrastatReportProps) {
  const { cars } = useCars({});
  const { profile } = useAuth();
  const dealershipName = profile?.dealership?.name || 'Dealership';

  // Filter sold cars within date range
  const rows = useMemo<IntrastatRow[]>(() => {
    return cars
      .filter((car) => {
        // Only sold cars with country_of_origin (international transactions)
        if (!car.country_of_origin) return false;
        if (car.status !== 'sold' && car.status !== 'sold_pending') return false;

        // Date filter based on sold_at or invoice_date
        const dateStr = car.sold_at || car.invoice_date;
        if (!dateStr) return false;

        if (filters.from || filters.to) {
          const d = new Date(dateStr);
          if (filters.from && d < filters.from) return false;
          if (filters.to && d > filters.to) return false;
        }

        return true;
      })
      .map((car) => ({
        transport_date: safeFormatDate(car.sold_at || car.invoice_date, 'dd.MM.yyyy'),
        vin: car.vin || '',
        make: car.make || '',
        model: car.model || '',
        dealer: dealershipName,
        engine_cc: car.engine || '',
        horsepower: car.horsepower ? String(car.horsepower) : '',
        weight_kg: '',
        fuel_type: FUEL_LABELS[car.fuel_type || ''] || car.fuel_type || '',
        country_origin: car.country_of_origin || '',
        country_dispatch: car.country_of_origin || '',
        seller: profile?.full_name || '',
      }));
  }, [cars, filters, dealershipName, profile?.full_name]);

  const handleExport = () => {
    exportToCSV(
      rows,
      [
        { header: 'Dată transport', accessor: (r) => r.transport_date },
        { header: 'COD VIN', accessor: (r) => r.vin },
        { header: 'Marca', accessor: (r) => r.make },
        { header: 'Model', accessor: (r) => r.model },
        { header: 'DEALER', accessor: (r) => r.dealer },
        { header: 'Cilindree/CMC', accessor: (r) => r.engine_cc },
        { header: 'Putere/CP', accessor: (r) => r.horsepower },
        { header: 'Masa proprie KG', accessor: (r) => r.weight_kg },
        { header: 'Combustibil', accessor: (r) => r.fuel_type },
        { header: 'Tara origine auto', accessor: (r) => r.country_origin },
        { header: 'Tara expediere auto', accessor: (r) => r.country_dispatch },
        { header: 'Vânzător', accessor: (r) => r.seller },
      ],
      `raport_intrastat_${new Date().toISOString().slice(0, 10)}`
    );
  };

  const exportButtons = (
    <Button variant="outline" size="sm" className="rounded-md" onClick={handleExport}>
      <Download className="h-4 w-4 mr-1" /> Export Intrastat
    </Button>
  );

  return (
    <div className="space-y-6">
      {exportSlotRef ? (
        createPortal(exportButtons, exportSlotRef)
      ) : (
        <div className="flex justify-end gap-2">{exportButtons}</div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-base">
              Raport Intrastat — {rows.length} înregistrări
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {rows.length > 0 ? (
            <div className="rounded-md border overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px] [&>th]:whitespace-nowrap">
                    <TableHead>Dată transport</TableHead>
                    <TableHead>COD VIN</TableHead>
                    <TableHead>Marca</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>Dealer</TableHead>
                    <TableHead>Cilindree</TableHead>
                    <TableHead>Putere/CP</TableHead>
                    <TableHead>Masa KG</TableHead>
                    <TableHead>Combustibil</TableHead>
                    <TableHead>Țara origine</TableHead>
                    <TableHead>Țara expediere</TableHead>
                    <TableHead>Vânzător</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, i) => (
                    <TableRow key={row.vin || i}>
                      <TableCell className="whitespace-nowrap">{row.transport_date}</TableCell>
                      <TableCell className="font-mono text-xs">{row.vin}</TableCell>
                      <TableCell>{row.make}</TableCell>
                      <TableCell>{row.model}</TableCell>
                      <TableCell>{row.dealer}</TableCell>
                      <TableCell>{row.engine_cc}</TableCell>
                      <TableCell>{row.horsepower}</TableCell>
                      <TableCell>{row.weight_kg || '—'}</TableCell>
                      <TableCell>{row.fuel_type}</TableCell>
                      <TableCell>{row.country_origin}</TableCell>
                      <TableCell>{row.country_dispatch}</TableCell>
                      <TableCell>{row.seller}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-10">
              Nu sunt mașini vândute cu țara de origine completată în perioada selectată.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
