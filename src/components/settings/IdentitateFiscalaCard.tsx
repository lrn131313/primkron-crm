import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useDealershipInfo } from '@/hooks/useDealershipSettings';
import { verificaIdentitateaFurnizorului } from '@/lib/efactura/identitateFurnizor';

/**
 * Ce ar respinge ANAF la datele TALE, arătat unde se și repară.
 *
 * Verificările astea existau deja, dar rulau doar pe factură, la trimitere.
 * Datele vânzătorului nu se schimbă însă de la o factură la alta — sunt adresa
 * și CUI-ul firmei, scrise o dată aici. Un dealer cu CUI-ul greșit vedea eroarea
 * de N ori, la capătul greșit al fluxului, pentru o problemă cu o singură cauză.
 *
 * Regulile sunt IMPORTATE, nu rescrise: `verificaIdentitateaFurnizorului` e
 * aceeași funcție pe care o folosește validatorul de factură.
 */
export function IdentitateFiscalaCard() {
  const { data: dealership, isLoading } = useDealershipInfo();

  if (isLoading || !dealership) return null;

  const probleme = verificaIdentitateaFurnizorului(
    {
      cui: dealership.cui,
      address: dealership.address,
      city: dealership.city,
      county: dealership.county,
    },
    'firma'
  );

  return (
    <Card>
      <CardContent className="p-5">
        <div className="mb-4 flex h-8 items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Conformitate e-Factura
          </h3>
        </div>
        <p className="-mt-2 mb-4 text-sm text-muted-foreground">
          Datele cu care apari ca vânzător pe fiecare factură transmisă la ANAF. Verificate cu
          aceleași reguli pe care le aplică validatorul lor.
        </p>

        {probleme.length === 0 ? (
          <div className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 p-3 dark:border-green-900 dark:bg-green-950/40">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-400" />
            <p className="text-sm text-green-900 dark:text-green-200">
              Datele firmei trec verificările ANAF pentru partea de vânzător.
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
              Până la corectare, facturile emise vor fi respinse de ANAF cu aceste coduri.
              Modificările de date ale firmei se fac prin echipa PrimKron.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
