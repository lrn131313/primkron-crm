/**
 * Ce contract cadru i se potrivește unei anexe — și când avem voie să decidem
 * singuri.
 *
 * # Problema, pe scurt
 *
 * O anexă („Anexa 1", acordul GDPR, procesul-verbal de predare) e o hârtie
 * care atârnă de un contract cadru. Până acum legătura se făcea o singură
 * dată, în milisecunda în care agentul apăsa „Salvează": dacă în clipa aia
 * contractul nu exista, anexa rămânea fără părinte PENTRU TOTDEAUNA — nu
 * exista niciun buton, nicăieri, care s-o lege mai târziu.
 *
 * # De ce o funcție separată, fără bază de date
 *
 * Aceeași regulă trebuie folosită în trei locuri: la crearea unei anexe, la
 * crearea unui contract (care își caută anexele rămase singure), și în
 * selectorul manual. O regulă scrisă de trei ori divergează — s-a întâmplat
 * deja de mai multe ori în proiectul ăsta cu liste de câmpuri copiate. Aici e
 * o funcție pură: primește candidații, întoarce verdictul, nu vorbește cu
 * nimeni. Se poate acoperi complet cu teste, inclusiv cazurile care în viața
 * reală apar o dată pe an.
 *
 * # Regula, în cuvinte
 *
 * Legăm singuri DOAR când răspunsul e unic. Dacă sunt doi candidați, întrebăm.
 * Niciodată „ia-l pe cel mai recent": măsurat pe baza reală, un client are 37
 * de contracte cadru pe aceeași mașină, toate ciorne, câte unul pe zi — iar
 * două dintre ele sunt create în ACEEAȘI zi. „Cel mai recent" e acolo o
 * monedă aruncată, și moneda s-ar tipări pe un act.
 *
 * # Locul ocupat: se MARCHEAZĂ, nu se ascunde
 *
 * Un contract care are deja o anexă de tipul cerut rămâne în listă, marcat.
 * Tentația e să-l scoatem — și atunci lista iese goală și ecranul spune
 * „clientul n-are contract cadru", ceea ce e o minciună, cu un buton care
 * fabrică un al doilea contract. Măsurat: 48 din 72 de contracte cadru vii au
 * deja Anexa 1. Scoaterea lor ar fi transformat cazul normal în minciună.
 */

/** Un contract cadru care ar putea fi părintele unei anexe. */
export interface CandidatParinte {
  id: string;
  contract_number: string | null;
  customer_id: string | null;
  car_id: string | null;
  status: string;
  created_at: string;
  /**
   * Tipurile de anexă care ocupă deja un loc pe acest contract. Un contract
   * poate avea o singură anexă de fiecare tip — impus de indexul unic
   * `contracts_parent_annex_uniq`, nu doar de convenție.
   */
  tipuriOcupate: string[];
}

/** Anexa pentru care căutăm părintele. */
export interface AnexaDePotrivit {
  document_type: string;
  customer_id: string | null;
  car_id: string | null;
  /**
   * Tipul cere mașină? Acordul GDPR nu — e o hârtie despre CLIENT, semnată o
   * dată, indiferent câte mașini cumpără. De aceea la GDPR nu comparăm
   * mașina, ceea ce înseamnă că un client cu două mașini are doi candidați și
   * intră pe drumul „întreabă", nu pe cel automat.
   */
  cereMasina: boolean;
}

/** De ce un candidat nu poate primi anexa acum. */
export type MotivNeeligibil = 'loc_ocupat';

export interface CandidatEvaluat {
  parinte: CandidatParinte;
  eligibil: boolean;
  motiv?: MotivNeeligibil;
}

/**
 * Verdictul potrivirii.
 *
 * `toti` e mereu lista completă, ordonată pentru afișare — inclusiv candidații
 * neeligibili, ca ecranul să poată spune „contractul CC-… are deja Anexa 1"
 * în loc să pretindă că nu există niciun contract.
 */
export type Potrivire =
  | { fel: 'unic'; ales: CandidatParinte; toti: CandidatEvaluat[] }
  | { fel: 'mai_multi'; toti: CandidatEvaluat[] }
  | { fel: 'toate_ocupate'; toti: CandidatEvaluat[] }
  | { fel: 'niciunul'; toti: CandidatEvaluat[] };

/**
 * Ordinea de AFIȘARE. Nu decide nimic — decizia e „unul sau mai mulți".
 * Ordine totală (se termină cu `id`), ca doi agenți să vadă exact aceeași
 * listă și un test să nu depindă de ordinea din baza de date.
 */
function ordoneaza(a: CandidatEvaluat, b: CandidatEvaluat): number {
  if (a.eligibil !== b.eligibil) return a.eligibil ? -1 : 1;
  if (a.parinte.created_at !== b.parinte.created_at) {
    return a.parinte.created_at < b.parinte.created_at ? 1 : -1;
  }
  const na = a.parinte.contract_number ?? '';
  const nb = b.parinte.contract_number ?? '';
  if (na !== nb) return na < nb ? 1 : -1;
  return a.parinte.id < b.parinte.id ? 1 : -1;
}

/**
 * Candidații care se potrivesc pe CLIENT (și pe mașină, când tipul o cere).
 *
 * Filtrele de dealer, de tip `cvc_cadru`, de „viu" și de „neanulat" se fac în
 * interogare — le repetăm aici doar pe cele pe care le putem verifica din
 * datele primite, ca o interogare scrisă greșit să nu poată strecura un
 * candidat nepotrivit. Restul le impune garda din bază
 * (`_contracts_valideaza_fk_proprietate`), care refuză scrierea oricum.
 */
