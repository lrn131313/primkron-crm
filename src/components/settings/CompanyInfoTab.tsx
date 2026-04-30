import {
  Building2,
  ChevronDown,
  Landmark,
  type LucideIcon,
  Mail,
  MapPin,
  Pencil,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDealershipInfo } from '@/hooks/useDealershipSettings';
import { cn } from '@/lib/utils';
import { CompanyInfoEditDialog, type EditSection } from './CompanyInfoEditDialog';

interface FieldDef {
  label: string;
  value: string | null | undefined;
}

interface SectionProps {
  title: string;
  icon: LucideIcon;
  fields: FieldDef[];
  storageKey: string;
  onEdit: () => void;
  defaultExpanded?: boolean;
}

function Section({
  title,
  icon: Icon,
  fields,
  storageKey,
  onEdit,
  defaultExpanded = true,
}: SectionProps) {
  const [expanded, setExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved !== null ? saved === 'true' : defaultExpanded;
    } catch {
      return defaultExpanded;
    }
  });

  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="py-5 px-3.5 first:pt-0 last:pb-0 border-b border-border last:border-b-0">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={expanded}
          className="flex items-center gap-1.5 py-1 cursor-pointer"
        >
          <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
            {title}
          </span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 text-muted-foreground transition-transform duration-200',
              expanded && 'rotate-180'
            )}
          />
        </button>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 p-0"
          onClick={onEdit}
          aria-label={`Editează ${title}`}
        >
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div
        className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
        style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
      >
        <div className="grid grid-cols-1 xl:grid-cols-2 min-h-0 mt-1">
          {fields.map((f) => (
            <div
              key={f.label}
              className="flex flex-col gap-0.5 py-2.5 px-2 rounded-md hover:bg-muted/50 transition-colors"
            >
              <span className="text-xs text-muted-foreground uppercase tracking-wide">
                {f.label}
              </span>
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
    </div>
  );
}

export function CompanyInfoTab() {
  const { data: dealership, isLoading } = useDealershipInfo();
  const [editSection, setEditSection] = useState<EditSection | null>(null);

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

  return (
    <>
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" />
            Date Firmă
          </h3>
        </div>

        <Section
          title="Date Legale"
          icon={Building2}
          storageKey={`crm:setari_firma_legal:${dealership.id}`}
          onEdit={() => setEditSection('legal')}
          fields={[
            { label: 'Denumire Firmă', value: dealership.company_name },
            { label: 'CUI', value: dealership.cui },
            { label: 'Nr. Reg. Comerț', value: dealership.reg_commerce },
          ]}
        />

        <Section
          title="Contact"
          icon={Mail}
          storageKey={`crm:setari_firma_contact:${dealership.id}`}
          onEdit={() => setEditSection('contact')}
          fields={[
            { label: 'Email', value: dealership.email },
            { label: 'Telefon', value: dealership.phone },
          ]}
        />

        <Section
          title="Adresă"
          icon={MapPin}
          storageKey={`crm:setari_firma_adresa:${dealership.id}`}
          onEdit={() => setEditSection('address')}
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
          storageKey={`crm:setari_firma_bancare:${dealership.id}`}
          onEdit={() => setEditSection('banking')}
          fields={[
            { label: 'Cod Poștal', value: dealership.postal_code },
            { label: 'IBAN', value: dealership.iban },
            { label: 'Bancă', value: dealership.bank_name },
            { label: 'Sucursală', value: dealership.bank_branch },
          ]}
        />
      </div>

      {editSection && (
        <CompanyInfoEditDialog
          section={editSection}
          dealership={dealership}
          open={!!editSection}
          onOpenChange={(open) => {
            if (!open) setEditSection(null);
          }}
        />
      )}
    </>
  );
}
