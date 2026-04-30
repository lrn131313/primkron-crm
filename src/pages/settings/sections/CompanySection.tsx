import { ExternalLink, ShieldCheck } from 'lucide-react';
import { BrandingTab } from '@/components/settings/BrandingTab';
import { CompanyInfoTab } from '@/components/settings/CompanyInfoTab';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';

const CompanySection = () => {
  const { role } = useAuth();
  return (
    <div className="space-y-6">
      <CompanyInfoTab />
      <BrandingTab />

      {/* Politici Securitate + GDPR (merged from SecurityOrg tab) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            Politici securitate
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <Label htmlFor="enforce-2fa" className="text-sm">
              Obligă 2FA pentru toți utilizatorii
            </Label>
            <Switch id="enforce-2fa" disabled />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="min-password" className="text-sm">
              Parolă minimă 12 caractere
            </Label>
            <Switch id="min-password" disabled />
          </div>
          <p className="text-xs text-muted-foreground">
            Politicile de securitate vor fi disponibile în curând.
          </p>
        </CardContent>
      </Card>

      {role === 'saas_admin' && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Jurnal audit</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Accesează jurnalul complet de audit din panoul admin.
            </p>
            <Button variant="outline" size="sm" className="h-8 rounded-md gap-1.5" asChild>
              <a href="/administrare/jurnal-audit">
                <ExternalLink className="h-4 w-4" />
                Deschide Jurnal Audit
              </a>
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">GDPR & date</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-8 rounded-md" disabled>
              Exportă toate datele
            </Button>
            <Button variant="destructive" size="sm" className="h-8 rounded-md" disabled>
              Șterge contul
            </Button>
          </div>
          <p className="text-sm text-destructive/80">
            Ștergerea contului este ireversibilă și va elimina toate datele asociate
            dealership-ului.
          </p>
          <p className="text-xs text-muted-foreground">
            Contactează suportul pentru solicitări GDPR: support@primkron.ro
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

export default CompanySection;
