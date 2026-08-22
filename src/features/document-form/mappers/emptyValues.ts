import { format } from 'date-fns';
import type { DocumentFormData } from '@/features/document-form/schema';
import type { ContractType } from '@/hooks/useContracts';

export function emptyValues(defaults?: {
  document_type?: ContractType;
  customer_id?: string;
  car_id?: string;
  sale_price?: number;
  /** Programarea din care se tipărește acordul de test drive. Vezi mai jos. */
  test_drive_id?: string;
  /** Profilul celui logat — devine agentul implicit. Vezi mai jos. */
  profile_id?: string;
}): DocumentFormData {
  return {
    document_type: defaults?.document_type ?? 'oferta',
    // Vânzarea-sursă: se alege din primul câmp al ecranului, nu se moștenește.
    // Când documentul se deschide dintr-un context care ȘTIE vânzarea (pagina
    // vânzării), acela o va trimite ca `defaults` — deocamdată intră gol.
    sale_id: '',
    // Programarea de test drive — spre deosebire de vânzare, ASTA se poate
    // moșteni: „Emite acordul" de pe fișa test drive-ului deschide formularul
    // cu ea deja aleasă. Pe orice alt tip de document rămâne goală şi nimeni
    // n-o cere.
    test_drive_id: defaults?.test_drive_id ?? '',
    customer_id: defaults?.customer_id ?? '',
    car_id: defaults?.car_id ?? '',
    // Agentul implicit e cel care face documentul. Modulul de test drive
    // făcea deja asta; formularul de documente lăsa câmpul gol, iar formularul
    // de test drive tipărit ieșea cu „Reprezentant: —" și cu „în prezența
    // reprezentantului societății: —" — o hârtie care spune că nu știm cine
    // de la noi a fost de față. Rămâne schimbabil din listă.
    assigned_agent_id: defaults?.profile_id ?? '',
    // Prețul de listă se moștenește de pe mașină în DateTab, când mașina e
    // selectată — aici nu avem încă rândul ei.
    list_price: undefined,
    sale_price: defaults?.sale_price,
    down_payment: undefined,
    discount: undefined,
    payment_method: 'cash',
    lei_rate_mode: 'bnr',
    lei_manual_rate: undefined,
    // Defaults to TODAY (2026-07-25). Left empty, the `contract.signed_date`
    // chip printed „—" on the document handed to the client — every default
    // template has a „Data:" line. Local date, not toISOString(), so an evening
    // in UTC+3 doesn't stamp tomorrow. Editable; edit mode keeps whatever the
    // document already has (see contractToFormValues) — we don't stamp a date
    // onto an existing document just because someone opened it.
    signed_date: format(new Date(), 'yyyy-MM-dd'),
    test_drive_date: '',
    test_drive_route: '',
    test_drive_duration: undefined,
    test_drive_km_start: undefined,
    test_drive_km_end: undefined,
    generate_anexa_spec: false,
    generate_gdpr: false,
    generate_pvr: false,
  };
}
