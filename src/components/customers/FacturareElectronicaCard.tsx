import { AlertTriangle, CheckCircle2, ReceiptText } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { Customer } from '@/hooks/useCustomers';
import { verificaIdentitateaCumparatorului } from '@/lib/efactura/identitateCumparator';

interface FacturareElectronicaCardProps {
  customer: Customer;
}

/**
 * „Pot factura acest client la ANAF?" — întrebare diferită de cea la care
 * răspunde `ContractReadinessBadge`.
 *
 * Badge-ul de alături verifică dacă se poate genera CONTRACTUL: serie și număr
 * de CI, reprezentant legal, registrul comerțului. Cardul ăsta verifică dacă
 * factura ar trece de ANAF. Cele două se despart în două locuri care contează:
 * pentru persoane juridice badge-ul nu cere deloc adresa, deși ANAF o cere; și
 * nicăieri nu se verifica cifra de control a CUI-ului.
 *
 * Regulile sunt IMPORTATE din `lib/efactura/identitateCumparator`, aceeași
 * funcție pe care o folosește validatorul de factură — nu o copie.
 */
export function FacturareElectronicaCard({ customer }: FacturareElectronicaCardProps) {
  const probleme = verificaIdentitateaCumparatorului({
    customer_type: customer.customer_type,
    cui: customer.cui,
    cnp: customer.cnp,
    street: customer.street,
    city: customer.city,
    county: customer.county,
  });

  return (
    <Card>
      <CardContent className="p-5">
        <div className="mb-4 flex h-8 items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <ReceiptText className="h-4 w-4 text-primary" />
            Facturare electronică
          </h3>
        </div>

        {probleme.length === 0 ? (
          <div className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 p-3 dark:border-green-900 dark:bg-green-950/40">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
            <p className="text-sm text-green-900 dark:text-green-200">
              Datele clientului permit emiterea unei facturi prin e-Factura.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {probleme.map((p) => (
              <div
                key={`${p.field}-${p.regula ?? ''}`}
                className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/40"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="min-w-0">
                  <p className="text-sm text-amber-900 dark:text-amber-200">{p.message}</p>
                  {p.regula && (
                    <p className="mt-0.5 font-mono text-[11px] text-amber-700 dark:text-amber-400">
                      {p.regula}
                    </p>
                  )}
                </div>
              </div>
            ))}
            <p className="pt-1 text-xs text-muted-foreground">
              Factura emisă acum ar fi respinsă de ANAF cu aceste coduri. Completează datele din
              „Editează".
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
