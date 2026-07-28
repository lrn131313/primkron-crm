import { Link2Off, Loader2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { ContractTypeBadge } from '@/components/contracts/ContractTypeBadge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { type OrfanPropus, useAnexeDeLegat, useLeagaAnexe } from '@/hooks/useAnnexLinking';
import type { Contract } from '@/hooks/useContracts';
import type { MotivDeIntrebat } from '@/lib/contracts/annexMatching';

/** De ce o anexă nu se bifează singură. Textul apare sub rândul ei. */
const MOTIV_TEXT: Record<MotivDeIntrebat, string> = {
  mai_multi_candidati: 'Clientul are și alte contracte cadru care s-ar potrivi — alege tu.',
  loc_ocupat: 'Contractul are deja o anexă de acest tip.',
  alt_orfan_acelasi_tip: 'Există încă o anexă de același tip fără contract — locul e unul singur.',
  nu_e_ciorna: 'Documentul e deja generat: numărul contractului e fixat pe hârtie.',
};

/**
 * „Anexe fără contract cadru" — panoul de pe fișa unui contract cadru.
 *
 * Ăsta e răspunsul la partea grea a cerinței: „dacă adaugi contractele după,
 * sau generezi doar o anexă, apoi contract, apoi altă anexă, să se
 * sincronizeze și link-eze automat".
 *
 * Lista nu se calculează la crearea contractului, ci LA FIECARE DESCHIDERE a
 * ecranului. Diferența contează: un contract cadru poate apărea fără ca cineva
 * să fie la ecran (aplicația îl creează singură când o vânzare e câștigată).
 * Dacă legarea ar fi fost un eveniment, momentul acela ar fi fost ratat pentru
 * totdeauna. Ca întrebare pusă din nou de fiecare dată, nu există „prea
 * târziu".
 *
 * Bifate din start sunt doar anexele pentru care răspunsul e fără dubiu.
 * Restul apar nebifate, cu motivul scris — o bifă pornită pe care agentul o
 * confirmă din reflex arată exact ca o decizie luată în cunoștință de cauză.
 */
export function UnlinkedAnnexesPanel({ contract }: { contract: Contract }) {
  const { data: propuse = [], isLoading } = useAnexeDeLegat(contract);
  const leaga = useLeagaAnexe();
  const [dezbifate, setDezbifate] = useState<Set<string>>(new Set());
  const [bifateManual, setBifateManual] = useState<Set<string>>(new Set());

  /**
   * Bifa unui rând. Două seturi, nu unul: cele „sigure" pornesc bifate și se
   * pot SCOATE, cele nesigure pornesc goale și se pot ADĂUGA. Un singur set de
   * „bifate" ar fi trebuit inițializat din date, deci s-ar fi rupt de fiecare
   * dată când lista se reîmprospătează în spate.
   */
  const esteBifat = useCallback(
    (o: OrfanPropus) => (o.sigur ? !dezbifate.has(o.anexa.id) : bifateManual.has(o.anexa.id)),
    [dezbifate, bifateManual]
  );

  const alese = useMemo(
    () => propuse.filter(esteBifat).map((o) => o.anexa.id),
    [propuse, esteBifat]
  );

  if (isLoading || propuse.length === 0) return null;

  const comuta = (o: OrfanPropus) => {
    if (o.sigur) {
      setDezbifate((s) => {
        const nou = new Set(s);
        if (nou.has(o.anexa.id)) nou.delete(o.anexa.id);
        else nou.add(o.anexa.id);
        return nou;
      });
      return;
    }
    setBifateManual((s) => {
      const nou = new Set(s);
      if (nou.has(o.anexa.id)) nou.delete(o.anexa.id);
      else nou.add(o.anexa.id);
      return nou;
    });
  };

  return (
    <div className="py-5 px-3.5 last:pb-0 border-b border-border last:border-b-0">
      <div className="flex items-center gap-1.5 py-1">
        <Link2Off className="h-3.5 w-3.5 text-primary shrink-0" />
        <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
          Anexe fără contract ({propuse.length})
        </span>
      </div>
      <p className="mt-1 px-2 text-xs text-muted-foreground">
        Clientul are documente care ar putea aparține acestui contract. Bifate sunt cele fără dubiu.
      </p>

      <div className="mt-2 space-y-1.5 px-2">
        {propuse.map((o) => (
          <label
            key={o.anexa.id}
            className="flex cursor-pointer items-start gap-3 rounded-md border border-border bg-card px-3 py-2 transition-colors hover:bg-muted/50"
          >
            <Checkbox
              checked={esteBifat(o)}
              onCheckedChange={() => comuta(o)}
              className="mt-0.5"
              aria-label={`Leagă ${o.anexa.contract_number}`}
            />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-medium">{o.anexa.contract_number}</span>
                <ContractTypeBadge type={o.anexa.document_type} />
              </span>
              {!o.sigur && o.motiv && (
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {MOTIV_TEXT[o.motiv]}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>

      <div className="mt-3 px-2">
        <Button
          size="sm"
          className="h-8"
          disabled={alese.length === 0 || leaga.isPending}
          onClick={() => leaga.mutate({ anexaIds: alese, parinteId: contract.id })}
        >
          {leaga.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {alese.length <= 1 ? 'Leagă de acest contract' : `Leagă ${alese.length} documente`}
        </Button>
      </div>
    </div>
  );
}
