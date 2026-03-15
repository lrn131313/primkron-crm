import { Building2, Landmark, Mail, MapPin, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useDealershipInfo } from '@/hooks/useDealershipSettings';
import { CompanyInfoEditDialog, type EditSection } from './CompanyInfoEditDialog';

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right max-w-[60%]">{value}</span>
    </div>
  );
}

export function CompanyInfoTab() {
  const { data: dealership, isLoading } = useDealershipInfo();
  const [editSection, setEditSection] = useState<EditSection | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-6">
        {[...Array(3)].map((_, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div className="space-y-2">
                <Skeleton className="h-6 w-32" />
              </div>
              <Skeleton className="h-8 w-24" />
            </CardHeader>
            <CardContent>
              <div className="space-y-0">
                {[...Array(3)].map((_, j) => (
                  <div key={j} className="flex items-center justify-between py-1.5">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-4 w-48" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!dealership) {
    return (
      <Card>
        <CardContent className="py-16 text-center text-muted-foreground">
          Nu s-au găsit date despre firmă.
        </CardContent>
      </Card>
    );
  }

  const dv = (value: string | null | undefined) => value || '—';

  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        {/* Date Legale */}
        <Card>
          <CardHeader className="shrink-0 flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              Date Legale
            </CardTitle>
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setEditSection('legal')}
            >
              <Pencil className="h-3.5 w-3.5 mr-1.5" />
              Editează
            </Button>
          </CardHeader>
          <CardContent className="space-y-0">
            <InfoRow label="Denumire Firmă" value={dv(dealership.company_name)} />
            <InfoRow label="CUI" value={dv(dealership.cui)} />
            <InfoRow label="Nr. Registrul Comerțului" value={dv(dealership.reg_commerce)} />
          </CardContent>
        </Card>

        {/* Contact */}
        <Card>
          <CardHeader className="shrink-0 flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Contact
            </CardTitle>
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setEditSection('contact')}
            >
              <Pencil className="h-3.5 w-3.5 mr-1.5" />
              Editează
            </Button>
          </CardHeader>
          <CardContent className="space-y-0">
            <InfoRow label="Email" value={dv(dealership.email)} />
            <InfoRow label="Telefon" value={dv(dealership.phone)} />
          </CardContent>
        </Card>

        {/* Adresă */}
        <Card>
          <CardHeader className="shrink-0 flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Adresă
            </CardTitle>
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setEditSection('address')}
            >
              <Pencil className="h-3.5 w-3.5 mr-1.5" />
              Editează
            </Button>
          </CardHeader>
          <CardContent className="space-y-0">
            <InfoRow label="Stradă, Număr" value={dv(dealership.address)} />
            <InfoRow label="Oraș" value={dv(dealership.city)} />
            <InfoRow label="Județ" value={dv(dealership.county)} />
            <InfoRow label="Țară" value={dv(dealership.country)} />
          </CardContent>
        </Card>

        {/* Date Bancare */}
        <Card>
          <CardHeader className="shrink-0 flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Landmark className="h-5 w-5" />
              Date Bancare
            </CardTitle>
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setEditSection('banking')}
            >
              <Pencil className="h-3.5 w-3.5 mr-1.5" />
              Editează
            </Button>
          </CardHeader>
          <CardContent className="space-y-0">
            <InfoRow label="Cod Poștal" value={dv(dealership.postal_code)} />
            <InfoRow label="IBAN" value={dv(dealership.iban)} />
            <InfoRow label="Bancă" value={dv(dealership.bank_name)} />
            <InfoRow label="Sucursală" value={dv(dealership.bank_branch)} />
          </CardContent>
        </Card>
      </div>

      {/* Edit Dialog */}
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
