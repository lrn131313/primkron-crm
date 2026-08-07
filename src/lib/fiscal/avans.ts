/**
 * Regularizarea avansurilor la livrare.
 *
 * # Ce rezolvă
 *
 * Clientul dă un avans în august și ridică mașina în septembrie. Între cele două
 * zile cursul BNR se mișcă. Legea spune că partea plătită în august rămâne
 * socotită la cursul din august: normele metodologice pct. 35 alin. (2) —
 * cursul de la încasarea avansului „va rămâne neschimbat la data definitivării
 * operațiunii". Norma dă chiar exemplul cu un automobil.
 *
 * Deci **un dosar cu avans și livrare în luni diferite are legal DOUĂ cursuri**,
 * iar baza de TVA nu e „prețul întreg × cursul livrării".
 *
 * # Cele două cifre, și de ce se arată amândouă
 *
 * `bazaLei` e adevărul: suma bucăților, fiecare la cursul evenimentului ei.
 * `bazaLeiLaCursulLivrarii` e cifra la care se așteaptă oricine socotește din
 * cap. Diferența dintre ele are un nume — **efect de curs** — și nu e nici
 * venit, nici greșeală (normele pct. 35 alin. (3): diferența de curs nu se
 * facturează). Se arată ca dealerul să nu creadă că aplicația a greșit.
 *
 * # Cum arată factura finală
 *
 * NU se facturează doar restul. Se emite factura întreagă, cu avansul stornat
 * dedesubt (normele pct. 95 alin. (2)) — ca nota de plată la restaurant unde ai
 * dat aconto: primești nota completă, cu „minus acontul" la final.
 *
 * Factura finală e un singur document, denominat la cursul livrării, deci și
 * linia de storno se convertește la **cursul livrării**. Partea de august
 * rămâne înghețată acolo unde a fost declarată — pe factura de avans, care nu se
 * mai atinge niciodată. Adunând cele două documente iese exact cifra legală.
 *
 * ⚠️ A storna avansul la cursul LUI pe factura finală ar readuce total greșit
 * (cel naiv). Regula „avansul își păstrează cursul" se respectă prin faptul că
 * factura de avans nu se remăsoară, nu prin cursul liniei de storno.
 *
 * # Ce NU acoperă modulul
 *
 * Regimul de marjă (art. 312) cu avans — nu există sursă ANAF. Vezi nota din
 * `regimMarja.ts` și memoria proiectului: se cere soluție fiscală anticipată
 * înainte de a emite așa ceva.
 */

/** Un avans deja facturat, cu cursul lui înghețat. */
export interface AvansFacturat {
  /** Suma, în moneda facturii (de regulă EUR). */
  sumaValuta: number;
  /** Cursul BNR înghețat la emiterea facturii de avans. */
  curs: number;
}

export interface CereRegularizare {
  /** Baza totală a livrării, în moneda facturii. */
  totalValuta: number;
  /** Avansurile deja facturate pentru aceeași livrare. */
  avansuri: AvansFacturat[];
  /** Cursul BNR la data livrării — cel al facturii finale. */
  cursLivrare: number;
}

export interface Regularizare {
  /** Se facturează totalul întreg, nu restul. */
  totalValuta: number;
  /** Suma stornată pe factura finală, în valută. */
  stornatValuta: number;
  /** Ce rămâne efectiv de încasat, în valută. */
  netValuta: number;

  /** Cât s-a declarat deja, în lei, pe facturile de avans. */
  avansuriLei: number;
  /** Valoarea liniei de storno de pe factura finală, în lei (la cursul livrării). */
  stornatLeiPeFacturaFinala: number;
  /** Ce declară factura finală, în lei. */
  netLei: number;

  /** 🟥 Baza legală: suma pe evenimente fiscale. */
  bazaLei: number;
  /** Cifra naivă, „totul la cursul livrării". Se arată doar ca reper. */
  bazaLeiLaCursulLivrarii: number;
  /** Diferența dintre cele două. Nu e venit, nu se facturează. */
  efectDeCursLei: number;
}

/** Rotunjire la bani. Fiecare eveniment fiscal se rotunjește separat — a fost
 *  o declarație de TVA de sine stătătoare, nu o bucată dintr-un calcul. */
function laBani(v: number): number {
  return Math.round(v * 100) / 100;
}

function cursValid(curs: number, unde: string): number {
  if (!Number.isFinite(curs) || curs <= 0) {
    throw new Error(`Lipsește cursul ${unde}. Fără el, suma nu se poate socoti în lei.`);
  }
  return curs;
}

export function regularizeazaAvansurile(cerere: CereRegularizare): Regularizare {
  const { totalValuta, avansuri, cursLivrare } = cerere;
  cursValid(cursLivrare, 'livrării');

  const stornatValuta = laBani(avansuri.reduce((s, a) => s + a.sumaValuta, 0));
  if (stornatValuta > totalValuta) {
    throw new Error(
      `Avansurile (${stornatValuta}) sunt mai mare decât totalul livrării (${totalValuta}).`
    );
  }

  const avansuriLei = laBani(
    avansuri.reduce((s, a) => s + laBani(a.sumaValuta * cursValid(a.curs, 'avansului')), 0)
  );

  const netValuta = laBani(totalValuta - stornatValuta);
  const netLei = laBani(netValuta * cursLivrare);
  const stornatLeiPeFacturaFinala = laBani(stornatValuta * cursLivrare);

  const bazaLei = laBani(avansuriLei + netLei);
  const bazaLeiLaCursulLivrarii = laBani(totalValuta * cursLivrare);

  return {
    totalValuta,
    stornatValuta,
    netValuta,
    avansuriLei,
    stornatLeiPeFacturaFinala,
    netLei,
    bazaLei,
    bazaLeiLaCursulLivrarii,
    efectDeCursLei: laBani(bazaLei - bazaLeiLaCursulLivrarii),
  };
}
