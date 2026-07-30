import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { formatCarDocumentsForPrint } from '@/constants/carDocuments';
import type { BnrRate } from '@/hooks/useBnrRate';
import type { Contract } from '@/hooks/useContracts';
import type { DocumentVariablesSideData } from '@/hooks/useDocumentVariablesData';
import { numeArtera, randAdresa, randLocalitate, taraDacaConteaza } from '@/lib/adresaRo';
import { formatIban, parseBankAccounts, primaryBankAccount } from '@/lib/bankAccounts';
import { formatContractPriceEUR } from '@/lib/contractFieldFormat';
import {
  FILL_IN_BLANK,
  NOT_APPLICABLE,
  RUBRICA_NEAPLICABILA,
  RUBRICA_NEAPLICABILA_SCURTA,
} from '@/lib/documentFieldMarkers';
import { priceCurrencyStyleFor } from '@/lib/documentTypeGroups';
import { formatDurataMinute } from '@/lib/durataTestDrive';
import { effectiveLeiRate, type LeiRateMode, leiFromEur } from '@/lib/leiConversion';
import { numberToWordsRo } from '@/lib/numberToWordsRo';
import { paymentMethodLabel } from '@/lib/paymentMethods';
import { batteryIsInapplicable, cylinderCapacityIsInapplicable } from '@/lib/propulsion';
import { safeFormatDate } from '@/lib/utils';

/**
 * D-U6 Slice 4c — variable resolution context.
 * T1.4 — extended with `dealership.*` and `agent.*` source tables.
 *
 * The editor and every `<VariableChip>` instance share a single resolver
 * that converts a `(sourceTable, sourceField)` pair into a display string,
 * pulled from the joined contract row + (optional) side data fetched
 * separately (`useDocumentVariablesData` → dealership + agent profile).
 *
 * Slice 5 grows this into a proper bidirectional bindings registry; for now
 * it's a stateless lookup table.
 */

export interface DocumentVariablesAPI {
  resolve(sourceTable: string, sourceField: string): string | null;
  /**
   * List of all chip bindings the picker can offer. Sources the resolver
   * supports = sources the picker can insert. Keep these aligned.
   */
  catalog: ChipCatalogEntry[];
  /** Effective EUR→RON rate for the lei chips (null when unresolved). */
  leiRate: number | null;
  /**
   * Au sosit datele dealerului?
   *
   * Nu stau pe rândul documentului — se aduc cu o interogare separată
   * (`useDocumentVariablesData`). Până vine răspunsul, cele ~20 de chip-uri de
   * dealer se rezolvă goale, iar „Marchează generat" le-ar îngheța „—" pe
   * hârtie, definitiv. Steagul ăsta e ce ține butonul dezactivat până atunci.
   *
   * Fail-closed: fără provider (sau fără date) e `false`, adică „nu îngheța".
   */
  dateleDealeruluiGata: boolean;
}

export interface ChipCatalogEntry {
  sourceTable: string;
  sourceField: string;
  /** Default display label when inserted (also drives placeholder fallback). */
  label: string;
  /** Optional grouping for the picker UI. */
  group: string;
}

const DocumentVariablesContext = createContext<DocumentVariablesAPI | null>(null);

const formatBool = (v: boolean | null | undefined): string => (v ? 'Da' : 'Nu');

/**
 * Contul principal al dealerului — `[0]` din `bank_accounts`. Preambulul
 * contractului cadru vorbește despre UN cont; subsolul le tipărește pe toate.
 */
const dealershipPrimaryAccount = (side: DocumentVariablesSideData | null | undefined) => {
  const dealership = side?.dealership;
  if (!dealership) return null;
  return primaryBankAccount(parseBankAccounts(dealership.bank_accounts));
};
const formatCui = (raw: string | null | undefined): string => {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^RO/i.test(trimmed)) return trimmed.toUpperCase();
  return trimmed;
};
const formatDateRo = (iso: string | null | undefined): string | null =>
  iso ? safeFormatDate(iso, 'dd.MM.yyyy') : null;
const formatNumberRo = (n: number | null | undefined): string | null =>
  n == null ? null : new Intl.NumberFormat('ro-RO').format(n);

/** The effective EUR→RON rate for a contract: the frozen snapshot once it
 *  leaves draft, otherwise computed live from the chosen mode + BNR feed. */
function computeContractLeiRate(contract: Contract, bnr: BnrRate | null): number | null {
  if (contract.status !== 'draft' && contract.lei_rate_used != null) {
    return contract.lei_rate_used;
  }
  const mode = (contract.lei_rate_mode ?? 'bnr') as LeiRateMode;
  return effectiveLeiRate({
    mode,
    bnrRate: bnr?.rate ?? null,
    manualRate: contract.lei_manual_rate ?? null,
  });
}

/** `cars.color_type` stochează cheia din formular (COLOR_TYPES); pe contract se
 *  scrie ca finisaj, în forma din draft („Vopsea Metalizata"). */
const COLOR_TYPE_LABELS: Record<string, string> = {
  metallic: 'vopsea metalizată',
  pearl: 'vopsea perlată',
  matt: 'vopsea mată',
  solid: 'vopsea uni',
};

function leiRateLabel(mode: LeiRateMode, date: string | null | undefined): string {
  const d = formatDateRo(date);
  if (mode === 'manual') return 'curs manual';
  if (mode === 'bnr_plus1') return d ? `BNR +1% ${d}` : 'BNR +1%';
  return d ? `BNR ${d}` : 'BNR';
}

/** Joined customer of the single-contract query (extended fields optional). */
type JoinedCustomer = NonNullable<Contract['customer']>;

/**
 * Romanian postal address composer: „str. X, nr. Y, bl. Z, sc. A, et. B,
 * ap. C, Oraș, jud. Județ, cod poștal 000000" — every segment optional.
 */
function composeCustomerAddress(c: JoinedCustomer): string | null {
  // Strada, numărul, blocul, scara, etajul și apartamentul — cu bucățile
  // inexistente sărite, nu punctate. Vezi `randAdresa`.
  const streetLine = randAdresa(c);
  // Orașul, județul și codul poștal — fără să repete Bucureștiul de două ori.
  // Vezi `randLocalitate`.
  const locality = randLocalitate(c);
  const parts = [streetLine, locality].filter((s) => s && String(s).length > 0);
  return parts.length > 0 ? parts.join(', ') : null;
}

/**
 * Exportată pentru teste. E o funcție PURĂ — primeşte tot ce-i trebuie ca
 * argumente — deci se poate acoperi în întregime fără React.
 *
 * Ce testează testul: că fiecare dintre cele 84 de chip-uri din catalog
 * întoarce o valoare pentru un set de date COMPLET. Un chip care se rezolvă la
 * `null` nu crapă nimic; lasă o gaură în document, iar gaura se vede abia la
 * client. Tipurile de document folosesc chip-uri diferite (CVC naţional 15 pe
 * care contractul cadru nu le atinge deloc), deci „a mers pe cadru" nu spune
 * nimic despre celelalte.
 */
