import type { Editor } from '@tiptap/react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronDown,
  Download,
  Info,
  Loader2,
  Mail,
  MessageCircle,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
import { DatePicker } from '@/components/ui/date-picker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { useBnrRate } from '@/hooks/useBnrRate';
import {
  useRevertContractToDraft,
  useUpdateContract,
  useUpdateContractBody,
} from '@/hooks/useContractMutations';
import type { Contract } from '@/hooks/useContracts';
import { useContractPdfDownload, useServerPdfGenerate } from '@/hooks/useServerPdf';
import type { Json } from '@/integrations/supabase/types';
import { CancelContractDialog } from './CancelContractDialog';
import { collectEmptyChips } from './collectEmptyChips';
import { collectFixedRates } from './collectFixedRates';
import { readDealerSignatures } from './dealerSignatureContent';
import { useDocumentVariables } from './documentVariablesContext';
import { freezeChips } from './freezeChips';

/**
 * D-U6 Slice 4d — action buttons + lifecycle transitions for the document
 * editor.
 *
 * Per status:
 *   * `draft`             → Marchează generat (freezes chips + renders AND
 *                           persists the PDF server-side — the document's
 *                           printable form is part of "generat")
 *   * `generated`         → Descarcă PDF + Trimite ▾ (Email / WhatsApp /
 *                           Manual / — / Editează din nou)
 *   * `trimis`            → Descarcă PDF + Marchează semnat (date picker +
 *                           irreversibility warning, signed cascade server-side)
 *   * `signed`            → Descarcă PDF + Anulează ▾ (cancelled / reziliat +
 *                           motiv) → reverse cascade fires server-side
 *   * `cancelled`/`reziliat` → terminal, no actions (duplication was removed
 *                           app-wide per user 2026-07-02; the old „Duplică ca
 *                           ciornă" recovery went with it — create a new
 *                           document from the form instead)
 *
 * Confirmation modals on the three irreversible-feeling transitions:
 *   * draft → generated  (chip freeze warning)
 *   * trimis → signed    (date + "după aceasta nu mai poate fi modificat")
 *   * signed → cancelled / reziliat (motiv obligatoriu + warning)
 */

const todayISO = (): string => new Date().toISOString().split('T')[0];

interface DocumentActionsProps {
  contract: Contract;
  editor: Editor | null;
}

