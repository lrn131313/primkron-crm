import { z } from 'zod';
import { potriveresteJudet } from '@/lib/romanianCounties';

/**
 * Ce înseamnă „pasul 1 din configurarea contului e completat".
 *
 * Stă aici, nu în componentă, fiindcă **două locuri** au nevoie de acelaşi
 * răspuns: formularul (ca să valideze ce scrie omul) şi poarta de reluare din
 * `OnboardingPage` (ca să ştie pe ce pas să-l pună).
 *
 * 🟥 Când erau două liste separate, poarta verifica 2 câmpuri din 8. De cum au
 * început datele firmei să vină singure de la înregistrare, alea două erau
 * pline din start — deci formularul nu se mai arăta niciodată, iar telefonul şi
 * judeţul rămâneau goale pe contracte.
 */
export const step1Schema = z.object({
  company_name: z.string().min(2, 'Denumirea companiei este obligatorie'),
  cui: z
    .string()
    .min(2, 'CUI-ul este obligatoriu')
    .regex(/^(RO)?[0-9]{2,10}$/i, 'CUI trebuie să aibă formatul RO123456 sau 123456 (2-10 cifre)'),
  // Obligatoriu de pe 9 aug 2026. NU fiindcă îl cere ANAF — validatorul lor
  // acceptă factura şi fără el (măsurat: XML fără `regCom` → „ok") — ci
  // fiindcă îl cere Legea 31/1990 art. 74 pe ORICE factură, ofertă sau
  // comandă emisă de o societate. Registrul comerţului îl dă oricum la
  // înregistrare, deci pentru majoritatea nu adaugă nicio bătaie de cap.
  reg_commerce: z.string().min(3, 'Nr. de la Registrul Comerțului este obligatoriu'),
  // Tot art. 74: pe documentele unui SRL se scrie ŞI capitalul social.
  // Nu era nicăieri — nici în bază, nici pe vreun document.
  capital_social: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.coerce
      .number({ invalid_type_error: 'Introdu capitalul social' })
      .gt(0, 'Capitalul social trebuie să fie mai mare ca zero')
      .nullable()
      .refine((v) => v !== null, 'Capitalul social este obligatoriu')
  ),
  vat_payer: z.boolean().optional(),
  phone: z.string().regex(/^(\+40|0)[1-9]\d{8}$/, 'Format valid: 0721234567 sau +40721234567'),
  email: z.string().email('Adresa de email nu este validă'),
  address: z.string().min(5, 'Adresa este obligatorie'),
  city: z.string().min(2, 'Orașul este obligatoriu'),
  // Nu „text de cel puţin 2 litere", ci un judeţ care chiar există. Altfel
  // poarta ar accepta orice a scris registrul şi ar sări pasul.
  county: z
    .string()
    .min(2, 'Județul este obligatoriu')
    .refine((v) => potriveresteJudet(v) !== null, 'Alege un județ din listă'),
  postal_code: z.string().optional(),
  website: z.string().optional(),
});

export type Step1Data = z.infer<typeof step1Schema>;

/**
 * Numele câmpurilor aşa cum le vede omul pe ecran.
 *
 * Fără asta, avertismentul ar spune „lipseşte `phone`" — un nume de coloană din
 * bază, care nu-l ajută pe dealer să găsească rubrica.
 */
export const ETICHETE_PASUL1: Record<keyof Step1Data, string> = {
  company_name: 'Denumire companie',
  cui: 'CUI',
  reg_commerce: 'Nr. Reg. Comerț',
  capital_social: 'Capital social',
  vat_payer: 'Plătitor de TVA',
  phone: 'Telefon companie',
  email: 'Email companie',
  address: 'Adresă',
  city: 'Oraș',
  county: 'Județ',
  postal_code: 'Cod poștal',
  website: 'Website',
};

/**
 * Poate fi sărit pasul 1?
 *
 * Răspunsul cere DOUĂ lucruri, şi ambele contează:
 *
 * 1. **Un om a apăsat „Continuă"** (`omulAConfirmat`, adică steagul
 *    `step_company_info`). Datele venite de la registrul comerţului pot fi
 *    complete ŞI greşite — adresa mutată acum doi ani, denumirea schimbată.
 *    Ele se tipăresc pe contracte, deci cineva trebuie să se fi UITAT la ele.
 *    Decizie de produs, owner, 8 aug 2026.
 * 2. **Datele chiar sunt bune acum** (schema). Dacă steagul e pus dar între timp
 *    s-a golit ceva, omul se întoarce la pasul care lipseşte.
 *
 * Ca la un formular pe hârtie: nu e depus doar fiindcă rubricile sunt scrise —
 * trebuie şi semnat de cineva care şi-a asumat ce scrie acolo.
 */
