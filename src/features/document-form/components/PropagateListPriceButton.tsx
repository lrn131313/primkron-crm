import { useState } from 'react';
import { toast } from 'sonner';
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
import { useCarMutations } from '@/hooks/useCarMutations';
import { formatContractPriceEUR } from '@/lib/contractFieldFormat';

interface PropagateListPriceButtonProps {
  carId: string;
  /** Prețul din formular — cel corectat pe document. */
  documentPrice: number;
  /** Prețul curent al mașinii. */
  carPrice: number;
  /** `updated_at` al mașinii, pentru lock optimist (vezi CARS-M4). */
  carUpdatedAt?: string | null;
}

/**
 * „Actualizează și prețul mașinii" — propagare EXPLICITĂ, niciodată tăcută.
 *
 * Userul a cerut inițial ca prețul corectat pe document să se scrie automat
 * înapoi pe mașină, „ca rapoartele să iasă corect". Scrierea automată ar fi fost
 * greșită: o mașină are documente pentru clienți diferiți (măsurat: 8 mașini,
 * până la 4 clienți), iar prețul de listă al mașinii alimentează rapoartele de
 * inventar — valoare stoc, marjă medie, pierdere din vechime, scor de risc — plus
 * filtrul de preț și pagina publică. Un preț negociat pentru un client n-are voie
 * să devină prețul mașinii pentru toți, fără ca cineva să ceară asta.
 *
 * Ce NU se mai schimbă, și de ce putem promite asta: de pe 2026-07-27 chip-ul
 * `car.list_price` citește poza documentului (`list_price_at_signing`), nu rândul
 * viu din `cars`. Măsurat în aceeași zi: TOATE cele 288 de documente active cu
 * mașină au poză, zero fără. Deci niciun document existent nu-și schimbă prețul
 * tipărit când se apasă butonul ăsta — afirmația din dialog e verificabilă, nu o
 * speranță.
 */
export function PropagateListPriceButton({
  carId,
  documentPrice,
  carPrice,
  carUpdatedAt,
}: PropagateListPriceButtonProps) {
  const [open, setOpen] = useState(false);
  const { updateCar, isUpdating } = useCarMutations();

  const confirma = async () => {
    try {
      await updateCar({ id: carId, list_price: documentPrice, updated_at: carUpdatedAt });
      toast.success(
        `Prețul mașinii a fost actualizat la ${formatContractPriceEUR(documentPrice, 'symbol')}.`
      );
      setOpen(false);
    } catch {
      // useCarMutations afișează deja eroarea.
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="link"
        size="sm"
        className="h-auto p-0 text-xs"
        onClick={() => setOpen(true)}
      >
        Actualizează și prețul mașinii
      </Button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Actualizezi prețul mașinii?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 text-sm">
                <p>
                  Prețul de listă al mașinii trece din{' '}
                  <strong>{formatContractPriceEUR(carPrice, 'symbol')}</strong> în{' '}
                  <strong>{formatContractPriceEUR(documentPrice, 'symbol')}</strong>.
                </p>
                <div className="rounded-md border border-border bg-muted/40 p-3">
                  <p className="font-medium text-foreground">Se schimbă:</p>
                  <ul className="mt-1 list-disc pl-4 text-muted-foreground">
                    <li>prețul afișat în inventar și pe linkurile publice de prezentare</li>
                    <li>filtrele de preț și rapoartele de stoc (valoare, marjă, vechime, risc)</li>
                    <li>prețul moștenit de documentele create de acum înainte</li>
                  </ul>
                </div>
                <div className="rounded-md border border-border bg-muted/40 p-3">
                  <p className="font-medium text-foreground">Nu se schimbă:</p>
                  <p className="mt-1 text-muted-foreground">
                    Niciun document deja creat. Fiecare document își păstrează prețul de listă cu
                    care a fost făcut, inclusiv ciornele altor clienți.
                  </p>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isUpdating}>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirma();
              }}
              disabled={isUpdating}
            >
              {isUpdating ? 'Se actualizează…' : 'Actualizează mașina'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