export function DocumentActions({ contract, editor }: DocumentActionsProps) {
  const updateContract = useUpdateContract();
  const updateBody = useUpdateContractBody();
  const revertToDraft = useRevertContractToDraft();
  const pdfGenerator = useServerPdfGenerate();
  const pdfDownload = useContractPdfDownload();
  const variables = useDocumentVariables();
  const { data: bnr } = useBnrRate();

  const [showGenerateConfirm, setShowGenerateConfirm] = useState(false);
  const [showSignedDialog, setShowSignedDialog] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [showRevertConfirm, setShowRevertConfirm] = useState(false);
  const [showMarkSentDialog, setShowMarkSentDialog] = useState(false);
  const [pendingSentChannel, setPendingSentChannel] = useState<'email' | 'whatsapp' | null>(null);
  const [cancelKind, setCancelKind] = useState<'cancelled' | 'reziliat'>('cancelled');

  const [signedDate, setSignedDate] = useState<string>(todayISO());

  const busy =
    updateContract.isPending ||
    updateBody.isPending ||
    revertToDraft.isPending ||
    pdfGenerator.isPending ||
    pdfDownload.isPending;

  /**
   * Completeness gate (2026-07-25). „Marchează generat" is the point of no
   * return — whatever is empty right now is frozen as „—" into `body_html`, and
   * the server PDF prints that verbatim. The dialog warned about the freeze but
   * never said WHAT would be frozen empty, so incomplete documents left the
   * building silently. Computed when the dialog opens, from the same tree and
   * resolver `handleGenerate` is about to hand to `freezeChips`.
   */
  const emptyChips = useMemo(
    () =>
      showGenerateConfirm && editor ? collectEmptyChips(editor.getJSON(), variables.resolve) : [],
    [showGenerateConfirm, editor, variables]
  );

  /**
   * Procentele fixe pe care documentul le impune (user 2026-07-26). Contractul
   * cadru obligă cumpărătorul la 5% daune-interese (art. 9.2) și 0,1%/zi
   * penalități (art. 9.4) — cifre care nu vin din niciun câmp, aceleași pentru
   * orice client, și care în editor arată ca text obișnuit. Citite DIN document,
   * deci reflectă și o eventuală editare a dealerului.
   */
  const fixedRates = useMemo(
    () => (showGenerateConfirm && editor ? collectFixedRates(editor.getJSON()) : []),
    [showGenerateConfirm, editor]
  );

  // ── Action handlers ─────────────────────────────────────────────────

  async function handleGenerate() {
    if (!editor) return;
    // Ultima poartă, dublând butonul dezactivat: dacă antetul dealerului n-a
    // sosit încă, înghețarea l-ar fixa „—" pe hârtie, definitiv. Vezi
    // `dateleDealeruluiGata` și testul `inghetareFaraDateleDealerului`.
    if (!variables.dateleDealeruluiGata) return;
    // Marking is the FINAL commitment (chips freeze, the PDF renders) — so any
    // placed-but-unconfirmed (✓) dealer signature is auto-confirmed here.
    // Without this, a signature the dealer placed but forgot to tick rendered
    // in the editor + preview yet silently DROPPED from the printed PDF
    // (confirmed-only), which reads as data loss (user 2026-07-02).
    for (const placed of readDealerSignatures(editor)) {
      if (!placed.confirmed) {
        editor.commands.setDealerSignatureConfirmed(placed.id, true);
      }
    }
    const currentJson = editor.getJSON();
    const frozen = freezeChips(currentJson, variables.resolve);

    // `emitUpdate: false` skips Tiptap's onUpdate firing, so we don't fire
    // a duplicate debounced save during the freeze write below.
    editor.commands.setContent(frozen, { emitUpdate: false });

    try {
      await updateBody.mutateAsync({
        id: contract.id,
        body_json: frozen as unknown as Json,
        body_html: editor.getHTML(),
        expected_version: contract.version,
      });
      // The PDF is part of "generat" (user 2026-07-02): render + persist it
      // server-side from the just-frozen body_html while the row is still
      // draft (the API scopes pdf_url writes to draft/generated). `silent`
      // skips the tab dance — the „Descarcă PDF" button that appears on
      // generated is the download affordance. BEST-EFFORT: /api only exists
      // on Vercel (plain `vite dev` 404s it), and a transient render failure
      // shouldn't block the lifecycle — on failure the document still becomes
      // generated and „Descarcă PDF" regenerates on demand (the API persists
      // pdf_url for status=generated too, so it self-heals).
      let pdfReady = true;
      try {
        await pdfGenerator.mutateAsync({
          entityType: 'contract',
          entityId: contract.id,
          documentType: contract.document_type,
          silent: true,
        });
      } catch {
        pdfReady = false; // pdfGenerator's onError already toasts the cause
      }
      await updateContract.mutateAsync({
        id: contract.id,
        status: 'generated',
        expected_status: contract.status,
        // Cursul COMERCIAL, cel tipărit pe hârtie. Doar contractul național
        // afișează prețul în lei, deci doar el are ce îngheța aici.
        ...(contract.document_type === 'cvc_national' && variables.leiRate != null
          ? { lei_rate_used: variables.leiRate }
          : {}),
        // Cursul de REFERINȚĂ (BNR), pentru raportare, pe ORICE document.
        // Marja unei vânzări se calcula cu cursul de azi, fiindcă nu se păstra
        // niciunul de la semnare — aceeași vânzare raporta altă marjă de la o
        // zi la alta. Cele două cursuri diferă intenționat: `lei_rate_used`
        // poate fi BNR+1% sau negociat, iar adaosul comercial n-are ce căuta
        // în marja contabilă.
        ...(contract.fx_rate_at_signing == null && bnr?.rate != null
          ? { fx_rate_at_signing: bnr.rate }
          : {}),
      });
      if (pdfReady) {
        toast.success('Document generat — chip-urile au fost fixate, PDF-ul e gata de descărcare');
      } else {
        toast.warning(
          'Document generat, dar PDF-ul nu a putut fi creat acum — apasă „Descarcă PDF" pentru a-l genera.'
        );
      }
      setShowGenerateConfirm(false);
    } catch {
      // mutations toast on their own
    }
  }

  function handleDownloadPdf() {
    // Shared flow (useContractPdfDownload): signed URL from the private
    // contract-files bucket when pdf_url is set (popup-safe tab dance), else
    // on-demand regeneration (self-heals pdf_url for draft/generated).
    pdfDownload.mutate({ contract });
  }

  async function handleSend(channel: 'email' | 'whatsapp' | 'manual') {
    // Slice 7 (B4): mailto: / wa.me only OPEN the local app — the
    // dealer might cancel the share. Don't auto-flip status to `trimis`
    // for those channels; ask explicitly via the MarkAsSent dialog.
    // Manual is the explicit "I sent it out-of-band" choice and keeps
    // the immediate flip.
    if (channel === 'email' && contract.customer?.email) {
      const subject = encodeURIComponent(`Contract ${contract.contract_number}`);
      const body = encodeURIComponent(
        `Bună ziua,\n\nGăsiți atașat contractul ${contract.contract_number}.\n\nCu stimă,`
      );
      window.open(
        `mailto:${contract.customer.email}?subject=${subject}&body=${body}`,
        '_blank',
        'noopener,noreferrer'
      );
      setPendingSentChannel('email');
      setShowMarkSentDialog(true);
      return;
    }

    if (channel === 'whatsapp' && contract.customer?.phone) {
      const phone = contract.customer.phone.replace(/\D/g, '');
      const text = encodeURIComponent(
        `Bună ziua, vă transmit contractul ${contract.contract_number}.`
      );
      window.open(`https://wa.me/${phone}?text=${text}`, '_blank', 'noopener,noreferrer');
      setPendingSentChannel('whatsapp');
      setShowMarkSentDialog(true);
      return;
    }

    // Manual: agent has stated explicitly the doc was sent out-of-band.
    try {
      await updateContract.mutateAsync({
        id: contract.id,
        status: 'trimis',
        expected_status: contract.status,
      });
      toast.success('Document marcat ca trimis');
    } catch {
      // mutation toasts on its own
    }
  }

  async function handleConfirmMarkSent() {
    try {
      await updateContract.mutateAsync({
        id: contract.id,
        status: 'trimis',
        expected_status: contract.status,
      });
      setShowMarkSentDialog(false);
      setPendingSentChannel(null);
    } catch {
      // mutation toasts on its own
    }
  }

  function handleDeclineMarkSent() {
    setShowMarkSentDialog(false);
    setPendingSentChannel(null);
    toast.info('Documentul rămâne în statusul „generat". Marchează manual ca trimis când e cazul.');
  }

  async function handleMarkSigned() {
    if (!signedDate) {
      toast.error('Selectează data semnării');
      return;
    }
    try {
      await updateContract.mutateAsync({
        id: contract.id,
        status: 'signed',
        signed_date: signedDate,
        expected_status: contract.status,
      });
      setShowSignedDialog(false);
    } catch {
      // mutation toasts on its own
    }
  }

  async function handleRevertToDraft() {
    try {
      await revertToDraft.mutateAsync(contract.id);
      setShowRevertConfirm(false);
    } catch {
      // mutation toasts on its own
    }
  }

  // Slice 4e: cancel/reziliat handled by <CancelContractDialog> with
  // explicit impact preview + opt-in cascade via the `cancel_signed_-
  // contract` RPC. The previous inline AnulareDialog + silent auto-
  // cascade is gone.

  // ── Status-driven button selection ──────────────────────────────────

  const status = contract.status;

  return (
    <>
      <div className="flex items-center gap-2">
        {status === 'draft' && (
          <Button
            type="button"
            size="sm"
            className="h-8"
            disabled={busy}
            onClick={() => setShowGenerateConfirm(true)}
          >
            Marchează generat
          </Button>
        )}

        {/* Descarcă PDF replaces the old standalone „Editează din nou" as the
            generated-state secondary action (user 2026-07-02) and sticks
            around on trimis/signed so the printable PDF stays reachable after
            the Acțiuni menu was trimmed to Șterge-only. */}
        {(status === 'generated' || status === 'trimis' || status === 'signed') && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8"
            disabled={busy}
            onClick={handleDownloadPdf}
          >
            {pdfDownload.isPending ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5 mr-1.5" />
            )}
            Descarcă PDF
          </Button>
        )}

        {status === 'generated' && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" className="h-8" disabled={busy}>
                <Send className="h-3.5 w-3.5 mr-1.5" />
                Trimite
                <ChevronDown className="h-3.5 w-3.5 ml-1" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() => handleSend('email')}
                disabled={!contract.customer?.email}
              >
                <Mail className="h-4 w-4 mr-2" />
                Email simplu (fără semnătură)
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => handleSend('whatsapp')}
                disabled={!contract.customer?.phone}
              >
                <MessageCircle className="h-4 w-4 mr-2" />
                WhatsApp
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleSend('manual')}>
                <CheckCircle2 className="h-4 w-4 mr-2" />
                Marchează ca trimis manual
              </DropdownMenuItem>
              {/* Editează din nou lives at the bottom of the Trimite menu,
                  after a divider (user 2026-07-02) — its old spot in the bar
                  is now Descarcă PDF. */}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setShowRevertConfirm(true)} disabled={busy}>
                <RotateCcw className="h-4 w-4 mr-2" />
                Editează din nou
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {status === 'trimis' && (
          <Button
            type="button"
            size="sm"
            className="h-8"
            disabled={busy}
            onClick={() => {
              setSignedDate(todayISO());
              setShowSignedDialog(true);
            }}
          >
            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
            Marchează semnat
          </Button>
        )}

        {status === 'signed' && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" variant="outline" className="h-8" disabled={busy}>
                <Ban className="h-3.5 w-3.5 mr-1.5" />
                Anulează
                <ChevronDown className="h-3.5 w-3.5 ml-1" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() => {
                  setCancelKind('cancelled');
                  setShowCancelDialog(true);
                }}
              >
                <XCircle className="h-4 w-4 mr-2" />
                Anulează contractul
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setCancelKind('reziliat');
                  setShowCancelDialog(true);
                }}
              >
                <Ban className="h-4 w-4 mr-2" />
                Reziliază contractul
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* ── Modal: confirm draft → generated (chip freeze warning) ──── */}
      <AlertDialog open={showGenerateConfirm} onOpenChange={setShowGenerateConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Marchezi documentul ca generat?</AlertDialogTitle>
            <AlertDialogDescription>
              După această acțiune, valorile chip-urilor (date client, mașină, preț etc.) și
              semnăturile plasate se fixează în document, iar PDF-ul se generează, gata de
              descărcare. Modificările ulterioare la rândurile sursă{' '}
              <strong>nu se vor mai propaga automat</strong>. Poți reveni oricând cu „Editează din
              nou".
            </AlertDialogDescription>
            {/* Rendered OUTSIDE AlertDialogDescription on purpose — Radix
                renders that as a <p>, and a <div>/<ul> inside a <p> is invalid
                HTML that the browser would hoist out of place. */}
            {emptyChips.length > 0 && (
              <div className="space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-left">
                <p className="flex items-start gap-2 text-sm font-semibold text-foreground">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {emptyChips.length === 1
                      ? 'Un câmp va rămâne necompletat în document:'
                      : `${emptyChips.length} câmpuri vor rămâne necompletate în document:`}
                  </span>
                </p>
                <ul className="space-y-1 text-sm">
                  {emptyChips.map((chip) => (
                    <li
                      key={`${chip.sourceTable}.${chip.sourceField}`}
                      className="flex items-start gap-2"
                    >
                      <span
                        className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-foreground"
                        aria-hidden="true"
                      />
                      <span className="text-foreground">
                        {chip.label}
                        {chip.missingParts && chip.missingParts.length > 0 && (
                          <span className="text-muted-foreground">
                            {` — lipsește: ${chip.missingParts.join(', ')}`}
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                {/* Fraza acoperă toate trei felurile raportate de
                    `collectEmptyChips`: chip nerezolvat, chip compus cu părți
                    goale, și rândul-exemplu de la beneficii — ultimul nu se
                    tipărește ca spațiu de completat, ci ca text de exemplu.
                    Vorbea despre „—" până pe 9 aug 2026, când liniuța a fost
                    înlocuită cu spațiul de completat (vezi `freezeChips`). */}
                <p className="pt-1 text-xs text-muted-foreground">
                  Vor apărea pe documentul primit de client ca spațiu de completat de mână, sau ca
                  text de exemplu. Completează-le în fișa clientului, a mașinii sau direct în
                  document — sau continuă, dacă se completează la semnare.
                </p>
              </div>
            )}
            {/* Informativ, NU o problemă — de aceea nu e chihlimbariu ca blocul
                de mai sus. Nimic nu trebuie corectat; dealerul trebuie doar să
                știe ce semnează clientul. */}
            {fixedRates.length > 0 && (
              <div className="space-y-1.5 rounded-md border border-border bg-muted/40 p-3 text-left">
                <p className="flex items-start gap-2 text-sm font-semibold text-foreground">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {fixedRates.length === 1
                      ? 'Documentul impune un procent fix:'
                      : `Documentul impune ${fixedRates.length} procente fixe:`}
                  </span>
                </p>
                <ul className="space-y-1 text-sm">
                  {fixedRates.map((rate) => (
                    <li
                      key={`${rate.clause ?? ''}-${rate.rate}`}
                      className="flex items-start gap-2"
                    >
                      <span
                        className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-foreground"
                        aria-hidden="true"
                      />
                      <span className="text-foreground">
                        {rate.clause && (
                          <span className="text-muted-foreground">{`Art. ${rate.clause} — `}</span>
                        )}
                        <strong>{rate.rate}</strong>
                        {rate.context && (
                          <span className="text-muted-foreground">{` ${rate.context}`}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="pt-1 text-xs text-muted-foreground">
                  Sunt scrise în textul contractului, aceleași pentru orice client — nu se
                  calculează din datele vânzării. Dacă vrei alte valori, modifică-le în editor
                  înainte de a confirma.
                </p>
              </div>
            )}
          </AlertDialogHeader>
          {/* Datele dealerului se aduc separat de document. Cât timp nu-s
              aici, TOT antetul (denumire, CUI, reg. comerț, sediu, conturi,
              semnatar) s-ar îngheța „—" pe hârtia care pleacă la client — și
              nu se mai poate desface. Nu e o avertizare ca blocul chihlimbariu
              de mai sus: acolo lipsesc date care poate nici nu se aplică; aici
              lipsește tot antetul nostru, ceea ce nu e niciodată corect. */}
          {!variables.dateleDealeruluiGata && (
            <p className="flex items-start gap-2 rounded-md border border-border bg-muted/40 p-3 text-left text-sm text-muted-foreground">
              <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
              <span>
                Se încarcă datele firmei. Mai așteaptă o clipă — până sosesc, antetul s-ar tipări
                gol.
              </span>
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Anulează</AlertDialogCancel>
            {/* preventDefault keeps the (modal) dialog OPEN while the freeze +
                PDF render runs — Radix auto-closes on Action click otherwise,
                leaving the still-draft editor editable during the multi-second
                render, where keystrokes would be silently lost at the status
                flip. handleGenerate closes it on success; on failure it stays
                open for retry/cancel. */}
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleGenerate();
              }}
              disabled={busy || !variables.dateleDealeruluiGata}
            >
              {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Confirmă
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Modal: trimis → signed (date + irreversibility warning) ──── */}
      <AlertDialog open={showSignedDialog} onOpenChange={setShowSignedDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Marchezi contractul ca semnat?</AlertDialogTitle>
            <AlertDialogDescription>
              După semnare, documentul devine <strong>blocat</strong> — nu mai poate fi editat.
              Mașina va fi marcată automat ca <em>vândută</em> și vânzarea va avansa în pipeline.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-2 py-2">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Data semnării
            </Label>
            <DatePicker
              value={signedDate}
              onChange={setSignedDate}
              className="h-8 text-sm w-full"
            />
            <div className="flex items-start gap-2 mt-2 p-3 rounded-md border border-amber-200 bg-amber-50 text-amber-900 text-sm">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>
                Această acțiune este permanentă. Pentru a reveni, va trebui să anulezi sau să
                reziliezi contractul.
              </span>
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Înapoi</AlertDialogCancel>
            <AlertDialogAction onClick={handleMarkSigned} disabled={busy || !signedDate}>
              {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Confirmă semnarea
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Modal: generated → draft revert (Slice 5) ──────────────── */}
      <AlertDialog open={showRevertConfirm} onOpenChange={setShowRevertConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Readuci documentul la ciornă?</AlertDialogTitle>
            <AlertDialogDescription>
              Documentul revine în statusul <strong>ciornă</strong> și redevine editabil. PDF-ul
              generat anterior va fi șters (un PDF nou se creează la următoarea marcare), iar
              chip-urile (date client, mașină, preț) se vor recalcula automat cu valorile curente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-start gap-2 p-3 rounded-md border border-amber-200 bg-amber-50 text-amber-900 text-sm">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              Conținutul documentului se păstrează integral — dar trebuie să îl marchezi din nou ca
              generat înainte de a-l trimite.
            </span>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Renunță</AlertDialogCancel>
            <AlertDialogAction onClick={handleRevertToDraft} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Confirmă
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Modal: mark-as-sent confirm (Slice 7) ──────────────────── */}
      <AlertDialog open={showMarkSentDialog} onOpenChange={setShowMarkSentDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Ai trimis documentul către client
              {pendingSentChannel === 'email' ? ' pe email' : ' pe WhatsApp'}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Confirmă pentru a marca documentul ca <strong>trimis</strong>. Dacă ai deschis doar
              fereastra ca să verifici/copiezi conținutul, alege <em>Nu acum</em> — documentul
              rămâne editabil până când îl marchezi efectiv ca trimis.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleDeclineMarkSent} disabled={busy}>
              Nu acum
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmMarkSent} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Da, marchează ca trimis
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── signed → cancelled / reziliat: impact preview + opt-in cascade ── */}
      <CancelContractDialog
        contractId={showCancelDialog ? contract.id : null}
        defaultKind={cancelKind}
        open={showCancelDialog}
        onOpenChange={setShowCancelDialog}
      />
    </>
  );
}
