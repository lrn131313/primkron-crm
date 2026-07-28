import { Link2, Link2Off, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AnnexParentPickerDialog } from '@/components/contracts/linking/AnnexParentPickerDialog';
import { Button } from '@/components/ui/button';
import { useLeagaAnexe } from '@/hooks/useAnnexLinking';
import { useAuth } from '@/hooks/useAuth';
import { type Contract, fetchCandidatiParinte, getContractTypeInfo } from '@/hooks/useContracts';
import { type CandidatEvaluat, potriveste } from '@/lib/contracts/annexMatching';
import { isAnnexType } from '@/lib/documentTypeGroups';

/**
 * Legătura, văzută DE PE anexă: se poate pune, schimba sau desface.
 *
 * Panoul de pe contract rezolvă direcția „contractul a apărut după anexă".
 * Rândul ăsta rezolvă restul: o anexă lăsată dinadins fără contract căreia i se
 * găsește ulterior locul, sau una legată greșit care trebuie mutată. Fără el,
 * legarea ar fi rămas o decizie luată o singură dată — exact problema de la
 * care am plecat.
 *
 * Apare doar pe anexe (`anexa_spec`, `gdpr`, `pvr`) — celelalte tipuri n-au
 * contract-părinte.
 */
export function AnnexParentRow({ contract }: { contract: Contract }) {
  const { profile } = useAuth();
  const leaga = useLeagaAnexe();
  const [candidati, setCandidati] = useState<CandidatEvaluat[] | null>(null);
  const [seIncarca, setSeIncarca] = useState(false);

  if (!isAnnexType(contract.document_type)) return null;

  const areParinte = !!contract.parent_contract_id;

  const deschideSelectorul = async () => {
    if (!profile?.dealership_id || !contract.customer_id) return;
    setSeIncarca(true);
    try {
      const toti = await fetchCandidatiParinte({
        dealershipId: profile.dealership_id,
        customerId: contract.customer_id,
      });
      const potrivire = potriveste(
        {
          document_type: contract.document_type,
          customer_id: contract.customer_id,
          car_id: contract.car_id ?? null,
          cereMasina: getContractTypeInfo(contract.document_type).requiresCar,
        },
        toti
      );
      if (potrivire.toti.length === 0) {
        // Nu deschidem un dialog gol — spunem de ce nu e nimic de ales.
        toast.info(
          'Clientul nu are niciun contract cadru activ pentru această mașină. Creează-l întâi.'
        );
        return;
      }
      // Contractul de care e legată ACUM apare în listă marcat „loc ocupat"
      // (chiar el ocupă locul). E corect să-l vadă: îi arată de unde pleacă.
      setCandidati(potrivire.toti);
    } finally {
      setSeIncarca(false);
    }
  };

  return (
    <div className="py-5 px-3.5 last:pb-0 border-b border-border last:border-b-0">
      <div className="flex flex-wrap items-center gap-2 px-2">
        <Button
          variant="outline"
          size="sm"
          className="h-8"
          disabled={seIncarca || leaga.isPending}
          onClick={() => void deschideSelectorul()}
        >
          {seIncarca ? (
            <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
          ) : (
            <Link2 className="mr-2 h-3.5 w-3.5" />
          )}
          {areParinte ? 'Schimbă contractul' : 'Leagă de un contract'}
        </Button>
        {areParinte && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-muted-foreground"
            disabled={leaga.isPending}
            onClick={() => leaga.mutate({ anexaIds: [contract.id], parinteId: null })}
          >
            <Link2Off className="mr-2 h-3.5 w-3.5" />
            Desfă legătura
          </Button>
        )}
      </div>

      {candidati && (
        <AnnexParentPickerDialog
          open
          documentType={contract.document_type}
          candidati={candidati}
          isPending={leaga.isPending}
          descriere={
            areParinte
              ? 'Alege contractul la care se atașează documentul. Cel de acum apare marcat — locul lui e ocupat chiar de acest document.'
              : 'Alege contractul la care se atașează documentul.'
          }
          onConfirm={(parinteId) => {
            leaga.mutate({ anexaIds: [contract.id], parinteId });
            setCandidati(null);
          }}
          onFaraParinte={() => {
            leaga.mutate({ anexaIds: [contract.id], parinteId: null });
            setCandidati(null);
          }}
          onCancel={() => setCandidati(null)}
        />
      )}
    </div>
  );
}
