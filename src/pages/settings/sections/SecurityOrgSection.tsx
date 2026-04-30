import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';

const SecurityOrgSection = () => {
  const { role } = useAuth();

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* Politici Securitate */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Politici Securitate</CardTitle>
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

      {/* Jurnal Audit */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Jurnal Audit</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Accesează jurnalul complet de audit din panoul admin.
          </p>
          {role === 'saas_admin' && (
            <Button variant="outline" size="sm" className="h-8 rounded-md gap-1.5" asChild>
              <a href="/administrare/jurnal-audit">
                <ExternalLink className="h-4 w-4" />
                Deschide Jurnal Audit
              </a>
            </Button>
          )}
        </CardContent>
      </Card>

      {/* GDPR & Date */}
      <Card className="rounded-md md:col-span-2">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">GDPR & Date</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="h-8 rounded-md" disabled>
              Exportă Toate Datele
            </Button>
            <Button variant="destructive" size="sm" className="h-8 rounded-md" disabled>
              Șterge Contul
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

export default SecurityOrgSection;
