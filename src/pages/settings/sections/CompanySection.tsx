import { ExternalLink } from 'lucide-react';
import { BrandingTab } from '@/components/settings/BrandingTab';
import { CompanyInfoTab } from '@/components/settings/CompanyInfoTab';
import { IdentitateFiscalaCard } from '@/components/settings/IdentitateFiscalaCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';

const CompanySection = () => {
  const { role } = useAuth();
  return (
    <div className="space-y-6">
      <CompanyInfoTab />
      <IdentitateFiscalaCard />
      <BrandingTab />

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
    </div>
  );
};

export default CompanySection;
