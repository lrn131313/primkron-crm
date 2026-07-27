import { Truck } from 'lucide-react';
import { EfacturaSettingsTab } from '@/components/settings/EfacturaSettingsTab';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const IntegrationsSection = () => (
  <div className="space-y-8">
    <EfacturaSettingsTab />

    {/* e-Transport. Textul de dinainte spunea „va fi disponibilă în curând",
        deși cardul din fila unei vânzări e funcțional — utilizatorul primea
        două mesaje opuse despre același modul. */}
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Truck className="h-5 w-5" />
          e-Transport ANAF
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Vânzarea internă a unei mașini{' '}
          <span className="font-medium text-foreground">nu se declară</span> în e-Transport:
          autoturismele (cod NC 8703) nu sunt bunuri cu risc fiscal ridicat (OPANAF 802/2022).
        </p>
        <p className="text-sm text-muted-foreground">
          Obligația apare la transportul internațional — de exemplu la aducerea unei mașini din alt
          stat UE, unde ai nevoie de cod UIT înainte de plecarea transportului. Fluxul de achiziție
          intracomunitară nu este încă implementat. Declarația legată de o vânzare se completează
          din fila „e-Transport" a vânzării respective și folosește același cont SPV ca e-Factura.
        </p>
      </CardContent>
    </Card>
  </div>
);

export default IntegrationsSection;
