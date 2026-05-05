import type { Editor } from '@tiptap/react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChevronDown,
  FileSignature,
  Loader2,
  Mail,
  MessageCircle,
  Send,
  XCircle,
} from 'lucide-react';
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
import { DatePicker } from '@/components/ui/date-picker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { useUpdateContract, useUpdateContractBody } from '@/hooks/useContractMutations';
import type { Contract } from '@/hooks/useContracts';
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
  const updateContract = useUpdateContract();
  const updateBody = useUpdateContractBody();
  const variables = useDocumentVariables();

  const [showGenerateConfirm, setShowGenerateConfirm] = useState(false);
  const [showSignedDialog, setShowSignedDialog] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [cancelKind, setCancelKind] = useState<'cancelled' | 'reziliat'>('cancelled');

  const [signedDate, setSignedDate] = useState<string>(todayISO());

  const busy = updateContract.isPending || updateBody.isPending;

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
      await updateContract.mutateAsync({ id: contract.id, status: 'generated' });
      toast.success('Document generat — chip-urile au fost fixate');
      setShowGenerateConfirm(false);
    } catch {
      // mutations toast on their own
    }
  }

  async function handleSend(channel: 'email' | 'whatsapp' | 'manual') {
    // Open the external app first; if the agent cancels the share they
    // can still flip status manually. The status update fires regardless
    // because the doc was sent (the channel is just a hint logged in
    // activity_log). Slice 8 will replace this with DocuSeal envelope
    // creation + webhook reconciliation.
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
    } else if (channel === 'whatsapp' && contract.customer?.phone) {
      const phone = contract.customer.phone.replace(/\D/g, '');
      const text = encodeURIComponent(
        `Bună ziua, vă transmit contractul ${contract.contract_number}.`
      );
      window.open(`https://wa.me/${phone}?text=${text}`, '_blank', 'noopener,noreferrer');
    }

    try {
      await updateContract.mutateAsync({ id: contract.id, status: 'trimis' });
      toast.success(
        channel === 'manual'
          ? 'Document marcat ca trimis'
          : 'Document marcat ca trimis (verifică fereastra deschisă)'
      );
    } catch {
      // mutation toasts on its own
    }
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
      });
      setShowSignedDialog(false);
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
            <FileSignature className="h-3.5 w-3.5 mr-1.5" />
            Marchează generat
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
                Email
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
