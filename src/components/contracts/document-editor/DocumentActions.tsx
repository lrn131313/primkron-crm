import type { Editor } from '@tiptap/react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  FileSignature,
  Loader2,
  Mail,
  MessageCircle,
  PenLine,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import {
  useCloneContractToDraft,
  useRevertContractToDraft,
  useUpdateContract,
  useUpdateContractBody,
} from '@/hooks/useContractMutations';
import type { Contract } from '@/hooks/useContracts';
import { useSendToDocuSeal } from '@/hooks/useDocuSeal';
import type { Json } from '@/integrations/supabase/types';
import { CancelContractDialog } from './CancelContractDialog';
import { useDocumentVariables } from './documentVariablesContext';
import { freezeChips } from './freezeChips';

/**
 * D-U6 Slice 4d — action buttons + lifecycle transitions for the document
 * editor.
 *
 * Per status:
 *   * `draft`             → Marchează generat (freezes chips, body becomes
 *                           a snapshot, source-row edits stop propagating)
 *   * `generated`         → Trimite ▾ (Email / WhatsApp / Manual) → trimis
 *   * `trimis`            → Marchează semnat (date picker + irreversibility
 *                           warning, signed cascade fires server-side)
 *   * `signed`            → Anulează ▾ (cancelled / reziliat + motiv) →
 *                           reverse cascade fires server-side
 *   * `cancelled`/`reziliat` → terminal, no actions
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
  const navigate = useNavigate();
  const updateContract = useUpdateContract();
  const updateBody = useUpdateContractBody();
  const sendToDocuSeal = useSendToDocuSeal();
  const revertToDraft = useRevertContractToDraft();
  const cloneToDraft = useCloneContractToDraft();
  const variables = useDocumentVariables();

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
    sendToDocuSeal.isPending ||
    revertToDraft.isPending ||
    cloneToDraft.isPending;

  // ── Action handlers ─────────────────────────────────────────────────

  async function handleGenerate() {
    if (!editor) return;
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
      await updateContract.mutateAsync({
        id: contract.id,
        status: 'generated',
        expected_status: contract.status,
      });
      toast.success('Document generat — chip-urile au fost fixate');
      setShowGenerateConfirm(false);
    } catch {
      // mutations toast on their own
    }
  }

  async function handleSendDocuSeal() {
    const customer = contract.customer;
    if (!customer?.email) {
      toast.error('Clientul nu are email — adaugă unul înainte de trimitere.');
      return;
    }
    const fullName =
      [customer.first_name, customer.last_name].filter(Boolean).join(' ').trim() || customer.email;
    try {
      const result = await sendToDocuSeal.mutateAsync({
        contract_id: contract.id,
        signer: {
          name: fullName,
          email: customer.email,
          phone: customer.phone ?? undefined,
        },
      });
      if (result.sign_url) {
        // Surface the link via toast action — dealer can copy & share
        // out-of-band (DocuSeal already sent the email).
        toast.success('Trimis la semnare. Email-ul a plecat către client.', {
          action: {
            label: 'Copiază link',
            onClick: () => navigator.clipboard.writeText(result.sign_url ?? ''),
          },
        });
      }
    } catch {
      // mutation toasts on its own
    }
  }

  async function handleSend(channel: 'email' | 'whatsapp' | 'manual') {
    // Slice 7 (B4): mailto: / wa.me only OPEN the local app — the
    // dealer might cancel the share. Don't auto-flip status to `trimis`
    // for those channels; ask explicitly via the MarkAsSent dialog.
    // E-sig (Trimite la semnare) is the strict path — it actually
    // creates a Documenso submission server-side, which forces
    // status='trimis' regardless of UI. Manual is the explicit "I sent
    // it out-of-band" choice and keeps the immediate flip.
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

  async function handleCloneToDraft() {
    try {
      const result = await cloneToDraft.mutateAsync(contract.id);
      navigate(`/documente/${result.new_contract_id}`);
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

        {status === 'generated' && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8"
            disabled={busy}
            onClick={() => setShowRevertConfirm(true)}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            Editează din nou
          </Button>
        )}

        {status === 'generated' && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" size="sm" className="h-8" disabled={busy}>
                {sendToDocuSeal.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5 mr-1.5" />
                )}
                Trimite
                <ChevronDown className="h-3.5 w-3.5 ml-1" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleSendDocuSeal} disabled={!contract.customer?.email}>
                <PenLine className="h-4 w-4 mr-2 text-primary" />
                <span className="flex flex-col">
                  <span>Trimite la semnare electronică</span>
                  <span className="text-xs text-muted-foreground">
                    Client primește email cu link de semnat
                  </span>
                </span>
              </DropdownMenuItem>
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
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {status === 'trimis' && (
          <>
            {contract.docuseal_submission_id && (
              <DocuSealLinkButton submissionId={contract.docuseal_submission_id} />
            )}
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
          </>
        )}

        {(status === 'cancelled' || status === 'reziliat') && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8"
            disabled={busy}
            onClick={handleCloneToDraft}
          >
            {cloneToDraft.isPending ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Copy className="h-3.5 w-3.5 mr-1.5" />
            )}
            Duplică ca ciornă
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
              După această acțiune, valorile chip-urilor (date client, mașină, preț etc.) se vor
              fixa în document. Modificările ulterioare la rândurile sursă{' '}
              <strong>nu se vor mai propaga automat</strong>. Documentul rămâne editabil.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Anulează</AlertDialogCancel>
            <AlertDialogAction onClick={handleGenerate} disabled={busy}>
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
              generat anterior va fi arhivat în istoric, iar chip-urile (date client, mașină, preț)
              se vor recalcula automat la următoarea generare cu valorile curente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-start gap-2 p-3 rounded-md border border-amber-200 bg-amber-50 text-amber-900 text-sm">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              Acțiunea nu este distructivă — istoricul PDF se păstrează — dar trebuie să generezi
              din nou documentul înainte de a-l trimite.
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

/**
 * D-U6 Slice 8b.2 — small helper button shown next to "Marchează semnat"
 * once a contract has been pushed to DocuSeal. Lets the dealer reopen the
 * signing link in a new tab (in case the customer asks for it again) or
 * copy it to share via another channel.
 */
function DocuSealLinkButton({ submissionId }: { submissionId: string }) {
  const url = `https://semneaza.primkron.ro/s/${submissionId}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="h-8">
          <PenLine className="h-3.5 w-3.5 mr-1.5" />
          Link semnare
          <ChevronDown className="h-3.5 w-3.5 ml-1" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}>
          <ExternalLink className="h-4 w-4 mr-2" />
          Deschide link semnare
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            navigator.clipboard.writeText(url);
            toast.success('Link copiat');
          }}
        >
          <Copy className="h-4 w-4 mr-2" />
          Copiază link
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