export function pasul1EGata(randDealer: unknown, omulAConfirmat: boolean): boolean {
  if (!omulAConfirmat) return false;

  const rand = randDealer as Partial<Step1Data> | null | undefined;
  return step1Schema.safeParse(rand ?? {}).success;
}

/**
 * Cu ce valori se deschide pasul 1.
 *
 * Nu e o simplă copiere a rândului din bază. O valoare de acolo NU e un
 * răspuns, ci semnul că răspunsul lipseşte — şi arătată ca răspuns, îl face pe
 * om să treacă peste rubrică: adresa de e-mail a firmei, cât timp e încă
 * adresa lui de logare. Naşterea firmei o pune acolo fiindcă n-are alta, iar
 * dacă rămâne, adresa lui personală se tipăreşte pe antetul facturilor.
 *
 * Se ascunde DOAR până confirmă el pasul o dată. După aia valoarea din bază e
 * alegerea lui, nu moştenirea noastră — şi golirea ei ar fi la fel de rea ca
 * păstrarea.
 *
 * (Marcajele `Companie nouă` şi `TEMP_…` au fost şi ele ascunse aici, până pe
 * 13 aug 2026, când producătorul lor a plecat: firma se naşte acum cu rubrica
 * GOALĂ, iar o poartă din bază nu mai lasă un CUI inventat să intre.)
 *
 * Trăieşte aici, lângă `pasul1EGata`, fiindcă amândouă răspund la aceeaşi
 * întrebare din unghiuri diferite: ce ştim deja, şi ce mai lipseşte.
 */
export function valorileDeStartPasul1(
  randDealer: Partial<Step1Data> & { email?: string | null },
  context: { aConfirmat: boolean; emailDeLogare?: string | null }
): Step1Data {
  const email = randDealer.email ?? '';
  const eDoarAdresaDeLogare =
    !context.aConfirmat && !!email && !!context.emailDeLogare && email === context.emailDeLogare;

  return {
    company_name: randDealer.company_name ?? '',
    cui: randDealer.cui ?? '',
    reg_commerce: randDealer.reg_commerce ?? '',
    // Se citea din bază şi se arunca: omul îl scria, salva, se întorcea şi
    // găsea rubrica goală şi galbenă. L31/1990 art. 74 îl cere pe facturi.
    capital_social: randDealer.capital_social ?? null,
    vat_payer: randDealer.vat_payer ?? false,
    phone: randDealer.phone ?? '',
    email: eDoarAdresaDeLogare ? '' : email,
    address: randDealer.address ?? '',
    city: randDealer.city ?? '',
    county: randDealer.county ?? '',
    postal_code: randDealer.postal_code ?? '',
    website: randDealer.website ?? '',
  };
}

/** Ce ne trimite `lookup-cui` după ce întreabă ANAF şi registrul comerţului. */
export interface DateDeLaRegistru {
  company_name?: string | null;
  cui?: string | null;
  reg_commerce?: string | null;
  vat_payer?: boolean | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  county?: string | null;
  postal_code?: string | null;
}

/** Un câmp unde registrul spune altceva decât a scris omul. */
export interface Nepotrivire {
  camp: keyof Step1Data;
  eticheta: string;
  alOmului: string;
  alRegistrului: string;
  /** Valoarea de pus în formular dacă omul acceptă varianta registrului. */
  valoare: string | boolean;
}

export interface RezultatImbinare {
  /** Câmpuri goale, completate din registru. Se aplică direct. */
  completate: Array<{ camp: keyof Step1Data; valoare: string | boolean }>;
  /** Câmpuri unde registrul contrazice omul. NU se aplică — se arată. */
  nepotriviri: Nepotrivire[];
}

/** Cum se scrie o valoare pentru ochii omului, în lista de nepotriviri. */
function caPeEcran(v: string | boolean): string {
  if (typeof v === 'boolean') return v ? 'da' : 'nu';
  return v === '' ? '(gol)' : v;
}

