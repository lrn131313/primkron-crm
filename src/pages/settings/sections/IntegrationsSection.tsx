import { Truck } from 'lucide-react';
import { EfacturaSettingsTab } from '@/components/settings/EfacturaSettingsTab';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const IntegrationsSection = () => (
  <div className="space-y-8">
    <EfacturaSettingsTab />

    {/* e-Transport — stub until ANAF e-Transport API integration ships */}
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Truck className="h-5 w-5" />
          e-Transport ANAF
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          Declararea automată a transporturilor către ANAF e-Transport va fi disponibilă în curând.
          Va folosi același cont SPV configurat la e-Factura.
        </p>
      </CardContent>
    </Card>
  </div>
);

export default IntegrationsSection;
