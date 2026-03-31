import { FileText } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import type { Car } from '@/hooks/useCars';
import { safeFormatDate } from '@/lib/utils';
import { DetailRow } from './DetailRow';

function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('ro-RO').format(value);
}

interface CarDocumentsTabProps {
  car: Car;
}

export function CarDocumentsTab({ car }: CarDocumentsTabProps) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* Warranty */}
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
          <FileText className="h-4 w-4 text-primary" />
          Garantie Producator
        </h3>
        <div className="space-y-0">
          {car.warranty_date || car.warranty_km ? (
            <>
              <DetailRow
                label="Expira la"
                value={safeFormatDate(car.warranty_date, 'dd MMM yyyy')}
              />
              <DetailRow
                label="Garantie km"
                value={car.warranty_km ? `${formatNumber(car.warranty_km)} km` : null}
              />
            </>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4">
              Nicio informatie despre garantie.
            </p>
          )}
        </div>
      </div>

      {/* ITP/RCA Documents */}
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
          <FileText className="h-4 w-4 text-primary" />
          Documente ITP / RCA
        </h3>
        <div className="space-y-0">
          <DetailRow
            label="ITP expira"
            value={safeFormatDate(car.itp_expiry_date, 'dd MMM yyyy')}
          />
          <DetailRow label="Nr. Certificat ITP" value={car.itp_certificate_number} />
          <Separator className="my-2" />
          <DetailRow
            label="RCA expira"
            value={safeFormatDate(car.rca_expiry_date, 'dd MMM yyyy')}
          />
          <DetailRow label="Asigurator RCA" value={car.rca_insurer} />
          <DetailRow label="Nr. Polita RCA" value={car.rca_policy_number} />
          {!car.itp_expiry_date &&
            !car.itp_certificate_number &&
            !car.rca_expiry_date &&
            !car.rca_insurer &&
            !car.rca_policy_number && (
              <p className="text-sm text-muted-foreground text-center py-4">
                Nicio informatie ITP/RCA.
              </p>
            )}
        </div>
      </div>
    </div>
  );
}
