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
    .regex(/^(RO)?[0-9]{6,10}$/i, 'CUI trebuie să aibă formatul RO123456 sau 123456 (6-10 cifre)'),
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

/** Marcajele puse de maşină la provizionare, până vine omul să le înlocuiască. */
export const NUME_PROVIZORIU = 'Companie nouă';
export const PREFIX_CUI_PROVIZORIU = 'TEMP_';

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
  if (rand?.company_name === NUME_PROVIZORIU) return false;
  if (rand?.cui?.startsWith(PREFIX_CUI_PROVIZORIU)) return false;

  return step1Schema.safeParse(rand ?? {}).success;
}

/** Câmpurile obligatorii care încă nu sunt bune, în ordinea din formular. */
export function campuriLipsaPasul1(valori: unknown): Array<keyof Step1Data> {
  const rezultat = step1Schema.safeParse(valori);
  if (rezultat.success) return [];
  const unice = new Set(rezultat.error.errors.map((e) => e.path[0] as keyof Step1Data));
  return (Object.keys(ETICHETE_PASUL1) as Array<keyof Step1Data>).filter((c) => unice.has(c));
}
