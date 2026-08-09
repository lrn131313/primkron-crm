import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { getContractTypeInfo } from '@/hooks/useContracts';
import type { CandidatEvaluat } from '@/lib/contracts/annexMatching';

interface AnnexParentPickerDialogProps {
  open: boolean;
  /** Tipul anexei care își caută contractul — apare în titlu. */
  documentType: string;
  /** Toți candidații, inclusiv cei cu locul ocupat (marcați, nu ascunși). */
  candidati: CandidatEvaluat[];
  isPending: boolean;
  /**
   * Explicația de sub titlu. Are un implicit pentru drumul de creare („ai mai
   * multe contracte"); de pe fișa unei anexe deja existente propoziția aia ar
   * fi falsă, fiindcă acolo selectorul se deschide și când e unul singur.
   */
  descriere?: string;
  onConfirm: (parentId: string) => void;
  onCancel: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  draft: 'ciornă',
  generated: 'generat',
  trimis: 'trimis',
  signed: 'semnat',
  executed: 'executat',
};

/**
 * Selectorul de contract cadru, deschis când clientul are MAI MULTE contracte
 * care s-ar potrivi.
 *
 * Nimic nu e preselectat, dinadins. Cu două contracte la fel de valabile,
 * aplicația n-are de unde să știe care e cel bun — iar o opțiune preselectată
 * pe care agentul o confirmă din reflex e mai rea decât o întrebare, fiindcă
 * arată ca o decizie luată în cunoștință de cauză.
 *
 * Contractele care au deja o anexă de tipul cerut RĂMÂN în listă, dezactivate,
 * cu motivul scris. Dacă le-am ascunde, un client cu un singur contract — deja
 * cu Anexa 1 pe el — ar vedea o listă goală și ar crede că n-are contract.
 * Măsurat: 48 din 72 de contracte cadru vii au deja Anexa 1.
 *
 * 🟥 Butonul „Fără contract cadru" a plecat pe 9 aug 2026. Owner: „ştiu că unele
 * anexe n-au contract, de acum nu se va mai putea." O anexă îşi ia numărul de pe
 * contract, deci fără părinte n-are nici măcar cum să se numească. Ieşirea din
 * dialog rămâne „Anulează" — înapoi la formular, nu spre un document orfan.
 * Paza adevărată e în bază: `contracts_anexa_cere_parinte`.
 */
export function AnnexParentPickerDialog({
  open,
  documentType,
  candidati,
  isPending,
  descriere,
  onConfirm,
  onCancel,
}: AnnexParentPickerDialogProps) {
  const [ales, setAles] = useState<string | null>(null);

  useEffect(() => {
    if (open) setAles(null);
  }, [open]);

  const eticheta = getContractTypeInfo(documentType).label;
  // Toate contractele au deja anexa asta. Până pe 9 aug 2026 exista o ieşire —
  // „Fără contract cadru" — care de fapt ducea la un document orfan. Acum drumul
  // corect e altul, şi trebuie SCRIS: altfel dialogul e un perete.
  const toateOcupate = candidati.length > 0 && candidati.every((c) => !c.eligibil);

  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <AlertDialogContent className="max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>La ce contract se atașează?</AlertDialogTitle>
          <AlertDialogDescription>
            {descriere ??
              `Clientul are mai multe contracte cadru care s-ar potrivi pentru „${eticheta}". Alege tu — noi nu ghicim, fiindcă numărul contractului se tipărește pe document.`}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <ul className="space-y-2 max-h-[46vh] overflow-y-auto">
          {candidati.map((c) => {
            const selectat = ales === c.parinte.id;
            const dezactivat = !c.eligibil || isPending;
            return (
              <li key={c.parinte.id}>
                <button
                  type="button"
                  disabled={dezactivat}
                  onClick={() => setAles(c.parinte.id)}
                  className={`w-full rounded-md border px-3 py-2 text-left transition-all ${
                    selectat
                      ? 'border-foreground/80 bg-card shadow-sm dark:border-foreground/60'
                      : 'border-border/60 bg-card hover:border-border hover:bg-muted/20'
                  } ${dezactivat ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium">
                      {c.parinte.contract_number ?? 'fără număr'}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {format(new Date(c.parinte.created_at), 'd MMM yyyy', { locale: ro })} ·{' '}
                      {STATUS_LABEL[c.parinte.status] ?? c.parinte.status}
                    </span>
                  </span>
                  {!c.eligibil && (
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Are deja „{eticheta}" — locul e ocupat.
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {toateOcupate && (
          <p className="text-xs text-muted-foreground">
            Toate contractele clientului au deja „{eticheta}". Deschide anexa existentă, sau creează
            întâi un contract cadru nou pentru mașina asta.
          </p>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Anulează</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              if (ales) onConfirm(ales);
            }}
            disabled={!ales || isPending}
          >
            {isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
            Atașează
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
