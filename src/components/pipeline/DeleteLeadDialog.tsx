import { DeleteBlockersList } from '@/components/shared/DeleteBlockersList';
import { ImpactDeStergere } from '@/components/shared/ImpactDeStergere';
import { IntrebareaFaraRaspuns } from '@/components/shared/IntrebareaFaraRaspuns';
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
import { useFereastraDeStergere } from '@/hooks/useFereastraDeStergere';
import { useLeadDeleteBlockers, useLeadDeleteImpact } from '@/hooks/usePipeline';
import { ceSeIntamplaLaStergere } from '@/lib/stergere/ceSeIntampla';

interface DeleteLeadDialogProps {
  /** Cât timp nu e `null`, fereastra e deschisă şi întreabă baza pentru lead-ul ăsta. */
  dealId: string | null;
  /** Numele lead-ului, scris în titlu. */
  dealLabel?: string;
  onClose: () => void;
  onConfirm: (id: string) => void;
  isDeleting: boolean;
}

/**
 * Fereastra de ştergere a unui lead.
 *
 * # Ce se vedea
 *
 * Fereastra spunea „Lead-ul dispare din pipeline" şi butonul roşu era aprins —
 * pentru orice lead. Dacă din lead ieşise o vânzare, ştergerea mergea oricum,
 * iar vânzarea rămânea fără origine (`sales.pipeline_deal_id` devenea NULL,
 * tăcut). Măsurat 22 aug 2026: 6 din 21 de lead-uri aveau vânzare.
 *
 * # Ce face acum
 *
 * Întreabă `get_lead_delete_blockers` — ACEEAŞI funcţie pe care o cheamă şi
 * paznicul din bază — şi, dacă e ceva în cale, arată lista cu link în loc să
 * lase butonul aprins. Ecranul şi baza nu pot spune lucruri diferite: e o
 * singură sursă.
 *
 * Comparaţie: e ca la casa de bilete — nu-ţi vinde bilet la un tren care nu
 * pleacă, în loc să te lase să urci şi să te dea jos controlorul.
 */
export function DeleteLeadDialog({
  dealId,
  dealLabel,
  onClose,
  onConfirm,
  isDeleting,
}: DeleteLeadDialogProps) {
  // 🟥 Întrebarea se dă ÎNTREAGĂ — vezi `useFereastraDeStergere`.
  const intrebareaBlocaje = useLeadDeleteBlockers(dealId);
  const intrebareaImpact = useLeadDeleteImpact(dealId);

  // Ce se DESENEAZĂ e îngheţat cât timp fereastra dispare; ce se EXECUTĂ rămâne
  // pe ţinta vie. Vezi `useFereastraDeStergere`.
  //
  const { blocaje, impact, seCalculeaza, blocat, faraRaspuns, reintreaba, seInchide, eticheta } =
    useFereastraDeStergere(dealId, {
      blocaje: intrebareaBlocaje,
      impact: intrebareaImpact,
      eticheta: dealLabel,
    });

  return (
    <AlertDialog
      open={!!dealId}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Șterge lead-ul{eticheta ? ` — ${eticheta}` : ''}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              {seCalculeaza ? (
                <p className="text-sm text-muted-foreground">Se verifică ce ține lead-ul…</p>
              ) : faraRaspuns ? (
                <IntrebareaFaraRaspuns despre="acest lead" onReincearca={reintreaba} />
              ) : (
                <>
                  {blocat ? (
                    <DeleteBlockersList
                      felParinte="lead"
                      blockers={blocaje}
                      heading="Nu poți șterge acest lead. Există:"
                      footer="Lead-ul e originea vânzării. Șterge mai întâi vânzarea."
                      parentLabel={eticheta}
                    />
                  ) : (
                    <p>{ceSeIntamplaLaStergere('lead')}</p>
                  )}

                  {/* 🟥 Notiţele lead-ului plecau tăcut: `deal_notes` e pe
                      CASCADE, iar propoziţia de mai sus nu le pomenea. Acum
                      cifra vine din bază, ca la celelalte cinci ferestre. */}
                  <ImpactDeStergere impact={impact} blocat={blocat} />
                </>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anulează</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={seInchide || isDeleting || blocat || seCalculeaza || faraRaspuns}
            onClick={(e) => {
              e.preventDefault();
              if (dealId && !blocat && !faraRaspuns) onConfirm(dealId);
            }}
          >
            {isDeleting ? 'Se șterge...' : 'Șterge definitiv'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
