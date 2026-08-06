import { ShieldCheck, Truck } from 'lucide-react';
import { EfacturaSettingsTab } from '@/components/settings/EfacturaSettingsTab';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CONEXIUNE_SPV_ACTIVA, ETRANSPORT_ACTIV } from '@/lib/features/launchScope';

const IntegrationsSection = () => (
  <div className="space-y-8">
    {CONEXIUNE_SPV_ACTIVA ? (
      <EfacturaSettingsTab />
    ) : (
      /* Conectarea la SPV e ascunsă până o exersăm contra sistemului real.
         Ce rămâne — XML-ul — chiar merge, deci cardul spune drumul complet,
         nu doar că lipsește ceva. */
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            e-Factura ANAF
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Facturile le faci normal din aplicație. Din fiecare poți descărca fișierul pe care îl
            cere ANAF.
          </p>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">
              Trimiterea direct din aplicație nu e pornită încă.
            </span>{' '}
            Deocamdată urci fișierul pe portalul ANAF și bifezi factura ca trimisă din pagina ei.
            Îți spunem când poți sări peste pasul ăsta.
          </p>
        </CardContent>
      </Card>
    )}

    {/* e-Transport. Textul trebuie să spună aceeași poveste ca restul aplicației:
        cât timp `ETRANSPORT_ACTIV` e stins, fila din vânzare nu există, deci nu
        trimitem utilizatorul acolo. Când se reaprinde, se pune la loc trimiterea
        către filă — dar numai atunci, altfel cardul indică un ecran inexistent. */}
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Truck className="h-5 w-5" />
          e-Transport ANAF
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Când vinzi o mașină în țară,{' '}
          <span className="font-medium text-foreground">nu ai nimic de declarat</span> aici.
        </p>
        <p className="text-sm text-muted-foreground">
          Declarația e obligatorie doar când mașina trece granița — de exemplu când aduci una din
          altă țară din UE. Atunci ai nevoie de un cod de la ANAF înainte să plece transportul.
        </p>
        {ETRANSPORT_ACTIV ? (
          <p className="text-sm text-muted-foreground">
            O completezi din fila „e-Transport" a vânzării. Folosește aceeași legătură cu ANAF ca
            facturile.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Nu se depune încă din aplicație.</span>{' '}
            Deocamdată o faci pe portalul ANAF. Îți spunem când o poți trimite de aici.
          </p>
        )}
      </CardContent>
    </Card>
  </div>
);

export default IntegrationsSection;
