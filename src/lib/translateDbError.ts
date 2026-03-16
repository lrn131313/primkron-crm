/**
 * Translate common English DB trigger/constraint error messages to Romanian.
 * Returns the original message if no translation is found.
 */
const ERROR_MAP: Record<string, string> = {
  'PDI not completed': 'PDI (inspecția pre-livrare) nu este finalizată',
  'Detailing not completed': 'Detailing-ul nu este finalizat',
  'RCA not issued': 'RCA nu a fost emisă',
  'Invoice not issued': 'Factura nu a fost emisă',
  'Plates not done': 'Numerele nu au fost înmatriculate',
  'Handover not signed': 'Procesul verbal nu a fost semnat',
  'Payment not complete': 'Plata nu este completă',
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
