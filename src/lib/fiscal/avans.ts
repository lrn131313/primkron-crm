/**
 * Avansul, aşa cum îl vrea contabilul dealerului.
 *
 * # Regula, în trei propoziţii
 *
 * Banii încasaţi ÎNAINTE de livrare sunt avans şi se facturează, cu TVA.
 * Când vine livrarea, **factura de avans se stornează întreagă**, ca document
 * separat. Abia apoi se emite factura finală, pe valoarea completă a maşinii,
 * la cursul din ziua ei.
 *
 * Comparaţie: nu tai din nota de plată cât ai dat aconto. Rupi chitanţa de
 * aconto şi scrii nota întreagă, de la zero.
 *
 * # Ce s-a schimbat, şi de ce contează
 *
 * Modelul dinainte (4 aug 2026) făcea altfel: o singură factură finală, cu
 * avansul stornat ca LINIE dedesubt, iar avansul îşi păstra cursul lui —
 * citând normele metodologice pct. 35 alin. (2), care spun că la avansuri
 * cursul de la încasare „rămâne neschimbat la data definitivării operaţiunii".
 * Un dosar cu avans în august şi livrare în octombrie avea deci DOUĂ cursuri.
 *
 * Contabilul dealerului a cerut altceva (9 aug 2026, prin owner):
 *
 *   „Pe factura finală nu apare linie de avans, complicăm lucrurile în acest
 *    mod. Cel mai simplu este să stornezi factura/facturile de avans încasate
 *    iar după această operaţiune să facturezi final valoarea autoturismului.
 *    În ceea ce priveşte cursul de schimb leu-euro, folosim cursul din ziua
 *    facturării finale."
 *
 * Varianta lui se ţine singură, şi e chiar mai curată: dacă avansul e stornat
 * INTEGRAL, el nu mai există fiscal — deci n-are ce să mai fie „definitivat",
 * iar problema celor două cursuri dispare de la sine.
 *
 * # 🟥 La storno NU există curs
 *
 * Owner, întrebat direct: „Nu există curs la stornare. Dacă am facturat 50.000
 * lei cu TVA, stornăm 50.000 lei cu TVA."
 *
 * Adică stornul **copiază documentul original cu minus**, nu recalculează
 * nimic. Aşa face deja `create_storno_invoice` din bază — păstrează cursul ŞI
 * regimul originalei — deci acolo n-a fost nimic de schimbat.
 *
 * De-aia modulul ăsta nu mai are nicio funcţie de conversie: nu mai e nimic de
 * convertit. A rămas doar paza care ţine ordinea corectă.
 *
 * # Ce se poate strica, şi ce apără fişierul ăsta
 *
 * Owner a ales DOUĂ butoane separate — stornează întâi, facturează după — ca
 * să aibă control. Preţul controlului e că pasul 1 se poate uita, iar atunci
 * clientul primeşte două facturi pentru aceiaşi bani: avansul, nestornat, plus
 * factura finală pe toată valoarea.
 *
 * Paza de mai jos e plasa pentru exact ziua aia.
 */

/** O factură de avans, cât o ştie paza. */
export interface FacturaDeAvans {
  id: string;
  invoice_number: string;
  /** Totalul cu TVA, în moneda facturii. */
  total_with_vat: number;
  /** `true` dacă există deja o factură de storno care o anulează. */
  stornata: boolean;
}

export interface VerdictFacturaFinala {
  /** Se poate emite factura finală? */
  sePoate: boolean;
  /** Facturile de avans care mai trebuie stornate. Gol când `sePoate`. */
  deStornatIntai: FacturaDeAvans[];
  /** Mesajul pentru om. `null` când nu e nimic de spus. */
  motiv: string | null;
}

/**
 * Se poate emite factura finală pentru vânzarea asta?
 *
 * NU, cât timp există o factură de avans nestornată — altfel clientul e
 * facturat de două ori pentru aceiaşi bani.
 *
 * Paza nu ia controlul înapoi de la om: îi cere doar să facă paşii în ordinea
 * pe care a stabilit-o el însuşi (întâi stornul, apoi finala).
 */
export function poateEmiteFacturaFinala(avansuri: FacturaDeAvans[]): VerdictFacturaFinala {
  const deStornatIntai = avansuri.filter((a) => !a.stornata);

  if (deStornatIntai.length === 0) {
    return { sePoate: true, deStornatIntai: [], motiv: null };
  }

  const numere = deStornatIntai.map((a) => a.invoice_number).join(', ');
  const motiv =
    deStornatIntai.length === 1
      ? `Stornează întâi factura de avans ${numere}. Altfel clientul e facturat de două ori pentru aceiaşi bani.`
      : `Stornează întâi facturile de avans ${numere}. Altfel clientul e facturat de două ori pentru aceiaşi bani.`;

  return { sePoate: false, deStornatIntai, motiv };
}

/**
 * Cât s-a facturat deja ca avans şi NU s-a stornat, în moneda facturilor.
 *
 * Se arată pe ecran ca omul să vadă de ce e oprit, cu o cifră, nu doar cu un
 * mesaj. Un avans stornat nu se numără — el nu mai există.
 */
export function avansNestornat(avansuri: FacturaDeAvans[]): number {
  const suma = avansuri
    .filter((a) => !a.stornata)
    .reduce((total, a) => total + (a.total_with_vat ?? 0), 0);
  return Math.round(suma * 100) / 100;
}
