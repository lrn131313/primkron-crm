import { ExternalLink } from 'lucide-react';
import { type ContractAnnexSummary, getContractTypeInfo } from '@/hooks/useContracts';

interface ContractAnnexesDeleteNoticeProps {
  annexes: ContractAnnexSummary[];
}

/**
 * Task 17 / delete-impact convention — amber notice for retention-kept rows.
 * The parent→annex FK is ON DELETE SET NULL, so deleting the parent does NOT
 * delete the annexes: they survive as standalone documents. The dialog must
 * SAY that explicitly (spec §2, review I11). Shared by the detail-page and
 * index delete dialogs.
 */
export function ContractAnnexesDeleteNotice({ annexes }: ContractAnnexesDeleteNoticeProps) {
  if (annexes.length === 0) return null;

  return (
    <div className="space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-left">
      <p className="text-sm font-semibold text-foreground">Anexe legate care devin independente:</p>
      <ul className="space-y-1 text-sm">
        {annexes.map((annex) => (
          <li key={annex.id} className="flex items-start gap-2">
            <span
              className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-foreground"
              aria-hidden="true"
            />
            <a
              href={`/documente/${annex.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-foreground hover:text-primary hover:underline underline-offset-2"
            >
              <span>
                {getContractTypeInfo(annex.document_type).label} — {annex.contract_number}
              </span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
      <p className="pt-1 text-xs text-muted-foreground">
        Anexele nu vor fi șterse — rămân documente de sine stătătoare, fără legătura cu contractul
        cadru.
      </p>
    </div>
  );
}
