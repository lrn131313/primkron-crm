import { Check, Download, Eye, FileEdit, FileSignature, FileText, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useContractFileSignedUrl } from '@/hooks/useContractFiles';
import type { Contract } from '@/hooks/useContracts';
import { cn, safeFormatDate } from '@/lib/utils';

interface ContractVersionsCardProps {
  contract: Contract;
  /** Triggers a scroll-to-editor when the user wants to keep editing the draft. */
  onEditDraft?: () => void;
}

/**
 * D-U7 Slice 2 — three-stage panel showing the contract's lifecycle:
 * Ciornă (always editable until status='generated'), Original generat
 * (rendered + sent at submit-to-docuseal time), and Semnat (combined
 * PDF Documenso returns on completion).
 *
 * Cards unlock progressively based on the contract's status:
 *   draft     → only Ciornă is "active"
 *   generated → Ciornă + Original (Original is the latest reproducible render)
 *   trimis    → Ciornă (read-only) + Original (sent)
 *   signed    → all three cards active
 */
export function ContractVersionsCard({ contract, onEditDraft }: ContractVersionsCardProps) {
  const status = contract.status ?? 'draft';
  const isGenerated = ['generated', 'trimis', 'signed', 'cancelled', 'reziliat'].includes(status);
  const isSent = ['trimis', 'signed', 'cancelled', 'reziliat'].includes(status);
  const isSigned = status === 'signed';

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="font-medium flex items-center gap-2">
          <FileText className="h-4 w-4 text-muted-foreground" />
          Versiuni document
        </h3>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <DraftCard contract={contract} onEditDraft={onEditDraft} />
        <OriginalCard contract={contract} unlocked={isGenerated} sent={isSent} />
        <SignedCard contract={contract} unlocked={isSigned} />
      </div>
    </div>
  );
}

