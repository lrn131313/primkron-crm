/** Numărul și substantivul, acordate româneşte.
 *
 * Româna are TREI forme, nu două: **1 mașină**, **11 mașini**, **22 de
 * mașini**. De la 20 în sus (adică restul împărțirii la 100 e 0 sau ≥ 20) se
 * intercalează „de".
 *
 * Fără regula asta mesajele ies „1 mașini" sau „22 mașini" — corect ca număr,
 * strâmb ca vorbă. Un dealer care citește „1 mașini șterse" pe ecran vede
 * imediat că vorbește cu o mașinărie.
 *
 * Aceeași regulă e scrisă și în `scripts/verifica-ce-pierzi-la-stergere.py`,
 * pentru rapoartele din terminal.
 */
export function cate(n: number, unul: string, multe: string): string {
  if (n === 1) return `${n} ${unul}`;
  const rest = Math.abs(n) % 100;
  if (rest === 0 || rest >= 20) return `${n} de ${multe}`;
  return `${n} ${multe}`;
}