export function buildResolver(
  contract: Contract,
  side: DocumentVariablesSideData | null,
  bnr: BnrRate | null,
  leiRate: number | null
): (table: string, field: string) => string | null {
  // Moneda se scrie diferit de la un document la altul, fiindcă așa o scriu
  // drafturile partenerului: contractul cadru „17.950 euro", oferta și Anexa 1
  // „21.900€". Se alege O SINGURĂ DATĂ, aici, ca să nu poată diverge între
  // chip-urile aceluiași document.
  const money = (value: number | null | undefined) =>
    formatContractPriceEUR(value, priceCurrencyStyleFor(contract.document_type));

  return (table, field) => {
    const key = `${table}.${field}`;
    switch (key) {
      // ── customer.* ────────────────────────────────────────────
      case 'customer.first_name':
        return contract.customer?.first_name ?? null;
      case 'customer.last_name':
        return contract.customer?.last_name ?? null;
      case 'customer.full_name': {
        const c = contract.customer;
        if (!c) return null;
        if (c.customer_type === 'business') return c.company_name ?? null;
        const parts = [c.first_name, c.last_name].filter(Boolean).join(' ').trim();
        return parts || null;
      }
      case 'customer.signatory_name': {
        // The natural person who signs personally — the PF customer, or a PJ's
        // legal representative (test-drive driver, GDPR data subject). Distinct
        // from full_name, which is the CONTRACTING PARTY (the company for a PJ)
        // on the sale / annex / PV signature blocks. Bare name, no position
        // suffix (customer.representative carries the ", în calitate de …" form).
        const c = contract.customer;
        if (!c) return null;
        const parts =
          c.customer_type === 'business'
            ? [c.representative_first_name, c.representative_last_name]
            : [c.first_name, c.last_name];
        return parts.filter(Boolean).join(' ').trim() || null;
      }
      case 'customer.cnp': {
        // A CNP is a natural-person attribute: a PJ buyer has none, so fall
        // back to the legal representative's. `cnp` / `representative_cnp` are
        // on the SINGLE-contract query, optional on the interface, so the
        // access is safe in the LIST context too.
        const c = contract.customer;
        if (!c) return null;
        return (c.customer_type === 'business' ? c.representative_cnp : c.cnp) ?? null;
      }
      case 'customer.email':
        return contract.customer?.email ?? null;
      case 'customer.phone':
        return contract.customer?.phone ?? null;
      case 'customer.address':
        return contract.customer ? composeCustomerAddress(contract.customer) : null;
      /**
       * Adresa spartă pe rubrici, pentru formularele tipizate.
       *
       * `customer.address` compune o frază („str. X, nr. 4, bl. A, Oraș, jud.
       * Y") — potrivită într-un paragraf de contract, inutilizabilă pe un
       * formular ITL, unde fiecare bucată are căsuța ei. Contractul național
       * avea de asta 10 rubrici lăsate cu puncte deși coloanele existau și erau
       * completate: nu lipseau datele, lipseau chip-urile.
       */
      case 'customer.county':
        return contract.customer?.county ?? null;
      case 'customer.city':
        return contract.customer?.city ?? null;
      case 'customer.postal_code':
        return contract.customer?.postal_code ?? null;
      /**
       * Numele arterei GATA de tipărit — „str. Aviatorilor", dar „Calea
       * Victoriei" neatins. Vezi `numeArtera`: cine stă pe bulevard nu stă pe
       * stradă, iar actul se depune la primărie.
       *
       * De aceea șablonul nu mai tipărește el „str." înaintea rubricii.
       */
      case 'customer.street':
        return numeArtera(contract.customer?.street);
      /**
       * Rândul de adresă întreg — stradă, număr, bloc, scară, etaj, apartament
       * — fără bucățile care nu există.
       *
       * Ăsta e câmpul de pus pe formularele tipizate, nu cele șase separate.
       * Un act se tipărește COMPLET, nu se dă clientului să-l completeze de
       * mână; deci pentru cine stă la casă, „bl. ....., sc. ....., et. .....,
       * ap. ....." nu e fidelitate față de formular, ci patru rubrici de nimic
       * în mijlocul adresei. Iar „bl. —" ar fi de-a dreptul fals: nu că n-am
       * ști blocul, ci că omul n-are bloc.
       */
      case 'customer.street_line':
        return contract.customer ? randAdresa(contract.customer) : null;
      case 'customer.street_number':
        return contract.customer?.street_number ?? null;
      /**
       * Bloc / scară / etaj / apartament — punctate când lipsesc, nu „—".
       *
       * Cine stă la casă nu are bloc. O liniuță ar spune „nu știm blocul", ceea
       * ce e fals, iar poarta de dinaintea generării ar cere să fie completat
       * ceva care nu există. Măsurat în baza de test: 34 de clienți au strada
       * completată și niciun bloc, 33 niciun apartament — deci starea asta e
       * regula, nu excepția.
       *
       * Strada, numărul, localitatea, județul și codul poștal NU intră aici: ele
       * chiar lipsesc când sunt goale, și trebuie semnalate înainte de generare.
       */
      case 'customer.building':
        return contract.customer?.building || RUBRICA_NEAPLICABILA_SCURTA;
      case 'customer.staircase':
        return contract.customer?.staircase || RUBRICA_NEAPLICABILA_SCURTA;
      case 'customer.floor':
        return contract.customer?.floor || RUBRICA_NEAPLICABILA_SCURTA;
      case 'customer.apartment':
        return contract.customer?.apartment || RUBRICA_NEAPLICABILA_SCURTA;
      /**
       * Denumirea firmei, `null` la persoană fizică — deliberat.
       *
       * `customer.full_name` întoarce firma pentru un PJ și persoana pentru un
       * PF, fiindcă amândouă sunt „partea contractantă". Pe formularul ITL însă
       * rubricile sunt DOUĂ, cu înțelesuri juridice diferite: „Subsemnatul(a)"
       * e persoana fizică, „Subscrisa" e persoana juridică. Un chip care umple
       * oricare dintre ele cu ce se nimerește pune firma în rubrica pentru
       * persoane fizice — exact ce făcea contractul național.
       */
      case 'customer.company_name': {
        const c = contract.customer;
        if (!c) return null;
        if (c.customer_type !== 'business') return RUBRICA_NEAPLICABILA;
        return c.company_name ?? null;
      }
      /**
       * Numele cumpărătorului CÂND cumpără în nume propriu; puncte când cumpără
       * o firmă. Perechea lui `customer.company_name` — una se completează,
       * cealaltă rămâne punctată, exact ca pe formularul tipărit.
       *
       * De ce nu `signatory_name`: acela întoarce reprezentantul la o firmă,
       * ceea ce e corect pe procesul-verbal de test drive și pe acordul GDPR
       * (acolo chiar persoana aceea conduce mașina, respectiv își dă datele).
       * Pe formularul ITL însă rubrica „Subsemnatul(a)" înseamnă
       * DOBÂNDITORUL persoană fizică — iar dacă mașina o cumpără firma,
       * reprezentanta nu e cumpărătoare. Scrisă acolo, actul ar arăta ca și cum
       * ar fi doi dobânditori, iar actul ăsta se depune la fisc pentru
       * înmatriculare și pentru impozitul auto.
       */
      /**
       * Partea + cine semnează pentru ea, pentru rândul de semnătură.
       *
       * La o persoană fizică e doar numele — identic cu `full_name`, deci
       * documentele pentru persoane fizice nu se schimbă cu nimic.
       *
       * La o firmă, `full_name` scria doar denumirea, și atât: de pe ofertă, de
       * pe Anexa 1 și de pe procesul-verbal de predare lipsea complet omul care
       * semnează, iar CUI-ul nu apărea nicăieri. Contabilul primea o hârtie pe
       * care n-avea cum s-o lege de firmă, iar din act nu reieșea cine a semnat.
       * Acum linia spune tot: „Firma SRL, CUI …, J…/…, prin Ion Popescu, în
       * calitate de Administrator".
       */
      case 'customer.party_signature': {
        const c = contract.customer;
        if (!c) return null;
        if (c.customer_type !== 'business') {
          return [c.first_name, c.last_name].filter(Boolean).join(' ').trim() || null;
        }
        const reprezentant = [c.representative_first_name, c.representative_last_name]
          .filter(Boolean)
          .join(' ')
          .trim();
        return (
          [
            c.company_name,
            c.cui && `CUI ${formatCui(c.cui)}`,
            c.reg_commerce,
            reprezentant &&
              `prin ${reprezentant}${c.representative_position ? `, în calitate de ${c.representative_position}` : ''}`,
          ]
            .filter(Boolean)
            .join(', ') || null
        );
      }
      case 'customer.individual_name': {
        const c = contract.customer;
        if (!c) return null;
        if (c.customer_type === 'business') return RUBRICA_NEAPLICABILA;
        return [c.first_name, c.last_name].filter(Boolean).join(' ').trim() || null;
      }
      case 'customer.id_full': {
        // A company has no identity card — use the representative's C.I.
        const c = contract.customer;
        if (!c) return null;
        const series = c.customer_type === 'business' ? c.representative_id_series : c.id_series;
        const number = c.customer_type === 'business' ? c.representative_id_number : c.id_number;
        if (!series && !number) return null;
        return `seria ${series ?? '—'} nr. ${number ?? '—'}`;
      }
      case 'customer.id_issued_by':
        return contract.customer?.id_issued_by ?? null;
      case 'customer.iban': {
        // A hand-fill blank, not „—" (user 2026-07-25). The partner's draft leaves
        // „Cont IBAN:" empty for a buyer who has none — a cash sale needs no
        // account — so a dash („we don't know") is the wrong claim. The blank
        // prints a line the buyer can complete at signing, and the completeness
        // gate still lists it, since `hasFillInBlank` is what the gate greps for.
        const v = contract.customer?.iban;
        return v ? formatIban(v) : FILL_IN_BLANK;
      }
      case 'customer.bank':
        return contract.customer?.bank ?? null;
      case 'customer.driving_license': {
        // A driving licence is issued only to a natural person — for a PJ, the
        // representative's (the person actually driving on a test drive).
        const c = contract.customer;
        if (!c) return null;
        return (
          (c.customer_type === 'business'
            ? c.representative_driving_license
            : c.driving_license_number) ?? null
        );
      }
      case 'customer.birth_date':
        return formatDateRo(contract.customer?.birth_date);
      case 'customer.cui': {
        const v = contract.customer?.cui;
        return v ? formatCui(v) : null;
      }
      case 'customer.fiscal_id': {
        // The identifier printed in a combined "C.N.P / C.I.F" slot: a CNP for
        // a natural person, the company CUI for a legal person.
        const c = contract.customer;
        if (!c) return null;
        if (c.customer_type === 'business') return c.cui ? formatCui(c.cui) : null;
        return c.cnp ?? null;
      }
      case 'customer.reg_commerce':
        return contract.customer?.reg_commerce ?? null;
      case 'customer.representative': {
        const c = contract.customer;
        const name = [c?.representative_first_name, c?.representative_last_name]
          .filter(Boolean)
          .join(' ')
          .trim();
        if (!name) return null;
        const pos = c?.representative_position;
        return pos ? `${name}, în calitate de ${pos}` : name;
      }
      /**
       * Reprezentantul FĂRĂ sufixul de funcție, `null` la persoană fizică.
       *
       * `customer.representative` e gândit pentru fraza de contract, unde poartă
       * și „, în calitate de Administrator". Formularul ITL însă tipărește
       * singur lista de calități de bifat („în calitate de proprietar/
       * coproprietar/…/administrator/împuternicit") imediat după nume, așa că
       * varianta cu sufix producea „în calitate de Administrator, în calitate de
       * proprietar/…" — de două ori aceeași formulă, una peste alta.
       */
      case 'customer.representative_name': {
        const c = contract.customer;
        if (!c) return null;
        if (c.customer_type !== 'business') return RUBRICA_NEAPLICABILA;
        return (
          [c.representative_first_name, c.representative_last_name]
            .filter(Boolean)
            .join(' ')
            .trim() || null
        );
      }
      // ── Adaptive PF/PJ party block — the load-bearing chip for
      // cvc_cadru / pvr / cvc_national.
      /**
       * The buyer block of the three sale contracts (cvc_cadru, cvc_national,
       * pvr). It composes segments and drops the empty ones — which used to make
       * a missing CNP VANISH: the contract read „Ion Popescu, domiciliul: …,
       * telefon: …", looked complete, and left the party legally unidentified.
       * Because the resolver returned a perfectly non-null string, the
       * pre-generation gate could not see it either. Measured: the CNP is filled
       * on 49% of individuals, so about half of sale contracts were affected.
       *
       * Legally-required segments now print `FILL_IN_BLANK` instead of
       * disappearing — visible on paper, writable by hand at signing, and the
       * same constant is what the gate greps for. Genuinely optional segments
       * (phone, representative position) still drop silently: a contract without
       * a phone number is complete, one without a CNP is not.
       */
      /**
       * Varianta INLINE — segmente unite cu virgulă, ca să curgă în mijlocul unei
       * fraze. Aici o vor draftele partenerului: PVR („……, cu domiciliul ……,
       * legitimat cu ……, CNP: …… in calitate de cumparator.") și formularul
       * național („Subsemnatul(a): ……, Subscrisa …… cu sediul în ROMÂNIA/……").
       * Pentru blocul pe rânduri al contractului cadru vezi `party_identity_block`.
       */
      case 'customer.party_identity': {
        const c = contract.customer;
        if (!c) return null;
        const address = composeCustomerAddress(c);
        if (c.customer_type === 'business') {
          const representative = [c.representative_first_name, c.representative_last_name]
            .filter(Boolean)
            .join(' ');
          const segs = [
            c.company_name && `${c.company_name}`,
            `CUI: ${c.cui ? formatCui(c.cui) : FILL_IN_BLANK}`,
            `Nr. Reg. Com.: ${c.reg_commerce || FILL_IN_BLANK}`,
            `sediul: ${address || FILL_IN_BLANK}`,
            // Natural legal phrasing when present; a labelled blank when not, so
            // the text stays readable AND `fillInBlankLabels` can name the part.
            representative
              ? `reprezentată prin ${representative}${
                  c.representative_position ? `, în calitate de ${c.representative_position}` : ''
                }`
              : `reprezentant: ${FILL_IN_BLANK}`,
          ];
          return segs.filter(Boolean).join(', ') || null;
        }
        // Ordinea și cuvintele sunt ale draftului, literă cu literă:
        //   „……, cu domiciliul ……, legitimat cu ……, CNP: …… in calitate de
        //    cumparator."
        // Nu „CNP întâi, apoi actul, apoi domiciliul", cum era. Clientul
        // semnează paragraful convenit, nu o rescriere a lui.
        //
        // „legitimat cu" e formularea deschisă a draftului (poate fi și
        // pașaport); noi știm doar seria și numărul cărții de identitate, deci
        // le scriem pe rândul lui — exact ce ar scrie un om cu pixul.
        const segs = [
          [c.first_name, c.last_name].filter(Boolean).join(' '),
          `cu domiciliul ${address || FILL_IN_BLANK}`,
          `legitimat cu C.I. seria ${c.id_series || FILL_IN_BLANK} nr. ${c.id_number || FILL_IN_BLANK}`,
          `CNP: ${c.cnp || FILL_IN_BLANK}`,
        ];
        return segs.filter(Boolean).join(', ') || null;
      }

      /**
       * Varianta BLOC — câte un rând etichetat per câmp, ca în preambulul
       * contractului cadru („Persoana Fizica: …" / „CNP: …" / „Serie si numar
       * C.I.: …" / „Adresa: …" / „Telefon: …"). Doar draftul cadru arată așa;
       * PVR-ul și formularul național cer varianta inline de mai sus, unde chip-ul
       * stă în mijlocul unei fraze și rândurile ar rupe-o.
       *
       * De ce UN chip și nu cinci rânduri de șablon: un cumpărător persoană
       * juridică are alte câmpuri (CUI, Reg. Com., sediu, reprezentant), iar un
       * șablon static nu poate ascunde rânduri — ar tipări „CNP:" unei firme.
       * Rândurile se separă prin `\n`, redat de `white-space: pre-line`.
       *
       * Telefonul lipsă își pierde rândul — nu e identificator legal, deci nu
       * primește spațiu de completat; restul câmpurilor da.
       */
      case 'customer.party_identity_block': {
        const c = contract.customer;
        if (!c) return null;
        const address = composeCustomerAddress(c);
        if (c.customer_type === 'business') {
          const representative = [c.representative_first_name, c.representative_last_name]
            .filter(Boolean)
            .join(' ');
          const lines = [
            `Persoană juridică: ${c.company_name || FILL_IN_BLANK}`,
            `CUI: ${c.cui ? formatCui(c.cui) : FILL_IN_BLANK}`,
            `Nr. Reg. Com.: ${c.reg_commerce || FILL_IN_BLANK}`,
            `Sediul social: ${address || FILL_IN_BLANK}`,
            `Reprezentată prin: ${
              representative
                ? `${representative}${
                    c.representative_position ? `, în calitate de ${c.representative_position}` : ''
                  }`
                : FILL_IN_BLANK
            }`,
            c.phone && `Telefon: ${c.phone}`,
          ];
          return lines.filter(Boolean).join('\n');
        }
        const lines = [
          `Persoană fizică: ${[c.first_name, c.last_name].filter(Boolean).join(' ') || FILL_IN_BLANK}`,
          `CNP: ${c.cnp || FILL_IN_BLANK}`,
          `Serie și număr C.I.: ${c.id_series || FILL_IN_BLANK} ${c.id_number || FILL_IN_BLANK}`,
          `Adresa: ${address || FILL_IN_BLANK}`,
          c.phone && `Telefon: ${c.phone}`,
        ];
        return lines.filter(Boolean).join('\n');
      }

      // ── car.* ─────────────────────────────────────────────────
      case 'car.make_model_year': {
        const car = contract.car;
        if (!car) return null;
        return `${car.make} ${car.model} (${car.year})`;
      }
      case 'car.vin':
        return contract.car?.vin ?? null;
      case 'car.stock_number':
        return contract.car?.stock_number ?? null;
      case 'car.make':
        return contract.car?.make ?? null;
      case 'car.model':
        return contract.car?.model ?? null;
      case 'car.trim':
        return contract.car?.trim || null;
      case 'car.year':
        return contract.car?.year != null ? String(contract.car.year) : null;
      case 'car.year_with_first_registration': {
        const car = contract.car;
        if (!car?.year) return null;
        const fr = formatDateRo(car.first_registration_date);
        return fr ? `${car.year} (prima înmatriculare la ${fr})` : String(car.year);
      }
      case 'car.first_registration_date':
        return formatDateRo(contract.car?.first_registration_date);
      /** Draftul partenerului scrie „Verde (Vopsea Metalizata)" cu ambele părți
       *  marcate ca variabile — finisajul face parte din culoarea din acte, nu e
       *  un câmp separat. Paranteza apare doar dacă tipul e completat, deci fără
       *  „Verde ()". Valorile vechi/necunoscute trec neatinse. */
      case 'car.color': {
        const color = contract.car?.color_exterior;
        if (!color) return null;
        const type = contract.car?.color_type;
        return type ? `${color} (${COLOR_TYPE_LABELS[type] ?? type})` : color;
      }
      /**
       * Regimul fiscal al vânzării, care în draftul partenerului e câmp variabil,
       * nu text („TVA inclus deductibil" e marcat galben la 4.1).
       *
       * Partenerul a confirmat (2026-07-25) DOUĂ variante — „Este perfect corect
       * textul de la punctul 1 și 2" — și că regimul se stabilește **per mașină**.
       * A treia ipoteză (vânzător neplătitor de TVA) a fost respinsă: „nu mai
       * există". Textele sunt cele îngroșate din mesajul trimis lui, verbatim;
       * restul rândurilor de acolo („— cazul frecvent la rulate", „(TVA
       * nedeductibil pentru cumpărător)") erau explicații pentru el, nu text de
       * contract. ⚠️ Dacă vrea paranteza tipărită, ea se adaugă AICI — întrebarea
       * e încă deschisă. Inițiala e mică fiindcă fraza 4.1 continuă după virgulă.
       *
       * Cele două coloane sunt bife independente, deci pot fi ambele false (o
       * mașină la care nimeni n-a completat regimul) sau ambele true (bifate
       * greșit). În ambele cazuri redăm spațiu de completat, NU ghicim: a afirma
       * un drept de deducere inexistent pe un contract semnat e expunere fiscală
       * pentru cumpărătorul PJ. Poarta de completitudine îl semnalează.
       */
      case 'car.vat_regime': {
        const car = contract.car;
        if (!car) return null;
        const deductible = car.vat_deductible === true;
        const margin = car.tva_la_marja === true;
        if (deductible === margin) return FILL_IN_BLANK;
        return deductible ? 'TVA inclus deductibil' : 'regim special de taxare la marja de profit';
      }
      case 'car.engine_serial':
        return contract.car?.engine_serial ?? null;
      case 'car.mileage': {
        const m = contract.car?.mileage;
        return m != null ? `${formatNumberRo(m)} km` : null;
      }
      // „Nu se aplică" vs „—" (2026-07-25). A dash claims „we don't know"; for a
      // field the car structurally cannot have, that is false — and it also
      // pollutes the completeness gate, which would list a diesel's missing
      // battery as something to go fill in. So structural inapplicability is
      // STATED, and the dash is reserved for data that is genuinely absent.
      // Unknown/blank fuel types make no claim (classifyPropulsion → 'unknown').
      case 'car.engine_capacity': {
        const cc = contract.car?.engine_capacity_cc;
        if (cc != null) return `${formatNumberRo(cc)} cmc`;
        return cylinderCapacityIsInapplicable(contract.car?.fuel_type) ? NOT_APPLICABLE : null;
      }
      // Aceeași cifră, altă unitate — fiindcă drafturile o scriu diferit:
      // Anexa 1 și oferta scriu „cmc", formularul de ghișeu ITL 054 scrie „cm³"
      // (măsurat: câte o apariție în fiecare). Formularul e un tipizat pe care
      // un funcționar îl citește rând cu rând, deci acolo se scrie exact ce
      // scrie pe hârtia lui.
      case 'car.engine_capacity_cm3': {
        const cc = contract.car?.engine_capacity_cc;
        if (cc != null) return `${formatNumberRo(cc)} cm³`;
        return cylinderCapacityIsInapplicable(contract.car?.fuel_type) ? NOT_APPLICABLE : null;
      }
      case 'car.fuel_type':
        return contract.car?.fuel_type ?? null;
      case 'car.battery': {
        const battery = contract.car?.battery;
        if (battery) return battery;
        return batteryIsInapplicable(contract.car?.fuel_type) ? NOT_APPLICABLE : null;
      }
      case 'car.horsepower': {
        const hp = contract.car?.horsepower;
        return hp != null ? `${hp} CP` : null;
      }
      case 'car.transmission':
        return contract.car?.transmission ?? null;
      case 'car.body_type':
        return contract.car?.body_type ?? null;
      case 'car.drivetrain':
        return contract.car?.drivetrain ?? null;
      case 'car.co2_emissions': {
        const v = contract.car?.co2_emissions;
        return v != null ? `${v} g/km` : null;
      }
      case 'car.emission_standard':
        return contract.car?.emission_standard ?? null;
      case 'car.itp_expiry_date':
        return formatDateRo(contract.car?.itp_expiry_date);
      case 'car.civ_series':
        return contract.car?.civ_series ?? null;
      case 'car.registration_number':
        return contract.car?.registration_number ?? null;
      case 'car.features':
        // `cars.features` is string[] | null in types.ts — join is definitive.
        return contract.car?.features?.length ? contract.car.features.join(', ') : null;
      /**
       * Actele predate odată cu mașina — un act pe rând, prefixat cu „– ".
       * Chip-ul e un atom INLINE, deci nu poate emite `<ul><li>`; rândurile se
       * separă cu `\n`, redat la fel în editor și în PDF (vezi
       * `formatCarDocumentsForPrint`). Aceeași soluție ca la
       * `customer.party_identity_block`.
       *
       * Apare în DOUĂ documente — cadru art. 3.3 și Anexa 3 (PV predare-primire)
       * — și de aceea există: până acum fiecare își scria propria listă, iar
       * cele două nu se potriveau.
       */
      case 'car.documents':
        return formatCarDocumentsForPrint(contract.car?.documents ?? []);
      /**
       * Beneficiile incluse în preț („Pachet Beneficii").
       *
       * Până acum, aici stătea un rând-exemplu scris de noi. Măsurat pe
       * 28 iulie 2026, forma lui și mai veche — „Lorem ipsum dolor sit amet." —
       * se tipărea pe 42 din 48 de anexe și pe 51 din 61 de oferte, iar TREI
       * oferte o înghețaseră deja la generare, unde nu mai poate fi scoasă.
       *
       * Un chip nu poate păți asta: dacă n-are ce afișa, arată eticheta lui —
       * adică se vede din prima că e o rubrică negolită, nu o frază a
       * dealerului. Coloana `contracts.offer_benefits` exista de la început și
       * n-o citea nimeni.
       *
       * Un rând per beneficiu. Chip-ul e un atom INLINE, deci nu poate emite
       * `<li>`-uri separate; rândurile se despart cu `\n`, la fel ca la
       * `car.documents` și `customer.party_identity_block`.
       */
      case 'contract.offer_benefits': {
        const beneficii = (contract.offer_benefits ?? [])
          .map((b) => b?.trim())
          .filter((b): b is string => !!b);
        return beneficii.length > 0 ? beneficii.join('\n') : null;
      }
      /**
       * Prețul de listă TIPĂRIT pe acest document — citit din poza lui
       * (`list_price_at_signing`), nu din mașina live.
       *
       * Până pe 2026-07-27 citea `contract.car.list_price`, adică rândul viu din
       * `cars`. Consecința, măsurată: aceeași mașină are documente pentru clienți
       * diferiți (8 mașini în bază, până la 4 clienți distincți), iar chip-urile
       * îngheață abia la generare — deci o modificare a prețului mașinii schimba
       * instantaneu prețul de listă tipărit pe ofertele-ciornă ale TUTUROR
       * celorlalți clienți. Poza se pune la crearea documentului și e corectabilă
       * doar cât e ciornă (migrarea `20260727015906`).
       *
       * Revenirea la mașină acoperă documentele create înainte de trigger-ul de
       * poză (41 din 328 n-au snapshot) — fără ea, art. „Preț Listă" ar ieși „—"
       * pe documentele vechi.
       */
      case 'car.list_price':
        return money(contract.list_price_at_signing ?? contract.car?.list_price ?? null);

      // ── sale.* (sale fields live directly on the contract row) ────
      case 'sale.sale_price':
        return money(contract.sale_price);
      case 'sale.discount':
        // column is `discount` (NOT discount_amount)
        return money(contract.discount ?? null);
      case 'sale.payment_method':
        // Romanian label, not the stored slug — this chip prints in documents.
        return paymentMethodLabel(contract.payment_method);
      case 'sale.down_payment':
        return money(contract.down_payment ?? null);
      case 'sale.remaining_payment': {
        // „Rest de plată" = final price − advance. Only meaningful once an
        // advance exists (mirrors the FINANCIAR sidebar card, which hides the
        // row otherwise) — no advance means nothing is split, so the chip
        // dashes instead of restating the full price.
        const advance = contract.down_payment ?? 0;
        if (advance <= 0 || !contract.sale_price) return money(null);
        return money(contract.sale_price - advance);
      }
      // ── lei chips: resolved via the per-contract rate (chosen mode +
      // BNR feed for draft; frozen snapshot for non-draft contracts) —
      // without a resolvable rate the chips stay unresolved for manual editing.
      case 'sale.bnr_rate': {
        if (leiRate == null) return null;
        const mode = (contract.lei_rate_mode ?? 'bnr') as LeiRateMode;
        return `${leiRate.toFixed(4)} lei/€ (${leiRateLabel(mode, bnr?.date)})`;
      }
      /** Sursa cursului, ca frază completă de pus în art. 4.1. Draftul
       *  partenerului marchează „BNR" ca variabilă (audit 2026-07-25), fiindcă
       *  modul e ales per contract. Chip separat de `sale.bnr_rate`: acela redă
       *  cifra („4.9752 lei/€ (BNR 10.06.2026)"), care ar face fraza
       *  agramaticală. Nu se golește niciodată — modul are default `bnr`. */
      case 'sale.lei_rate_source': {
        const mode = (contract.lei_rate_mode ?? 'bnr') as LeiRateMode;
        if (mode === 'manual') {
          return leiRate == null
            ? 'cursul convenit de Părți'
            : `cursul convenit de Părți, de ${leiRate.toFixed(4)} lei/€`;
        }
        if (mode === 'bnr_plus1') {
          return 'cursul BNR euro din ziua efectuării plății, majorat cu 1%';
        }
        return 'cursul BNR euro din ziua efectuării plății';
      }
      case 'sale.price_lei': {
        if (leiRate == null || contract.sale_price == null) return null;
        return `${new Intl.NumberFormat('ro-RO').format(leiFromEur(contract.sale_price, leiRate))} lei`;
      }
      case 'sale.price_lei_words': {
        if (leiRate == null || contract.sale_price == null) return null;
        return `${numberToWordsRo(contract.sale_price * leiRate)} lei`;
      }

      // ── contract.* ────────────────────────────────────────────
      case 'contract.contract_number':
        return contract.contract_number;
      /* Data se scrie CU CIFRE, ca în toate cele șase drafturi ale
         partenerului: „18.05.2026" pe ofertă și pe Anexa 1, „06.06.2026" pe
         contractul cadru și pe procesul-verbal. Niciun draft n-are vreo dată
         scrisă în litere.

         Noi scriam „18 mai 2026" aici și „18.05.2026" în restul locurilor
         (data contractului părinte, data primei înmatriculări, expirarea ITP),
         deci ACELAȘI act avea două feluri de dată: în titlul Anexei 1 cifre,
         în josul ei litere. */
      case 'contract.signed_date':
        return formatDateRo(contract.signed_date);
      case 'contract.created_at':
        return formatDateRo(contract.created_at);
      case 'contract.parent_number':
        return side?.parentContract?.contract_number ?? null;
      case 'contract.parent_date': {
        const p = side?.parentContract;
        if (!p) return null;
        return formatDateRo(p.signed_date ?? p.created_at);
      }
      case 'contract.today':
        return safeFormatDate(new Date().toISOString(), 'dd.MM.yyyy');
      /**
       * Data ȘI ORA testului.
       *
       * Formularul cere „Data și Ora *" cu un selector de oră, o salvează, o
       * arată în aplicație — iar hârtia tipărea doar ziua. Pe formularul care
       * spune când a plecat mașina de pe platformă cu un străin la volan, ora
       * e jumătate din informație: dacă apare o amendă sau o zgârietură, „pe
       * 20 iulie" nu deosebește testul de dimineață de cel de după-amiază.
       */
      case 'contract.test_drive_date':
        return contract.test_drive_date
          ? // „ora" între apostrofi: în date-fns `o` şi `a` sunt simboluri de
            // format (ordinal, AM/PM), nu litere. Nescăpate, formatul crapă și
            // chip-ul se rezolvă la nimic — exact ce a prins testul.
            safeFormatDate(contract.test_drive_date, "dd MMMM yyyy, 'ora' HH:mm")
          : null;
      /**
       * Traseul, durata și kilometrajul la plecare.
       *
       * Erau trei rânduri de puncte tipărite în șablon, cu explicația „nu
       * există chip-uri pentru ele în v1". Între timp formularul de document
       * le cere (Traseu, Durată, Km start), baza le păstrează în coloane
       * proprii, iar aplicația le afișează în fișa documentului — doar hârtia
       * dată clientului rămăsese cu punctele. Nu lipseau datele, lipseau
       * chip-urile.
       */
      case 'contract.test_drive_route':
        return contract.test_drive_route || null;
      case 'contract.test_drive_duration':
        return contract.test_drive_duration != null
          ? formatDurataMinute(contract.test_drive_duration)
          : null;
      case 'contract.test_drive_km_start':
        return contract.test_drive_km_start != null
          ? `${formatNumberRo(contract.test_drive_km_start)} km`
          : null;

      // ── dealership.* (T1.4) ───────────────────────────────────
      case 'dealership.company_name':
        return side?.dealership?.company_name ?? null;
      case 'dealership.cui':
        return side?.dealership?.cui ? formatCui(side.dealership.cui) : null;
      case 'dealership.reg_commerce':
        return side?.dealership?.reg_commerce ?? null;
      case 'dealership.address':
        return side?.dealership?.address ?? null;
      case 'dealership.city':
        return side?.dealership?.city ?? null;
      case 'dealership.county':
        return side?.dealership?.county ?? null;
      case 'dealership.postal_code':
        return side?.dealership?.postal_code ?? null;
      case 'dealership.country':
        return side?.dealership?.country ?? null;
      /**
       * Sediul dealerului, scris ca adresa clientului — aceleași reguli, ca
       * cele două părți ale contractului să arate la fel.
       *
       * Înainte lipea coloanele una după alta și ieșea „Str. Test Nr. 1,
       * București, București, 400001, Romania": orașul de două ori (e și
       * județ), codul poștal fără să spună că e cod poștal, și țara, pe un
       * contract românesc între două firme românești.
       */
      case 'dealership.full_address': {
        const d = side?.dealership;
        if (!d) return null;
        const segmente = [
          // `address` e un singur câmp liber („Buzesti, nr.11"), nu coloane
          // separate ca la client — deci doar tipul arterei se completează.
          numeArtera(d.address),
          randLocalitate(d),
          taraDacaConteaza(d.country),
        ].filter(Boolean);
        return segmente.length > 0 ? segmente.join(', ') : null;
      }
      case 'dealership.phone':
        return side?.dealership?.phone ?? null;
      case 'dealership.email':
        return side?.dealership?.email ?? null;
      // Preambulul contractului cadru vorbește despre UN cont — cel principal,
      // adică primul din listă. Subsolul e cel care le tipărește pe toate.
      case 'dealership.iban': {
        const primary = dealershipPrimaryAccount(side);
        return primary ? formatIban(primary.iban) : null;
      }
      case 'dealership.bank_name':
        return dealershipPrimaryAccount(side)?.bank_name || null;
      case 'dealership.bank_branch':
        return dealershipPrimaryAccount(side)?.bank_branch ?? null;
      case 'dealership.vat_payer':
        return side?.dealership ? formatBool(side.dealership.vat_payer) : null;
      case 'dealership.representative_name':
        return side?.dealership?.representative_name ?? null;
      case 'dealership.representative_title':
        return side?.dealership?.representative_title ?? null;
      /**
       * Seria și numărul actului de identitate al reprezentantului.
       *
       * Le cere formularul ITL 054, cel care se depune la primărie. Până pe
       * 29 iulie 2026 rubrica ieșea cu puncte oricâte date ar fi avut dealerul
       * completate — nu exista coloană în bază. Un formular cu rubrici goale
       * poate fi refuzat la ghișeu.
       *
       * Când lipsesc, se tipărește spațiul de completat (`FILL_IN_BLANK`), nu
       * gol: pe hârtie trebuie să se vadă unde se scrie cu pixul, iar poarta
       * de pre-generare caută exact semnul ăsta.
       */
      case 'dealership.representative_id': {
        const d = side?.dealership;
        if (!d) return null;
        return `seria ${d.representative_id_series || FILL_IN_BLANK} nr. ${d.representative_id_number || FILL_IN_BLANK}`;
      }
      case 'dealership.website':
        return side?.dealership?.website ?? null;

      // ── agent.* (T1.4) ─────────────────────────────────────────
      // Per plan v2: per-agent signature uploads deferred — `agent.signature`
      // resolves to dealership-level signature for v1. Since image chips
      // also defer (HTML injection through ProseMirror text nodes is unsafe),
      // signature is not exposed via the picker for now; resolver is here
      // for forward-compat.
      case 'agent.full_name':
        return side?.agent?.full_name ?? null;
      case 'agent.email':
        return side?.agent?.email ?? null;
      case 'agent.phone':
        return side?.agent?.phone ?? null;

      default:
        return null;
    }
  };
}

