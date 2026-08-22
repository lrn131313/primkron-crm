import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { FILTRU_ACORD_STINS, TIP_ACORD_TEST_DRIVE } from '@/lib/contracts/acordTestDrive';

/** Acordul viu de pe o programare, redus la ce trebuie ca să-l arăţi şi să-l deschizi. */
export interface AcordulProgramarii {
  id: string;
  contract_number: string;
  status: string;
}

/**
 * Acordul de test drive VIU al programării — dacă există (2026-08-22).
 *
 * ## De ce există
 *
 * Ownerul: *„Trebuie să te notifice că există un acord test drive deja şi acela
 * trebuie reziliat/anulat pentru a putea genera altul."* Ca să notifici, trebuie
 * întâi să ştii — iar până acum fişa programării n-avea de unde: cele două nu
 * erau legate în niciun fel (33 de programări, 49 de acorduri, ZERO legături).
 *
 * ## Ce înseamnă „viu"
 *
 * Filtrul e OGLINDA predicatului din `uq_un_acord_viu_pe_test_drive`: nu şters
 * şi nu într-o stare stinsă (`anulat` / `reziliat`). Dacă cele două se despart,
 * ecranul spune „ai deja acord" pentru o hârtie pe care baza o consideră
 * plecată — şi omul rămâne blocat fără motiv. Proba de potrivire:
 * `src/lib/contracts/__tests__/acordTestDrive.test.ts`.
 *
 * `.limit(1).maybeSingle()` e în siguranţă fiindcă indexul unic garantează cel
 * mult un rând viu; `LIMIT 1` doar face garanţia vizibilă în cod.
 */
export function useAcordulTestDrive(testDriveId: string | undefined) {
  return useQuery({
    queryKey: ['acord-test-drive', testDriveId],
    enabled: Boolean(testDriveId),
    staleTime: 30_000,
    queryFn: async (): Promise<AcordulProgramarii | null> => {
      const { data, error } = await supabase
        .from('contracts')
        .select('id, contract_number, status')
        .eq('test_drive_id', testDriveId as string)
        .eq('document_type', TIP_ACORD_TEST_DRIVE)
        .is('deleted_at', null)
        .not('status', 'in', FILTRU_ACORD_STINS)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
  });
}
