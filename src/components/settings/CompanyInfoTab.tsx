import { Building2, Landmark, type LucideIcon, Mail, MapPin, Pencil } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useDealershipInfo } from '@/hooks/useDealershipSettings';
import { formatIban, parseBankAccounts } from '@/lib/bankAccounts';

interface FieldDef {
  label: string;
  value: string | null | undefined;
}

interface SectionProps {
  title: string;
  icon: LucideIcon;
  fields: FieldDef[];
}

function Section({ title, icon: Icon, fields }: SectionProps) {
  return (
    <div className="py-5 px-3.5 first:pt-0 last:pb-0 border-b border-border last:border-b-0">
      <div className="flex items-center gap-1.5 py-1">
        <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
        <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
          {title}
        </span>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 mt-1">
        {fields.map((f) => (
          <div
            key={f.label}
            className="flex flex-col gap-0.5 py-2.5 px-2 rounded-md hover:bg-muted/50 transition-colors"
          >
            <span className="text-xs text-muted-foreground uppercase tracking-wide">{f.label}</span>
            {f.value ? (
              <span className="text-sm font-medium truncate" title={f.value}>
                {f.value}
              </span>
            ) : (
              <span className="text-sm font-medium text-muted-foreground/50">—</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CompanyInfoTab() {
  const navigate = useNavigate();
  const { role } = useAuth();
  const { data: dealership, isLoading } = useDealershipInfo();

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <Skeleton className="h-5 w-32" />
        </div>
        <div className="space-y-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <div className="grid grid-cols-2 gap-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!dealership) {
    return (
      <div className="rounded-xl border border-border bg-card p-5 py-16 text-center text-muted-foreground">
        Nu s-au găsit date despre firmă.
      </div>
    );
  }

  // Un rând de câmpuri pentru fiecare cont. Cu un singur cont etichetele rămân
  // exact cele dinainte („IBAN" / „Bancă" / „Sucursală"); al doilea le primește
  // sufixate, ca să fie limpede care e principalul — el e cel de pe facturi.
  // Fără niciun cont, tot trei câmpuri goale, ca înainte.
  const accounts = parseBankAccounts(dealership.bank_accounts);
  const bankFields: FieldDef[] =
    accounts.length === 0
      ? [
          { label: 'IBAN', value: null },
          { label: 'Bancă', value: null },
          { label: 'Sucursală', value: null },
        ]
      : accounts.flatMap((account, index) => {
          const suffix = index === 0 ? '' : ` ${index + 1}`;
          return [
            { label: `IBAN${suffix}`, value: formatIban(account.iban) },
            { label: `Bancă${suffix}`, value: account.bank_name },
            { label: `Sucursală${suffix}`, value: account.bank_branch },
          ];
        });

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Building2 className="h-4 w-4 text-primary" />
          Date Firmă
        </h3>
        {/* 🟥 Datele firmei sunt îngheţate după configurare — apar cuvânt cu
            cuvânt pe fiecare factură şi pe fiecare contract semnat. Butonul
            deschidea un formular în care dealerul nu mai putea schimba nimic.
            Rămâne doar pentru echipa Primkron, care CHIAR poate: e aceeaşi uşă
            de scăpare pe care o are baza (`is_saas_admin` în
            `_antetul_firmei_se_incuie_odata_scris`). */}
        {role === 'saas_admin' && (
          <Button size="xs" onClick={() => navigate('/setari/firma/editeaza')}>
            <Pencil className="h-3.5 w-3.5 mr-1" />
            Editează
          </Button>
        )}
      </div>

      <Section
        title="Date Legale"
        icon={Building2}
        fields={[
          { label: 'Denumire Firmă', value: dealership.company_name },
          { label: 'CUI', value: dealership.cui },
          { label: 'Nr. Reg. Comerț', value: dealership.reg_commerce },
          { label: 'Reprezentant legal', value: dealership.representative_name },
          { label: 'Funcția reprezentantului', value: dealership.representative_title },
        ]}
      />

      <Section
        title="Contact"
        icon={Mail}
        fields={[
          { label: 'Email', value: dealership.email },
          { label: 'Telefon', value: dealership.phone },
          { label: 'Website', value: dealership.website },
        ]}
      />

      <Section
        title="Adresă"
        icon={MapPin}
        fields={[
          { label: 'Stradă, Număr', value: dealership.address },
          { label: 'Oraș', value: dealership.city },
          { label: 'Județ', value: dealership.county },
          { label: 'Țară', value: dealership.country },
        ]}
      />

      <Section
        title="Date Bancare"
        icon={Landmark}
        fields={[{ label: 'Cod Poștal', value: dealership.postal_code }, ...bankFields]}
      />
    </div>
  );
}
