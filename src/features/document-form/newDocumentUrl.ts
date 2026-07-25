/**
 * Builds the `/documente/nou` URL with the prefill params the wizard actually
 * reads (`DocumentFormPage`): `type`, `customerId`, `carId`, `salePrice`, `tab`.
 *
 * Exists because a call site can silently pass a parameter the wizard ignores:
 * Pipeline sent `?dealId=` for months and „Generează ofertă" opened an empty
 * form (there is no `contracts.deal_id` to link either). Keeping the param
 * names in one typed place makes that mistake a compile error.
 *
 * `salePrice` is EUR — same unit as `contracts.sale_price`. Do not pass a lei
 * amount through it.
 */
export interface NewDocumentUrlParams {
  type?: string;
  customerId?: string | null;
  carId?: string | null;
  salePrice?: number | null;
  tab?: string;
}

export function buildNewDocumentUrl(params: NewDocumentUrlParams = {}): string {
  const search = new URLSearchParams();
  if (params.type) search.set('type', params.type);
  if (params.customerId) search.set('customerId', params.customerId);
  if (params.carId) search.set('carId', params.carId);
  // 0 would prefill a price the schema rejects anyway — leave the field empty
  // so the dealer fills a real one.
  if (params.salePrice != null && params.salePrice > 0) {
    search.set('salePrice', String(params.salePrice));
  }
  if (params.tab) search.set('tab', params.tab);

  const query = search.toString();
  return query ? `/documente/nou?${query}` : '/documente/nou';
}
