import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { TemplateDrift } from '@/lib/documents/templateDrift';

/**
 * Semnalează că documentul tipăreşte alt text decât şablonul standard de azi, şi
 * oferă înlocuirea.
 *
 * De ce banner şi nu doar un buton: butonul singur n-ar repara nimic, fiindcă
 * nimeni nu-l caută. Cele 51 de contracte cadru care încă tipăresc „TVA inclus
 * deductibil" nu se îndreaptă dacă agentul n-are de unde şti că sunt greşite.
 * Semnalul trebuie să vină la deschiderea documentului.
 *
 * Ce NU face: nu scrie în bază. Butonul pune textul nou în EDITOR; documentul
 * rămâne pe ce era până la „Salvează ciornă". Aşa agentul poate CITI ce s-a
 * schimbat înainte să se angajeze, iar Ctrl+Z îl duce înapoi — o operaţie
 * altfel distructivă devine reversibilă. Ăsta e şi motivul pentru care butonul
 * se oferă şi când nu putem dovedi că textul n-a fost atins de mână.
 */

interface TemplateDriftBannerProps {
  drift: TemplateDrift;
  /** Semnături de dealer plasate în corp — se pierd la înlocuire. */
  placedSignatureCount: number;
  onRefresh: () => void;
}

export function TemplateDriftBanner({
  drift,
  placedSignatureCount,
  onRefresh,
}: TemplateDriftBannerProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  // „unknown" (şablonul încă se încarcă) şi „up-to-date" n-au ce spune. Tăcerea
  // e corectă: un banner care apare şi dispare la fiecare încărcare ar fi zgomot.
  if (drift.kind !== 'stale') return null;

  const dovedit = drift.untouchedSinceCreation;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
        <span className="flex-1 min-w-[16rem]">
          <span className="font-medium">
            Șablonul standard s-a schimbat de la crearea acestui document.
          </span>{' '}
          {dovedit
            ? 'Documentul nu a fost modificat de la creare, deci nu pierzi nimic.'
            : 'Documentul a fost salvat cel puțin o dată de la creare — dacă ai schimbat textul de mână, se pierde.'}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 shrink-0"
          onClick={() => setConfirmOpen(true)}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reîmprospătează din șablon
        </Button>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Înlocuiești textul cu șablonul standard?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  Tot corpul documentului se înlocuiește cu varianta standard de azi. Datele
                  documentului (client, mașină, prețuri) nu se ating — se recitesc în câmpurile
                  noului text.
                </p>
                {!dovedit && (
                  <p>
                    Documentul a fost salvat de la creare. Dacă ai rescris ceva de mână, acel text
                    se pierde.
                  </p>
                )}
                {placedSignatureCount > 0 && (
                  <p>
                    Documentul are{' '}
                    {placedSignatureCount === 1
                      ? 'o semnătură de dealer plasată'
                      : `${placedSignatureCount} semnături de dealer plasate`}
                    . Se șterg — le pui la loc după.
                  </p>
                )}
                <p>
                  Nimic nu se scrie acum: textul nou apare în editor și îl poți citi. Documentul se
                  schimbă abia la „Salvează ciornă", iar Ctrl+Z îl aduce înapoi.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Renunță</AlertDialogCancel>
            <AlertDialogAction onClick={onRefresh}>Reîmprospătează</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
