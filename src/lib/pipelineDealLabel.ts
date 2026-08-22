import type { PipelineDeal } from '@/hooks/usePipeline';

export function getDealCustomerName(deal: PipelineDeal): string {
  if (!deal.customer) return '—';
  if (deal.customer.customer_type === 'business') {
    return deal.customer.company_name || '—';
  }
  return `${deal.customer.first_name || ''} ${deal.customer.last_name || ''}`.trim() || '—';
}

export function getDealTitle(deal: PipelineDeal): string {
  if (deal.deal_name?.trim()) return deal.deal_name.trim();
  const customerName = getDealCustomerName(deal);
  /* Rezerva de titlu ţine şi după ce maşina pleacă: notiţa lead-ului spune tot
     ce trebuie ca omul să recunoască rândul în listă. */
  const carLabel =
    `${deal.car?.make ?? deal.car_make ?? ''} ${deal.car?.model ?? deal.car_model ?? ''}`.trim();

  if (customerName !== '—' && carLabel) return `${customerName} - ${carLabel}`;
  if (customerName !== '—') return customerName;
  if (carLabel) return carLabel;
  return 'Lead fără titlu';
}

/** Cum se citeşte maşina scrisă pe un lead. */
export interface MasinaDeLead {
  /** Ce se scrie pe ecran. */
  text: string;
  /**
   *   `vie`      — maşina e în stoc, se arată din fişa ei;
   *   `notata`   — maşina a fost ştearsă, se arată notiţa lead-ului;
   *   `nealeasa` — nu s-a ales nicio maşină. Stare LEGITIMĂ: omul sună întâi,
   *                maşina se alege pe urmă (1 lead măsurat aşa). De-aia scrie
   *                „nicio maşină aleasă", nu „date lipsă" — n-ar fi cinstit să
   *                acuzăm de rubrică necompletată o rubrică opţională.
   */
  fel: 'vie' | 'notata' | 'nealeasa';
}

export const MASINA_NEALEASA = 'nicio mașină aleasă';

/**
 * Ce maşină voia clientul — şi după ce maşina a plecat din stoc.
 *
 * # Ce se vedea
 *
 * Ştergi o maşină. Lead-urile care o cereau rămân, dar scriu „Model: —". Nu mai
 * ştii ce voia omul, deci nu mai ştii ce să-i oferi. Măsurat 22 aug 2026, în
 * tranzacţie anulată: am şters „Volvo XC40 (2024)" şi lead-ul „SC Imobiliare
 * Vest SRL - Volvo XC40" a rămas fără nici marcă, nici model, nici an pe
 * coloane.
 *
 * Comparaţie: clientul a cerut „un Volvo albastru". Maşina s-a vândut şi a ieşit
 * din curte. Dacă nu ţi-ai notat nimic, mâine nu mai ai ce să-i arăţi.
 *
 * # Cele trei cazuri, scrise pe faţă
 *
 * Liniuţa („—") nu spune nimic: acelaşi semn pentru „maşina a fost ştearsă" şi
 * pentru „nu s-a ales niciuna". Sunt lucruri diferite şi nu se scriu la fel.
 */
export function masinaDeLead(deal: {
  car?: { make: string; model: string; year: number } | null;
  car_make?: string | null;
  car_model?: string | null;
  car_year?: number | null;
}): MasinaDeLead {
  if (deal.car) {
    return { text: `${deal.car.make} ${deal.car.model} (${deal.car.year})`, fel: 'vie' };
  }

  const notat = [deal.car_make, deal.car_model]
    .map((p) => (p ?? '').trim())
    .filter(Boolean)
    .join(' ');

  if (notat) {
    const an = deal.car_year ? ` (${deal.car_year})` : '';
    return { text: `${notat}${an} · mașină ștearsă`, fel: 'notata' };
  }

  return { text: MASINA_NEALEASA, fel: 'nealeasa' };
}
