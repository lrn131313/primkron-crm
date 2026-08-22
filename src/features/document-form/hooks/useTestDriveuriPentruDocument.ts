import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { STARI_CU_DREPT_DE_ACORD } from '@/features/test-drives/lib/testDriveStateMachine';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { FILTRU_ACORD_STINS, TIP_ACORD_TEST_DRIVE } from '@/lib/contracts/acordTestDrive';
import { queryKeys } from '@/lib/queryKeys';

/** O programare de test drive, redusă la ce trebuie ca s-o alegi şi să tipăreşti acordul din ea. */
export interface TestDrivePentruDocument {
  id: string;
  customer_id: string;
  car_id: string | null;
  test_drive_date: string | null;
  test_drive_route: string | null;
  test_drive_duration: number | null;
  test_drive_km_start: number | null;
  test_drive_km_end: number | null;
  eticheta: string;
  /** „Programat", „Finalizat" — se arată pe rând. */
  stare: string;
  /**
   * Acordul VIU de pe programare, dacă există.
   *
   * Ownerul, 22 aug 2026: *„Trebuie să te notifice că există un acord test
   * drive deja şi acela trebuie reziliat/anulat pentru a putea genera altul."*
   * De asta rândul nu se ascunde — se arată, blocat, cu numărul hârtiei pe el.
   * O programare care lipseşte din listă fără explicaţie e o uşă zidită.
   */
  acord: { id: string; contract_number: string } | null;
  /**
   * Mașina programării a fost ȘTEARSĂ (ştergere moale — rândul rămâne, marcat).
   *
   * Acordul cere mașină (`CONTRACT_TYPES` → `test_drive.requiresCar`), deci
   * fără ea hârtia n-are ce tipări. Rândul rămâne în listă, blocat, cu motivul
   * scris — regula de proiect: rândurile vechi nu se ascund şi nu se prefac
   * întregi, se arată ca incomplete.
   */
  masinaLipsa: boolean;
}

/** De ce nu se poate alege rândul ăsta. `null` = se poate. */
export function motivulBlocarii(td: TestDrivePentruDocument): string | null {
  if (td.acord) return `Are deja acordul ${td.acord.contract_number} — reziliază-l sau anulează-l.`;
  if (td.masinaLipsa) return 'Mașina programării a fost ștearsă — acordul nu poate fi tipărit.';
  return null;
}

/**
 * Programările de test drive din care se poate naşte un acord (2026-08-22).
 *
 * ## De ce există
 *
 * Până acum acordul se făcea din client + mașină, tastate separat, iar
 * programarea din evidenţă nu ştia nimic despre hârtie. Rezultatul: 33 de
 * programări în bază şi 49 de acorduri, ZERO legături între ele — nu puteai
 * spune care hârtie e a cărei plimbări.
 *
 * Ownerul: *„nu poţi genera acord test drive fără să ai intrare de test drive"*.
 * Deci aici NU e o scurtătură ca la vânzări (`useVanzariPentruDocument`) —
 * e o POARTĂ. Fără programare aleasă, formularul nu trece; iar dacă cineva
 * ocoleşte formularul, îl opreşte baza (`contracts_acordul_nou_are_programare`).
 *
 * ## Ce apare în listă
 *
 * Programările în stările care POT primi acord (`STARI_CU_DREPT_DE_ACORD` —
 * lista permiselor, nu a interzişilor). Cele care au deja un acord viu, sau a
 * căror mașină a fost ştearsă, rămân în listă dar blocate, cu motivul scris —
 * vezi `motivulBlocarii`.
 *
 * ## De ce două interogări şi nu un join
 *
 * Legătura `contracts.test_drive_id` merge de la hârtie spre programare, deci
 * un join încorporat în PostgREST ar trebui numit pe relaţia inversă — sursă
 * cunoscută de surprize (acelaşi motiv ca la `fetchCandidatiParinte`).
 * Numerele sunt mici (33 de programări în toată baza), deci al doilea drum nu
 * costă nimic.
 */
export function useTestDriveuriPentruDocument(enabled = true) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: [...queryKeys.testDrives, 'pentru-document', dealershipId],
    enabled: enabled && Boolean(dealershipId),
    staleTime: 30_000,
    queryFn: async (): Promise<TestDrivePentruDocument[]> => {
      const { data, error } = await supabase
        .from('test_drives')
        .select(
          `id, customer_id, car_id, test_drive_date, test_drive_route, test_drive_duration,
           test_drive_km_start, test_drive_km_end, status,
           customer:customers!customer_id(first_name, last_name, company_name),
           car:cars!car_id(make, model, year, deleted_at)`
        )
        .eq('dealership_id', dealershipId as string)
        .in('status', STARI_CU_DREPT_DE_ACORD as string[])
        .order('test_drive_date', { ascending: false })
        .limit(200);

      if (error) throw error;
      const randuri = data ?? [];
      if (randuri.length === 0) return [];

      /* Acordurile VII de pe programările astea. Filtrul oglindeşte predicatul
         indexului `uq_un_acord_viu_pe_test_drive` — dacă cele două se despart,
         ecranul arată liber un loc pe care baza îl refuză. */
      const { data: acorduri, error: eroareAcorduri } = await supabase
        .from('contracts')
        .select('id, contract_number, test_drive_id')
        .eq('dealership_id', dealershipId as string)
        .eq('document_type', TIP_ACORD_TEST_DRIVE)
        .in(
          'test_drive_id',
          randuri.map((r) => r.id)
        )
        .is('deleted_at', null)
        .not('status', 'in', FILTRU_ACORD_STINS);
      if (eroareAcorduri) throw eroareAcorduri;

      const acordPe = new Map<string, { id: string; contract_number: string }>();
      for (const a of acorduri ?? []) {
        if (a.test_drive_id)
          acordPe.set(a.test_drive_id, { id: a.id, contract_number: a.contract_number });
      }

      return randuri.map((rand) => {
        const client = rand.customer as {
          first_name: string | null;
          last_name: string | null;
          company_name: string | null;
        } | null;
        const masina = rand.car as {
          make: string | null;
          model: string | null;
          year: number | null;
          deleted_at: string | null;
        } | null;

        const masinaLipsa = !rand.car_id || Boolean(masina?.deleted_at);

        const numeClient =
          client?.company_name ||
          `${client?.first_name || ''} ${client?.last_name || ''}`.trim() ||
          'Client fără nume';
        const numeMasina = !masina
          ? 'fără mașină'
          : `${masina.make || ''} ${masina.model || ''}`.trim() +
            (masina.year ? ` (${masina.year})` : '');
        const cand = rand.test_drive_date
          ? format(new Date(rand.test_drive_date), 'dd MMM yyyy, HH:mm', { locale: ro })
          : 'fără dată';

        return {
          id: rand.id,
          customer_id: rand.customer_id,
          // O mașină ştearsă nu se pune în formular: caseta ar arăta „Selectează
          // mașina" deşi are o valoare, iar hârtia n-ar avea ce tipări.
          car_id: masinaLipsa ? null : rand.car_id,
          test_drive_date: rand.test_drive_date,
          test_drive_route: rand.test_drive_route,
          test_drive_duration: rand.test_drive_duration,
          test_drive_km_start: rand.test_drive_km_start,
          test_drive_km_end: rand.test_drive_km_end,
          eticheta: `${cand} · ${numeClient} — ${numeMasina}`,
          stare: rand.status === 'completed' ? 'Finalizat' : 'Programat',
          acord: acordPe.get(rand.id) ?? null,
          masinaLipsa,
        };
      });
    },
  });
}
