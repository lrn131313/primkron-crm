import { RefreshCw, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  /** Ce anume nu se poate spune — „această mașină", „acest client". */
  despre: string;
  onReincearca: () => void;
}

/**
 * „N-am putut întreba" — scris pe faţă, în locul textului liniştitor.
 *
 * ## Ce se vedea
 *
 * Fişa maşinii Ford Mustang Mach-E, buton „Şterge". Fereastra listează corect
 * patru piedici — o vânzare, un document, o comandă de service, două sarcini —
 * şi butonul roşu e stins. Măsurat în browser pe 22 aug 2026, cu cele două
 * întrebări către bază făcute să pice: lista de piedici DISPARE, lista cu ce
 * se mai şterge DISPARE, iar butonul „Șterge definitiv" se APRINDE.
 *
 * Adică fereastra a trecut, în tăcere, de la „nu poţi şterge asta" la „poţi, şi
 * nu se pierde nimic în plus".
 *
 * ## De ce
 *
 * Toate cele şase ferestre citeau doar `data` şi `isLoading`. Când întrebarea
 * nu se întoarce cu nimic, `data` e gol — iar „gol" era desenat ca „n-am găsit
 * nicio piedică". Absenţa unui răspuns citită ca răspuns negativ.
 *
 * Comparaţie: suni la depozit să întrebi dacă mai e marfă, nu răspunde nimeni,
 * şi scrii în registru „nu mai e marfă". N-ai aflat nimic, dar ai notat ceva.
 *
 * ## De ce contează
 *
 * Ştergerea nu se poate lua înapoi — n-avem coş şi n-avem copii de siguranţă.
 * Singurul lucru mai rău decât să opreşti omul degeaba e să-i spui „nu se
 * pierde nimic" fără să ştii.
 *
 * (Baza tot l-ar opri — cheile străine şi `trg_paznicul_stergerii` sunt acolo.
 * Dar asta apără DATELE, nu omul: el ar apăsa butonul roşu convins că e liber
 * şi ar primi o eroare de bază de date.)
 */
export function IntrebareaFaraRaspuns({ despre, onReincearca }: Props) {
  return (
    <div className="space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-left">
      <p className="flex items-start gap-2 text-sm font-semibold text-foreground">
        <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Nu am putut întreba baza ce ține {despre}.
      </p>
      <p className="text-xs text-muted-foreground">
        Până aflu, nu pot spune nici că se poate șterge, nici ce s-ar pierde. Verifică legătura la
        internet și încearcă din nou.
      </p>
      <Button type="button" variant="outline" size="sm" className="h-7" onClick={onReincearca}>
        <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
        Încearcă din nou
      </Button>
    </div>
  );
}
