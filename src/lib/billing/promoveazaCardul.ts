import { supabase } from '@/integrations/supabase/client';

/**
 * Cere serverului să facă din cardul tocmai confirmat cardul implicit.
 *
 * Se cheamă din două locuri, fiindcă drumul se poate rupe în două:
 * - din dialogul de card, când banca n-a cerut confirmare suplimentară;
 * - din ecranul „Plan și facturare", când banca a cerut-o și browserul a
 *   plecat de pe pagină (vezi {@link citesteIntoarcereaDeLaBanca}).
 *
 * 🟥 Semnul de recunoaștere e un CUVÂNT (`fel`), nu un da/nu. Proiectul are
 * `strict: false` în `tsconfig.app.json`, iar fără el TypeScript refuză să
 * deosebească cele două variante după `true`/`false` — deci `rezultat.motiv`
 * nu s-ar compila, deși omului i se pare limpede. Cu un cuvânt, merge.
 * Probat pe 7 aug 2026.
 */
export type RezultatPromovare = { fel: 'reusit' } | { fel: 'refuzat'; motiv: string };

/**
 * Scoate motivul REAL, pe care l-a scris serverul.
 *
 * Fără asta, orice refuz al serverului ajunge la om ca „Edge Function returned
 * a non-2xx status code" — adevărat, dar inutil. Biblioteca Supabase pune
 * corpul răspunsului într-un `Response` agățat de eroare, nu în date; dacă nu-l
 * despachetezi, mesajul scris cu grijă pe server nu se vede niciodată.
 */
async function motivulServerului(eroare: unknown): Promise<string | null> {
  const context = (eroare as { context?: unknown })?.context;
  if (!(context instanceof Response)) return null;
  try {
    const corp = await context.clone().json();
    const mesaj = (corp as { error?: unknown })?.error;
    return typeof mesaj === 'string' && mesaj ? mesaj : null;
  } catch {
    return null;
  }
}

export async function promoveazaCardul(setupIntentId: string): Promise<RezultatPromovare> {
  const { error } = await supabase.functions.invoke('create-setup-intent', {
    body: { action: 'promoveaza', setup_intent_id: setupIntentId },
  });

  if (!error) return { fel: 'reusit' };

  const motiv = await motivulServerului(error);
  return {
    fel: 'refuzat',
    motiv: motiv ?? 'Cardul nu a putut fi setat ca implicit. Încearcă din nou.',
  };
}
