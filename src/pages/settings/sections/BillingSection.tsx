import { Building2, CreditCard, FileText, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const BillingSection = () => {
  return (
    <div className="space-y-6">
      {/* Info banner */}
      <div className="flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-4 py-3 dark:border-blue-800 dark:bg-blue-950/30">
        <Info className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
        <p className="text-sm text-blue-700 dark:text-blue-300">
          Integrarea cu plăți va fi disponibilă în curând.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Metodă de plată */}
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Metodă de plată</CardTitle>
            </div>
            <CardDescription>Gestionează metoda de plată pentru abonament.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">Nicio metodă de plată adăugată.</p>
            <Button variant="outline" className="rounded-md" disabled>
              Adaugă card
            </Button>
          </CardContent>
        </Card>

        {/* Date facturare */}
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Date facturare</CardTitle>
            </div>
            <CardDescription>Datele folosite pe facturile emise de Primkron.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Datele de facturare vor fi preluate din{' '}
              <Link to="/settings/firma" className="text-primary underline underline-offset-4">
                setările companiei
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Istoric facturi */}
      <Card className="rounded-md">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base">Istoric facturi</CardTitle>
          </div>
          <CardDescription>Facturile emise pentru abonamentul tău.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <FileText className="h-10 w-10 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Nu există facturi încă.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default BillingSection;
