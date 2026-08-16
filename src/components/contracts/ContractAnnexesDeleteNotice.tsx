import { ExternalLink } from 'lucide-react';
import { type ContractAnnexSummary, getContractTypeInfo } from '@/hooks/useContracts';

interface ContractAnnexesDeleteNoticeProps {
  annexes: ContractAnnexSummary[];
}

/**
 * 🟥 Textul de aici s-a INVERSAT pe 17 aug 2026, pentru că s-a inversat şi ce
 * face baza.
 *
 * Înainte: legătura părinte→anexă era `ON DELETE SET NULL`, documentul se
 * arunca la coş, iar anexele „supravieţuiau ca documente de sine stătătoare".
 *
 * Măsurat: ştergerea ADEVĂRATĂ a documentului **pica** exact din cauza asta —
 * anexa rămânea fără părinte, iar o regulă din bază
 * (`contracts_anexa_cere_parinte`) spune că o anexă TREBUIE să aibă părinte.
 * Adică baza însăşi spunea că o anexă orfană nu e un document valid.
 *
 * Deci legătura a trecut pe CASCADE: anexa e o bucată din contract („Anexa 2 la
 * contractul X"), şi pleacă odată cu el. Cutia roşie, nu chihlimbarul: astea se
 * ŞTERG, nu rămân.
 */
export function ContractAnnexesDeleteNotice({ annexes }: ContractAnnexesDeleteNoticeProps) {
  if (annexes.length === 0) return null;

  return (
    <div className="space-y-1.5 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-left">
      <p className="text-sm font-semibold text-foreground">Anexele lui pleacă odată cu el:</p>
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
        O anexă e o bucată din contract și nu poate exista fără el, așa că se șterge odată cu el.
      </p>
    </div>
  );
}
