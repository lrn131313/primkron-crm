/**
 * Durata unui test drive, scrisă pentru om.
 *
 * Baza o ține în minute, un singur număr: 45, 90, 120. Pe ecran și pe hârtie
 * „90" singur nu spune nimic — „1h 30min" spune. Regula e cea care era deja
 * folosită în fișa mașinii și în fișa clientului; funcția asta e doar locul
 * unde stă o singură dată, în loc de trei copii identice.
 */
export function formatDurataMinute(minutes: number | null | undefined): string | null {
  if (minutes == null) return null;
  if (minutes < 60) return `${minutes} min`;
  const ore = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${ore}h ${rest}min` : `${ore}h`;
}
