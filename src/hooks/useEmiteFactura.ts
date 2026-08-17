import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Atribuie factura numărul legal din seria fiscală.
 *
 * Momentul contează: numărul se dă la EMITERE, nu la crearea ciornei. O ciornă
 * abandonată nu are voie să consume un număr, fiindcă legea cere o secvență
 * fără goluri și un gol nu se poate explica retroactiv.
 *
 * Toată logica stă în RPC-ul `emite_factura` — incrementul atomic al seriei,
 * refuzul proformei, refuzul reemiterii, izolarea între dealeri. Hook-ul nu
 * repetă niciuna dintre reguli: le-ar putea contrazice.
 *
 * Tot atunci se îngheață și CURSUL. Postgres n-are flux de curs valutar, deci
 * cifra vine de la client (`useBnrRateLaData(issue_date)`), dar verificarea stă
 * în bază: o factură în valută nu primește număr fără curs. Odată scris, un
 * trigger îl face de necitit pentru scriere — un act fiscal trebuie să poată fi
 * refăcut peste ani cu aceleași cifre.
 */
export function useEmiteFactura() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoiceId,
      seriesId,
      exchangeRate,
    }: {
      invoiceId: string;
      seriesId?: string;
      /** Cursul BNR din DATA FACTURII. Obligatoriu pentru facturile în valută. */
      exchangeRate?: number | null;
    }) => {
      const { data, error } = await supabase.rpc('emite_factura', {
        p_invoice_id: invoiceId,
        // `undefined` ar fi omis cheia; RPC-ul are `default null`, dar trimitem
        // explicit ca semnătura apelului să nu depindă de serializare.
        p_series_id: seriesId ?? null,
        p_exchange_rate: exchangeRate ?? null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (numar, { invoiceId }) => {
      // Cheia SINGULARĂ e cea citită de pagina de detaliu. Fără ea, ecranul
      // rămâne pe `DRAFT-…` sub un mesaj de succes — exact bug-ul prins la
      // schimbarea cotei de TVA.
      queryClient.invalidateQueries({ queryKey: ['invoice', invoiceId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: ['invoices-by-customer'] });
      // Contorul seriei s-a mutat.
      queryClient.invalidateQueries({ queryKey: ['invoice-series'] });
      toast.success(`Factura a primit numărul ${numar}`);
    },
    onError: (error: Error) => {
      // Mesajele din RPC sunt scrise ca să fie citite de dealer („Adaugă o
      // serie în Setări → …"), deci se arată ca atare, nu înlocuite cu un
      // „a apărut o eroare" care ascunde tocmai instrucțiunea.
      aratEroarea(error, 'Emiterea facturii a eșuat');
    },
  });
}
