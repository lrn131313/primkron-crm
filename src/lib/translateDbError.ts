/**
 * Translate common English DB trigger/constraint error messages to Romanian.
 * Returns the original message if no translation is found.
 */
// Order matters: more specific constraint names MUST come before the generic
// "duplicate key" fallback. Iteration uses insertion order.
const ERROR_MAP: Record<string, string> = {
  'PDI not completed': 'PDI (inspecția pre-livrare) nu este finalizată',
  'Detailing not completed': 'Detailing-ul nu este finalizat',
  'RCA not issued': 'RCA nu a fost emisă',
  'Invoice not issued': 'Factura nu a fost emisă',
  'Plates not done': 'Numerele nu au fost înmatriculate',
  'Handover not signed': 'Procesul verbal nu a fost semnat',
  'Payment not complete': 'Plata nu este completă',
  idx_sales_unique_active_car:
    'Această mașină are deja o vânzare activă pentru alt client. Anulează sau finalizează vânzarea existentă înainte de a marca acest deal drept câștigat.',
  'duplicate key value violates unique constraint': 'Înregistrare duplicată — verificați datele',
  'violates foreign key constraint': 'Nu se poate șterge — există înregistrări asociate',
  'violates check constraint': 'Valoare invalidă — verificați câmpurile',
  'null value in column': 'Câmp obligatoriu lipsă',
};

export function translateDbError(msg: string): string {
  for (const [en, ro] of Object.entries(ERROR_MAP)) {
    if (msg.includes(en)) return ro;
  }
  return msg;
}