/**
 * Stable catalog of all chips the picker offers. Mirrors the resolver
 * cases above — keep aligned. Image chips (`dealership.logo`,
 * `agent.signature`) intentionally NOT here in v1.
 *
 * Exported (plan review I12) so the default-template validity test can
 * assert every authored chip binding exists here.
 */
export const CHIP_CATALOG: ChipCatalogEntry[] = [
  { group: 'Client', sourceTable: 'customer', sourceField: 'full_name', label: 'Nume client' },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'signatory_name',
    label: 'Semnatar (PF / reprezentant PJ)',
  },
  { group: 'Client', sourceTable: 'customer', sourceField: 'first_name', label: 'Prenume' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'last_name', label: 'Nume' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'cnp', label: 'CNP' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'email', label: 'Email client' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'phone', label: 'Telefon client' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'address', label: 'Adresă completă' },
  // Adresa pe rubrici — pentru formularele tipizate, unde fiecare bucată are
  // căsuța ei și fraza compusă de `address` n-are unde încăpea.
  { group: 'Client', sourceTable: 'customer', sourceField: 'county', label: 'Județ client' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'city', label: 'Localitate client' },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'postal_code',
    label: 'Cod poștal client',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'street',
    label: 'Artera (stradă/bulevard/cale)',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'street_line',
    label: 'Adresa pe un rând (stradă, nr., bloc…)',
  },
  { group: 'Client', sourceTable: 'customer', sourceField: 'street_number', label: 'Număr' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'building', label: 'Bloc' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'staircase', label: 'Scara' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'floor', label: 'Etaj' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'apartment', label: 'Apartament' },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'company_name',
    label: 'Denumire firmă (gol la PF)',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'individual_name',
    label: 'Cumpărător persoană fizică (gol la firmă)',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'party_signature',
    label: 'Parte + semnatar (rând de semnătură)',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'id_full',
    label: 'C.I. (serie + număr)',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'id_issued_by',
    label: 'C.I. eliberat de',
  },
  { group: 'Client', sourceTable: 'customer', sourceField: 'iban', label: 'IBAN client' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'bank', label: 'Banca client' },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'driving_license',
    label: 'Permis conducere',
  },
  { group: 'Client', sourceTable: 'customer', sourceField: 'birth_date', label: 'Data nașterii' },
  { group: 'Client', sourceTable: 'customer', sourceField: 'cui', label: 'CUI client' },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'fiscal_id',
    label: 'CNP / CIF (PF / PJ)',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'reg_commerce',
    label: 'Reg. Com. client',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'representative',
    label: 'Reprezentant client',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'representative_name',
    label: 'Reprezentant client (doar numele)',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'party_identity',
    label: 'Identificare parte (PF/PJ)',
  },
  {
    group: 'Client',
    sourceTable: 'customer',
    sourceField: 'party_identity_block',
    label: 'Identificare parte — bloc pe rânduri (PF/PJ)',
  },

  { group: 'Mașină', sourceTable: 'car', sourceField: 'make_model_year', label: 'Mașină' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'vin', label: 'VIN' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'stock_number', label: 'Nr. stoc' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'make', label: 'Marca' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'model', label: 'Model' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'trim', label: 'Versiune' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'year', label: 'An fabricație' },
  {
    group: 'Mașină',
    sourceTable: 'car',
    sourceField: 'year_with_first_registration',
    label: 'An (prima înmatriculare)',
  },
  {
    group: 'Mașină',
    sourceTable: 'car',
    sourceField: 'first_registration_date',
    label: 'Data primei înmatriculări',
  },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'color', label: 'Culoare' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'vat_regime', label: 'Regim TVA' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'engine_serial', label: 'Serie motor' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'mileage', label: 'Rulaj' },
  {
    group: 'Mașină',
    sourceTable: 'car',
    sourceField: 'engine_capacity',
    label: 'Capacitate cilindrică',
  },
  {
    group: 'Mașină',
    sourceTable: 'car',
    sourceField: 'engine_capacity_cm3',
    label: 'Capacitate cilindrică (cm³)',
  },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'fuel_type', label: 'Combustibil' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'battery', label: 'Baterie' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'horsepower', label: 'Putere' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'transmission', label: 'Transmisie' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'body_type', label: 'Caroserie' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'drivetrain', label: 'Tracțiune' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'co2_emissions', label: 'Emisii CO2' },
  {
    group: 'Mașină',
    sourceTable: 'car',
    sourceField: 'emission_standard',
    label: 'Normă de poluare',
  },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'itp_expiry_date', label: 'Expirare ITP' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'civ_series', label: 'Serie CIV' },
  {
    group: 'Mașină',
    sourceTable: 'car',
    sourceField: 'registration_number',
    label: 'Nr. înmatriculare',
  },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'features', label: 'Dotări' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'documents', label: 'Acte mașină' },
  { group: 'Mașină', sourceTable: 'car', sourceField: 'list_price', label: 'Preț de listă' },

  { group: 'Vânzare', sourceTable: 'sale', sourceField: 'sale_price', label: 'Preț' },
  { group: 'Vânzare', sourceTable: 'sale', sourceField: 'discount', label: 'Reducere' },
  { group: 'Vânzare', sourceTable: 'sale', sourceField: 'down_payment', label: 'Avans' },
  {
    group: 'Vânzare',
    sourceTable: 'sale',
    sourceField: 'remaining_payment',
    label: 'Rest de plată',
  },
  { group: 'Vânzare', sourceTable: 'sale', sourceField: 'payment_method', label: 'Metodă plată' },
  { group: 'Vânzare', sourceTable: 'sale', sourceField: 'bnr_rate', label: 'Curs BNR' },
  {
    group: 'Vânzare',
    sourceTable: 'sale',
    sourceField: 'lei_rate_source',
    label: 'Sursă curs valutar',
  },
  { group: 'Vânzare', sourceTable: 'sale', sourceField: 'price_lei', label: 'Preț în lei' },
  {
    group: 'Vânzare',
    sourceTable: 'sale',
    sourceField: 'price_lei_words',
    label: 'Preț în litere (lei)',
  },

  {
    group: 'Contract',
    sourceTable: 'contract',
    sourceField: 'contract_number',
    label: 'Nr. contract',
  },
  {
    group: 'Contract',
    sourceTable: 'contract',
    sourceField: 'signed_date',
    label: 'Data semnării',
  },
  { group: 'Contract', sourceTable: 'contract', sourceField: 'created_at', label: 'Data emiterii' },
  {
    group: 'Contract',
    sourceTable: 'contract',
    sourceField: 'parent_number',
    label: 'Nr. contract părinte',
  },
  {
    group: 'Contract',
    sourceTable: 'contract',
    sourceField: 'parent_date',
    label: 'Data contract părinte',
  },
  { group: 'Contract', sourceTable: 'contract', sourceField: 'today', label: 'Data curentă' },
  {
    group: 'Contract',
    sourceTable: 'contract',
    sourceField: 'offer_benefits',
    // Eticheta E placeholder-ul: un chip nerezolvat se tipărește ca „[etichetă]",
    // deci textul de aici e ce citește agentul pe hârtie cât timp rubrica e
    // goală. Scris ca instrucțiune, nu ca titlu.
    label: 'Beneficii incluse în preț — enumeră (garanție, revizii, transport…)',
  },
  {
    group: 'Contract',
    sourceTable: 'contract',
    sourceField: 'test_drive_date',
    label: 'Data și ora test drive',
  },
  {
    group: 'Contract',
    sourceTable: 'contract',
    sourceField: 'test_drive_route',
    label: 'Traseu test drive',
  },
  {
    group: 'Contract',
    sourceTable: 'contract',
    sourceField: 'test_drive_duration',
    label: 'Durată test drive',
  },
  {
    group: 'Contract',
    sourceTable: 'contract',
    sourceField: 'test_drive_km_start',
    label: 'Kilometraj la plecare',
  },

  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'company_name', label: 'Firma' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'cui', label: 'CUI' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'reg_commerce', label: 'Reg. comerț' },
  {
    group: 'Dealer',
    sourceTable: 'dealership',
    sourceField: 'full_address',
    label: 'Adresă completă',
  },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'address', label: 'Adresă' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'city', label: 'Oraș' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'county', label: 'Județ' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'postal_code', label: 'Cod poștal' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'phone', label: 'Telefon firma' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'email', label: 'Email firma' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'iban', label: 'IBAN' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'bank_name', label: 'Banca' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'bank_branch', label: 'Sucursală' },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'vat_payer', label: 'Plătitor TVA' },
  {
    group: 'Dealer',
    sourceTable: 'dealership',
    sourceField: 'representative_name',
    label: 'Reprezentant legal',
  },
  {
    group: 'Dealer',
    sourceTable: 'dealership',
    sourceField: 'representative_id',
    label: 'Act identitate reprezentant',
  },
  {
    group: 'Dealer',
    sourceTable: 'dealership',
    sourceField: 'representative_title',
    label: 'Funcție reprezentant',
  },
  { group: 'Dealer', sourceTable: 'dealership', sourceField: 'website', label: 'Website' },

  { group: 'Agent', sourceTable: 'agent', sourceField: 'full_name', label: 'Nume agent' },
  { group: 'Agent', sourceTable: 'agent', sourceField: 'email', label: 'Email agent' },
  { group: 'Agent', sourceTable: 'agent', sourceField: 'phone', label: 'Telefon agent' },
];

export function DocumentVariablesProvider({
  contract,
  sideData,
  bnr,
  children,
}: {
  contract: Contract;
  /** T1.4 — optional side data (dealership + agent + parent contract). null during loading. */
  sideData?: DocumentVariablesSideData | null;
  /** Official BNR legal rate (`useBnrRate`). null/absent ⇒ lei chips stay unresolved. */
  bnr?: BnrRate | null;
  children: ReactNode;
}) {
  const value = useMemo<DocumentVariablesAPI>(() => {
    const leiRate = computeContractLeiRate(contract, bnr ?? null);
    const resolver = buildResolver(contract, sideData ?? null, bnr ?? null, leiRate);
    return {
      resolve: resolver,
      catalog: CHIP_CATALOG,
      leiRate,
      dateleDealeruluiGata: sideData?.dealership != null,
    };
  }, [contract, sideData, bnr]);
  return (
    <DocumentVariablesContext.Provider value={value}>{children}</DocumentVariablesContext.Provider>
  );
}

export function useDocumentVariables(): DocumentVariablesAPI {
  const ctx = useContext(DocumentVariablesContext);
  if (!ctx) {
    return { resolve: () => null, catalog: [], leiRate: null, dateleDealeruluiGata: false };
  }
  return ctx;
}
