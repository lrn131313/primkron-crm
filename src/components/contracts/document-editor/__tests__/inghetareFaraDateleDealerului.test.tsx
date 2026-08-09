import { renderHook } from '@testing-library/react';
import type { JSONContent } from '@tiptap/core';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import {
  buildResolver,
  DocumentVariablesProvider,
  useDocumentVariables,
} from '@/components/contracts/document-editor/documentVariablesContext';
import { freezeChips } from '@/components/contracts/document-editor/freezeChips';
import type { Contract } from '@/hooks/useContracts';
import type { DocumentVariablesSideData } from '@/hooks/useDocumentVariablesData';
import { FILL_IN_BLANK } from '@/lib/documentFieldMarkers';

/**
 * Capcana: „Marchează generat" apăsat înainte să vină datele dealerului.
 *
 * Datele dealerului (denumire, CUI, reg. comerț, adresă, conturi, semnatar) nu
 * stau pe rândul documentului — se aduc separat, cu o interogare. Până vine
 * răspunsul, resolverul n-are ce răspunde și întoarce gol pentru fiecare.
 *
 * „Marchează generat" e punctul fără întoarcere: îngheață pe hârtie exact ce
 * întoarce resolverul ÎN CLIPA AIA. Dacă e apăsat cât timp datele n-au sosit,
 * tot antetul dealerului se tipărește „—" pe documentul care pleacă la client.
 *
 * Fereastra nu e teoretică și se lărgește: cheia interogării conține
 * `parent_contract_id` (`useDocumentVariablesData.ts`), deci ORICE schimbare a
 * contractului-părinte — inclusiv o legare făcută de un coleg din altă parte —
 * pornește o interogare nouă. Fără `placeholderData`, între cele două
 * răspunsuri datele dealerului sunt `undefined`, adică golul de mai jos.
 *
 * Testul ăsta NU verifică o reparație; descrie PERICOLUL, ca reparația să aibă
 * ce apăra. Reparația e în două părți: se păstrează răspunsul anterior cât timp
 * vine cel nou, ȘI se refuză înghețarea cât timp antetul e gol.
 */

const CONTRACT = {
  id: 'doc-1',
  document_type: 'cvc_cadru',
  status: 'draft',
  customer: null,
  car: null,
} as unknown as Contract;

const chip = (sourceTable: string, sourceField: string, label: string): JSONContent => ({
  type: 'contractVariable',
  attrs: { sourceTable, sourceField, label, frozenText: null },
});

const ANTETUL_DEALERULUI: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        chip('dealership', 'company_name', 'Firma'),
        chip('dealership', 'cui', 'CUI'),
        chip('dealership', 'reg_commerce', 'Reg. comerț'),
        chip('dealership', 'full_address', 'Adresă completă'),
        chip('dealership', 'representative_name', 'Reprezentant legal'),
      ],
    },
  ],
};

const texteleInghetate = (doc: JSONContent): (string | null)[] =>
  (doc.content?.[0]?.content ?? []).map((n) => (n.attrs?.frozenText ?? null) as string | null);

const DATE_COMPLETE = {
  dealership: {
    company_name: 'Test Dealership SRL',
    cui: 'RO12345678',
    reg_commerce: 'J40/1234/2019',
    address: 'Str. Test Nr. 1',
    city: 'București',
    county: 'București',
    postal_code: '400001',
    country: 'Romania',
    representative_name: 'Andrei Popescu',
  },
  agent: null,
  parentContract: null,
} as unknown as DocumentVariablesSideData;

describe('înghețarea fără datele dealerului', () => {
  it('cu datele sosite, antetul se îngheață cu valorile reale', () => {
    const r = buildResolver(CONTRACT, DATE_COMPLETE, null, null);
    expect(texteleInghetate(freezeChips(ANTETUL_DEALERULUI, r))).toEqual([
      'Test Dealership SRL',
      'RO12345678',
      'J40/1234/2019',
      'Str. Test Nr. 1, București, cod poștal 400001',
      'Andrei Popescu',
    ]);
  });

  it('PERICOLUL: fără ele, tot antetul se îngheață ca spațiu de completat', () => {
    // `null` e exact ce primește provider-ul cât timp interogarea e în zbor.
    //
    // Marcajul s-a schimbat pe 9 aug 2026 („—" → `FILL_IN_BLANK`), pericolul nu:
    // antetul dealerului — denumire, CUI, reg. comerț — nu e ceva ce se
    // completează de mână la semnare. Un contract care iese cu firma vânzătoare
    // necompletată e la fel de nefolositor sub oricare dintre cele două semne.
    const r = buildResolver(CONTRACT, null, null, null);
    const inghetate = texteleInghetate(freezeChips(ANTETUL_DEALERULUI, r));
    expect(inghetate).toEqual(Array(5).fill(FILL_IN_BLANK));
    // Și e ireversibil pe hârtie: PDF-ul se randează din corpul înghețat.
    expect(inghetate.every((t) => t === FILL_IN_BLANK)).toBe(true);
  });

  it('golul e al DATELOR, nu al documentului — dovada că nu-i o eroare de șablon', () => {
    // Același document, aceleași chip-uri: doar sursa lipsește. Dacă cineva
    // „repară" golul umblând la șablon, repară lucrul greșit.
    const cuDate = texteleInghetate(
      freezeChips(ANTETUL_DEALERULUI, buildResolver(CONTRACT, DATE_COMPLETE, null, null))
    );
    const faraDate = texteleInghetate(
      freezeChips(ANTETUL_DEALERULUI, buildResolver(CONTRACT, null, null, null))
    );
    expect(cuDate).not.toEqual(faraDate);
    expect(cuDate.some((t) => t === FILL_IN_BLANK)).toBe(false);
  });
});

/**
 * Steagul care ține butonul „Confirmă" apăsat pe pauză.
 *
 * `DocumentActions` îl citește în două locuri — dezactivează butonul ȘI se
 * întoarce din `handleGenerate` dacă e fals — pentru că un buton dezactivat
 * apără de un clic, nu de o comandă pornită dinainte.
 */
describe('dateleDealeruluiGata', () => {
  const cu = (sideData: DocumentVariablesSideData | null) => {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <DocumentVariablesProvider contract={CONTRACT} sideData={sideData} bnr={null}>
        {children}
      </DocumentVariablesProvider>
    );
    return renderHook(() => useDocumentVariables(), { wrapper }).result.current;
  };

  it('e fals cât timp interogarea e în zbor', () => {
    expect(cu(null).dateleDealeruluiGata).toBe(false);
  });

  it('e fals și când răspunsul a venit gol — nu doar când lipsește', () => {
    const faraFirma = { dealership: null, agent: null, parentContract: null };
    expect(cu(faraFirma as unknown as DocumentVariablesSideData).dateleDealeruluiGata).toBe(false);
  });

  it('devine adevărat abia când antetul chiar are ce tipări', () => {
    expect(cu(DATE_COMPLETE).dateleDealeruluiGata).toBe(true);
  });

  it('fără provider e fals — se refuză înghețarea, nu se presupune că e bine', () => {
    expect(renderHook(() => useDocumentVariables()).result.current.dateleDealeruluiGata).toBe(
      false
    );
  });
});