function seRefera(anexa: AnexaDePotrivit, parinte: CandidatParinte): boolean {
  if (!anexa.customer_id || parinte.customer_id !== anexa.customer_id) return false;
  // Mașina se compară doar dacă tipul o cere ȘI anexa chiar are una. O anexă
  // fără mașină completată nu se poate potrivi pe mașină; rămâne pe client.
  if (anexa.cereMasina && anexa.car_id) {
    return parinte.car_id === anexa.car_id;
  }
  return true;
}

export function potriveste(anexa: AnexaDePotrivit, candidati: CandidatParinte[]): Potrivire {
  const toti = candidati
    .filter((p) => seRefera(anexa, p))
    .map<CandidatEvaluat>((parinte) => {
      const ocupat = parinte.tipuriOcupate.includes(anexa.document_type);
      return ocupat
        ? { parinte, eligibil: false, motiv: 'loc_ocupat' }
        : { parinte, eligibil: true };
    })
    .sort(ordoneaza);

  const eligibili = toti.filter((c) => c.eligibil);
  if (eligibili.length === 1) return { fel: 'unic', ales: eligibili[0].parinte, toti };
  if (eligibili.length > 1) return { fel: 'mai_multi', toti };
  // Zero eligibili: „n-are contract" și „are, dar toate au deja anexa asta"
  // sunt lucruri DIFERITE pentru omul de la birou. Primul cere un contract
  // nou; al doilea cere să deschidă anexa care există deja.
  return toti.length > 0 ? { fel: 'toate_ocupate', toti } : { fel: 'niciunul', toti };
}

// ─────────────────────────────────────────────────────────────────────────
// Direcția inversă: contractul apare DUPĂ anexă
// ─────────────────────────────────────────────────────────────────────────

/** O anexă rămasă fără părinte, împreună cu toți candidații ei. */
export interface OrfanCuCandidati {
  anexa: AnexaDePotrivit & {
    id: string;
    status: string;
    contract_number: string | null;
  };
  /** TOȚI candidații ei, nu doar contractul nou. Vezi regula (2) mai jos. */
  candidati: CandidatParinte[];
}

export type MotivDeIntrebat =
  | 'mai_multi_candidati'
  | 'loc_ocupat'
  | 'alt_orfan_acelasi_tip'
  | 'nu_e_ciorna';

export interface PlanAdoptie {
  /** Se leagă fără să întrebe — răspunsul e unic și fără dubiu. */
  deAdoptat: { anexaId: string; parinteId: string }[];
  /** Se arată agentului, cu motivul scris. Niciodată bifate din oficiu. */
  deIntrebat: { anexaId: string; motiv: MotivDeIntrebat }[];
}

/**
 * Ce anexe orfane își poate lua contractul cadru proaspăt creat.
 *
 * Patru condiții, fiecare pentru un mod concret de a greși:
 *
 * 1. **Doar ciorne.** O anexă deja „generată" are numărul contractului fixat
 *    pe hârtie. Legarea ei ar face aplicația să spună una și hârtia alta.
 * 2. **Contractul nou trebuie să fie candidatul UNIC al anexei.** Altfel un
 *    contract-ciornă nou ar fura anexa de la unul semnat, în tăcere.
 * 3. **Locul trebuie să fie liber** pe contractul nou — altfel scrierea ar fi
 *    respinsă de indexul unic, cu o eroare care n-ar spune nimic agentului.
 * 4. **Nu există alt orfan de același tip.** Locul e unul singur; a alege
 *    între doi orfani identici ca tip e o decizie, nu o deducție.
 */
export function planificaAdoptia(
  parinteNou: CandidatParinte,
  orfani: OrfanCuCandidati[]
): PlanAdoptie {
  const deAdoptat: PlanAdoptie['deAdoptat'] = [];
  const deIntrebat: PlanAdoptie['deIntrebat'] = [];

  // Câți orfani de fiecare tip se referă la contractul ăsta — pentru regula (4).
  const orfaniPeTip = new Map<string, number>();
  for (const o of orfani) {
    if (!seRefera(o.anexa, parinteNou)) continue;
    orfaniPeTip.set(o.anexa.document_type, (orfaniPeTip.get(o.anexa.document_type) ?? 0) + 1);
  }

  for (const o of orfani) {
    if (!seRefera(o.anexa, parinteNou)) continue;

    if (o.anexa.status !== 'draft') {
      deIntrebat.push({ anexaId: o.anexa.id, motiv: 'nu_e_ciorna' });
      continue;
    }
    if (parinteNou.tipuriOcupate.includes(o.anexa.document_type)) {
      deIntrebat.push({ anexaId: o.anexa.id, motiv: 'loc_ocupat' });
      continue;
    }
    if ((orfaniPeTip.get(o.anexa.document_type) ?? 0) > 1) {
      deIntrebat.push({ anexaId: o.anexa.id, motiv: 'alt_orfan_acelasi_tip' });
      continue;
    }

    // Candidatul unic din perspectiva ANEXEI — lista ei completă, nu doar
    // contractul nou. `candidati` trebuie să-l conțină și pe el.
    const potrivire = potriveste(o.anexa, o.candidati);
    if (potrivire.fel === 'unic' && potrivire.ales.id === parinteNou.id) {
      deAdoptat.push({ anexaId: o.anexa.id, parinteId: parinteNou.id });
    } else {
      deIntrebat.push({ anexaId: o.anexa.id, motiv: 'mai_multi_candidati' });
    }
  }

  return { deAdoptat, deIntrebat };
}