// ── Card 1: Ciornă (the Tiptap editor below) ────────────────────────
function DraftCard({ contract, onEditDraft }: { contract: Contract; onEditDraft?: () => void }) {
  const isDraft = (contract.status ?? 'draft') === 'draft';

  return (
    <div
      className={cn(
        'rounded-lg border p-4 flex flex-col gap-3 transition-colors',
        isDraft ? 'border-primary/40 bg-primary/5' : 'border-border bg-muted/30'
      )}
    >
      <div className="flex items-center gap-2">
        <FileEdit className={cn('h-4 w-4', isDraft ? 'text-primary' : 'text-muted-foreground')} />
        <span className="text-sm font-medium">Ciornă</span>
        {!isDraft && (
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Lock className="h-3 w-3" />
            Înghețată
          </span>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        {isDraft
          ? 'Editează liber conținutul. Devine read-only după ce marchezi documentul ca generat.'
          : 'Conținutul a fost înghețat când documentul a fost marcat ca generat. Folosește versiunea „Original" mai jos.'}
      </p>

      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-muted-foreground">
          Modificat: {safeFormatDate(contract.updated_at, 'dd MMM yyyy, HH:mm') ?? '—'}
        </span>
        <Button
          type="button"
          size="sm"
          variant={isDraft ? 'default' : 'outline'}
          className="h-7 text-xs"
          onClick={onEditDraft}
        >
          <FileEdit className="h-3 w-3 mr-1" />
          {isDraft ? 'Editează' : 'Vezi'}
        </Button>
      </div>
    </div>
  );
}

// ── Card 2: Original generat ────────────────────────────────────────
function OriginalCard({
  contract,
  unlocked,
  sent,
}: {
  contract: Contract;
  unlocked: boolean;
  sent: boolean;
}) {
  const path = contract.original_pdf_path ?? null;
  const { data: signedUrl, isLoading } = useContractFileSignedUrl(unlocked ? path : null);

  // Display label: when status >= trimis we KNOW the original was uploaded;
  // when status === generated but original_pdf_path is null we just show
  // a "available after sending" hint.
  const hasFile = !!path && !!signedUrl;

  return (
    <div
      className={cn(
        'rounded-lg border p-4 flex flex-col gap-3 transition-colors',
        unlocked && hasFile ? 'border-border bg-card' : 'border-border bg-muted/30',
        !unlocked && 'opacity-60'
      )}
    >
      <div className="flex items-center gap-2">
        <FileText
          className={cn(
            'h-4 w-4',
            unlocked && hasFile ? 'text-foreground/80' : 'text-muted-foreground'
          )}
        />
        <span className="text-sm font-medium">Original generat</span>
        {sent && (
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
            <Check className="h-3 w-3" />
            Trimis
          </span>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        {!unlocked && 'Disponibil după marcarea ca generat.'}
        {unlocked && !hasFile && !sent && 'Va fi salvat la trimiterea pentru semnare.'}
        {unlocked && !hasFile && sent && 'PDF-ul nu este disponibil — re-trimite documentul.'}
        {unlocked && hasFile && 'Acesta e PDF-ul exact trimis cumpărătorului pentru semnare.'}
      </p>

      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-muted-foreground">
          Generat: {safeFormatDate(contract.docuseal_sent_at, 'dd MMM yyyy, HH:mm') ?? '—'}
        </span>
        {isLoading && unlocked && hasFile === false && path !== null ? (
          <Skeleton className="h-7 w-24" />
        ) : (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              disabled={!signedUrl}
              asChild={!!signedUrl}
            >
              {signedUrl ? (
                <a href={signedUrl} target="_blank" rel="noopener noreferrer">
                  <Eye className="h-3 w-3 mr-1" />
                  Vezi
                </a>
              ) : (
                <span>
                  <Eye className="h-3 w-3 mr-1" />
                  Vezi
                </span>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="default"
              className="h-7 text-xs"
              disabled={!signedUrl}
              asChild={!!signedUrl}
            >
              {signedUrl ? (
                <a
                  href={signedUrl}
                  download={`${contract.contract_number ?? contract.id}-original.pdf`}
                >
                  <Download className="h-3 w-3 mr-1" />
                  Descarcă
                </a>
              ) : (
                <span>
                  <Download className="h-3 w-3 mr-1" />
                  Descarcă
                </span>
              )}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Card 3: Semnat ──────────────────────────────────────────────────
function SignedCard({ contract, unlocked }: { contract: Contract; unlocked: boolean }) {
  const path = contract.signed_pdf_path ?? null;
  const { data: signedUrl, isLoading } = useContractFileSignedUrl(unlocked ? path : null);
  const hasFile = !!path && !!signedUrl;

  return (
    <div
      className={cn(
        'rounded-lg border p-4 flex flex-col gap-3 transition-colors',
        unlocked && hasFile
          ? 'border-emerald-500/40 bg-emerald-500/5 dark:border-emerald-400/30 dark:bg-emerald-400/5'
          : 'border-border bg-muted/30',
        !unlocked && 'opacity-60'
      )}
    >
      <div className="flex items-center gap-2">
        <FileSignature
          className={cn(
            'h-4 w-4',
            unlocked && hasFile ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground'
          )}
        />
        <span className="text-sm font-medium">Semnat electronic</span>
        {unlocked && hasFile && (
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
            <Check className="h-3 w-3" />
            Finalizat
          </span>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        {!unlocked && 'Disponibil după ce cumpărătorul semnează electronic.'}
        {unlocked && !hasFile && 'PDF-ul semnat se descarcă în maxim un minut după finalizare.'}
        {unlocked && hasFile && 'Document semnat de cumpărător, cu audit log Documenso anexat.'}
      </p>

      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-muted-foreground">
          Semnat: {safeFormatDate(contract.signed_date, 'dd MMM yyyy') ?? '—'}
        </span>
        {isLoading && unlocked && hasFile === false && path !== null ? (
          <Skeleton className="h-7 w-24" />
        ) : (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              disabled={!signedUrl}
              asChild={!!signedUrl}
            >
              {signedUrl ? (
                <a href={signedUrl} target="_blank" rel="noopener noreferrer">
                  <Eye className="h-3 w-3 mr-1" />
                  Vezi
                </a>
              ) : (
                <span>
                  <Eye className="h-3 w-3 mr-1" />
                  Vezi
                </span>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="default"
              className="h-7 text-xs"
              disabled={!signedUrl}
              asChild={!!signedUrl}
            >
              {signedUrl ? (
                <a
                  href={signedUrl}
                  download={`${contract.contract_number ?? contract.id}-semnat.pdf`}
                >
                  <Download className="h-3 w-3 mr-1" />
                  Descarcă
                </a>
              ) : (
                <span>
                  <Download className="h-3 w-3 mr-1" />
                  Descarcă
                </span>
              )}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
