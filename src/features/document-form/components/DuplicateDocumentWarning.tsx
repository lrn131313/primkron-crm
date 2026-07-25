import { AlertTriangle, ExternalLink } from 'lucide-react';
import { ContractStatusBadge } from '@/components/contracts/ContractStatusBadge';
import type { DuplicateGuardResult } from '@/features/document-form/hooks/useDuplicateDocumentGuard';
import { getContractTypeInfo } from '@/hooks/useContracts';

interface DuplicateDocumentWarningProps {
  result: DuplicateGuardResult;
  documentType: string;
}

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('ro-RO', { day: '2-digit', month: 'short', year: 'numeric' });

/**
 * Notice shown in the Părți step when the selected client + car already have
 * an active document of the same type (2026-07-25).
 *
 * Amber = warning only: a revised offer for the same prospect is legitimate, so
 * the dealer sees what exists, gets a link, and may continue (user decision:
 * „Avertizare + link", not a hard block). Red = the existing document is
 * already SIGNED — creation stops, because re-offering something the client
 * signed is a data-integrity problem. Cancelling is deliberately NOT offered
 * inline: the document page owns that flow (confirm dialog for draft/generated/
 * trimis, `CancelContractDialog` with impact preview + opt-in cascade for
 * signed) and a second path would duplicate it.
 *
 * Styling follows the amber-notice convention of `ContractAnnexesDeleteNotice`.
 */
export function DuplicateDocumentWarning({ result, documentType }: DuplicateDocumentWarningProps) {
  const { duplicates, total, blocking, policy, isLoading } = result;

  // Stay invisible until the check settles, so the banner never flashes in.
  if (isLoading || !policy || duplicates.length === 0) return null;

  const typeLabel = getContractTypeInfo(documentType).label;
  const scopeSuffix =
    policy.scope === 'car' ? 'pentru această mașină' : 'pentru acest client și această mașină';
  // `total` is the real count; the list itself is capped, so anything beyond it
  // is summarised below instead of silently dropped.
  const count = Math.max(total, duplicates.length);
  const hidden = count - duplicates.length;

  return (
    <div
      className={
        blocking
          ? 'space-y-1.5 rounded-md border border-destructive/50 bg-destructive/10 p-3'
          : 'space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3'
      }
    >
      <p className="flex items-start gap-2 text-sm font-semibold text-foreground">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          {blocking
            ? `Există deja un document semnat de acest tip ${scopeSuffix}:`
            : `Există deja ${count === 1 ? 'un document activ' : `${count} documente active`} de acest tip ${scopeSuffix}:`}
        </span>
      </p>
      <ul className="space-y-1 text-sm">
        {duplicates.map((doc) => (
          <li key={doc.id} className="flex flex-wrap items-center gap-2">
            <a
              href={`/documente/${doc.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-foreground hover:text-primary hover:underline underline-offset-2"
            >
              <span>
                {typeLabel} — {doc.contract_number}
              </span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
            <ContractStatusBadge status={doc.status} />
            <span className="text-xs text-muted-foreground">{formatDay(doc.created_at)}</span>
          </li>
        ))}
        {hidden > 0 && (
          <li className="text-xs text-muted-foreground">
            …și {hidden === 1 ? 'încă unul mai vechi' : `încă ${hidden} mai vechi`}.
          </li>
        )}
      </ul>
      <p className="pt-1 text-xs text-muted-foreground">
        {blocking
          ? 'Nu poți crea un document nou până când cel semnat nu este anulat. Deschide-l, anulează-l, apoi revino aici.'
          : 'Poți continua — o versiune revizuită este normală. Verifică totuși linkurile de mai sus ca să nu dublezi din greșeală.'}
      </p>
    </div>
  );
}