/**
 * Ce se ia de la registru şi ce se lasă în pace.
 *
 * ## Regula, într-o propoziţie
 *
 * **Un câmp gol se completează. Un câmp scris de om nu se atinge — dar i se
 * spune ce zice registrul.** Decizie owner, 13 aug 2026: „facem după cum
 * completează owner-ul, şi dacă ANAF găseşte o variantă diferită ar trebui
 * să-l înştiinţeze şi owner-ul să aprobe sau nu, că el ştie varianta corectă."
 *
 * ## Ce se strica înainte
 *
 * Butonul „Verifică şi completează automat" scria PESTE tot formularul, inclusiv
 * cu şiruri goale: dacă ANAF n-avea e-mail, rubrica pe care omul tocmai o
 * completase se golea. Adică butonul care promitea ajutor ştergea munca.
 *
 * Comparaţie: vine cineva să-ţi completeze formularul şi, unde el nu ştie
 * răspunsul, taie ce ai scris tu.
 *
 * ## Amănunte care nu se văd
 *
 * · **Judeţul** vine scris cum vrea sursa („Braşov" cu sedilă, „BRASOV",
 *   „Judeţul Braşov"). Se potriveşte iertător cu lista noastră sau se lasă.
 * · **Telefonul** sub 10 cifre nu e un telefon — registrul mai dă cioturi.
 * · **Plătitor de TVA** e un „da/nu": n-are cum să fie gol. Deci nu se
 *   completează niciodată tăcut — dacă diferă, se arată. Exact asta a cerut
 *   ownerul, fiindcă un „RO" pus din greşeală ajunge pe facturi.
 */
export function imbinaDateleRegistrului(
  valoriCurente: Partial<Step1Data>,
  dinRegistru: DateDeLaRegistru
): RezultatImbinare {
  const completate: RezultatImbinare['completate'] = [];
  const nepotriviri: Nepotrivire[] = [];

  const cantareste = (camp: keyof Step1Data, aleRegistrului: string | boolean | null) => {
    if (aleRegistrului === null || aleRegistrului === '') return;

    const aleOmului = valoriCurente[camp];
    const omulAScris =
      typeof aleOmului === 'boolean' ? true : typeof aleOmului === 'number' || !!aleOmului;

    if (!omulAScris) {
      completate.push({ camp, valoare: aleRegistrului });
      return;
    }
    if (String(aleOmului) !== String(aleRegistrului)) {
      nepotriviri.push({
        camp,
        eticheta: ETICHETE_PASUL1[camp],
        alOmului: caPeEcran(aleOmului as string | boolean),
        alRegistrului: caPeEcran(aleRegistrului),
        valoare: aleRegistrului,
      });
    }
  };

  cantareste('company_name', dinRegistru.company_name ?? null);
  cantareste('cui', dinRegistru.cui ?? null);
  cantareste('reg_commerce', dinRegistru.reg_commerce ?? null);
  cantareste('address', dinRegistru.address ?? null);
  cantareste('city', dinRegistru.city ?? null);
  cantareste('email', dinRegistru.email ?? null);
  cantareste('postal_code', dinRegistru.postal_code ?? null);

  // Un ciot de 6 cifre nu e un număr de telefon.
  const telefon = dinRegistru.phone ?? '';
  cantareste('phone', telefon.length >= 10 ? telefon : null);

  cantareste('county', potriveresteJudet(dinRegistru.county) ?? null);

  // „Da/nu" nu poate fi gol, deci intră mereu pe calea nepotrivirii.
  if (typeof dinRegistru.vat_payer === 'boolean') {
    const alOmului = valoriCurente.vat_payer ?? false;
    if (alOmului !== dinRegistru.vat_payer) {
      nepotriviri.push({
        camp: 'vat_payer',
        eticheta: ETICHETE_PASUL1.vat_payer,
        alOmului: caPeEcran(alOmului),
        alRegistrului: caPeEcran(dinRegistru.vat_payer),
        valoare: dinRegistru.vat_payer,
      });
    }
  }

  return { completate, nepotriviri };
}

/** Câmpurile obligatorii care încă nu sunt bune, în ordinea din formular. */
export function campuriLipsaPasul1(valori: unknown): Array<keyof Step1Data> {
  const rezultat = step1Schema.safeParse(valori);
  if (rezultat.success) return [];
  const unice = new Set(rezultat.error.errors.map((e) => e.path[0] as keyof Step1Data));
  return (Object.keys(ETICHETE_PASUL1) as Array<keyof Step1Data>).filter((c) => unice.has(c));
}
