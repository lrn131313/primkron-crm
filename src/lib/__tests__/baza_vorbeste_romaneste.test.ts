import { describe, expect, it } from 'vitest';
import { translateDbError } from '@/lib/translateDbError';

/**
 * Baza vorbește englezește; ecranul e românesc.
 *
 * ## Ce se vedea
 *
 * 🟥 Măsurat 17 aug 2026, întrebând chiar baza ce mesaje ridică funcțiile ei:
 * peste 30 de texte în engleză ajungeau neatinse pe ecranul unui dealer român.
 * „Car not found". „Unauthorized: no dealership". „Invalid status transition:
 * in_progress → completed".
 *
 * Cele mai dese nici măcar nu sunt defecțiuni, ci viața de zi cu zi într-un CRM
 * cu mai mulți oameni: unul șterge mașina, celălalt o are încă pe ecran și
 * apasă. Omul merita „Mașina nu mai există — poate a șters-o altcineva",
 * nu „Car not found".
 *
 * ## Capcana de la ștergerea comenzii de service
 *
 * Acolo era un traducător scris special, `humanizeServiceDeleteError`, care
 * știa DOUĂ mesaje și lăsa restul să treacă așa cum erau. Dar aceeași funcție
 * din bază mai ridică și `feature_not_in_plan` (poarta de plan) și
 * „service order id is required" — deci exact ele ajungeau în engleză.
 *
 * Comparație: un dicționar în fiecare cameră, fiecare cu alte 5 cuvinte în el.
 * Acum e unul singur, în hol, și îl folosește toată casa.
 *
 * ## Ordinea contează
 *
 * Potrivirea e pe `includes`, în ordinea în care sunt scrise. Deci
 * „Unauthorized: no dealership" TREBUIE să vină înaintea lui „Unauthorized",
 * altfel al doilea le înghite pe toate. Probele de mai jos păzesc exact asta.
 */
describe('baza vorbește românește pe ecran', () => {
  it('🟥 rândul dispărut sub mâna omului se explică, nu se raportează în engleză', () => {
    const perechi: Array<[string, RegExp]> = [
      ['Car not found', /Mașina nu mai există/],
      ['Car not found: 7f3a', /Mașina nu mai există/],
      ['Customer not found', /Clientul nu mai există/],
      ['Sale not found', /Vânzarea nu mai există/],
      ['Service order not found', /Comanda de service nu mai există/],
      ['Task not found', /Sarcina nu mai există/],
      ['Message not found', /Mesajul nu mai există/],
      ['invoice not found', /Factura nu mai există/],
      ['upload not found', /Fișierul încărcat nu mai există/],
    ];
    for (const [englez, roman] of perechi) {
      expect(translateDbError(englez), `„${englez}" a rămas netradus`).toMatch(roman);
    }
  });

  it('🟥 ordinea din dicționar: cel precis bate pe cel larg', () => {
    // Dacă „Unauthorized" ar fi scris primul, ar înghiți tot grupul.
    expect(translateDbError('Unauthorized: no dealership')).toMatch(/nu e legat de nicio firmă/);
    expect(translateDbError('Unauthorized: no dealership profile')).toMatch(
      /nu e legat de nicio firmă/
    );
    expect(translateDbError('Unauthorized: no auth.uid()')).toMatch(/Intră din nou în cont/);
    expect(translateDbError('Unauthorized: user does not belong to this dealership')).toMatch(
      /Nu ești în firma asta/
    );
    // Iar cel larg rămâne pentru restul.
    expect(translateDbError('Unauthorized')).toMatch(/Nu ai dreptul/);

    expect(translateDbError('Access denied: you are not assigned to this task')).toMatch(
      /Doar cine e pus pe ea/
    );
    expect(translateDbError('Access denied')).toMatch(/Nu ai dreptul/);
  });

  it('🟥 „Service order not found" nu e prins de altă intrare', () => {
    // A stat lângă „Unauthorized" în vechiul traducător local; aici trebuie să
    // rămână al lui.
    expect(translateDbError('Service order not found')).toMatch(/Comanda de service/);
    expect(translateDbError('Service order not found')).not.toMatch(/dreptul/);
  });

  it('🟥 semnalele de test drive au venit în dicționarul comun, nu în al lor', () => {
    // Erau într-un al doilea dicționar, `TD_ERROR_MESSAGES`, cu un text fix
    // („Eroare la programarea test drive-ului") care înghițea tot restul —
    // inclusiv `feature_not_in_plan`, adică poarta de plan.
    expect(translateDbError('TD_ACTIVE_CAR_CONFLICT')).toMatch(/test drive activ/);
    expect(translateDbError('TD_CAR_REQUIRED')).toMatch(/Alege o mașină/);
    expect(translateDbError('TD_CAR_SOLD')).toMatch(/vândută/);
    expect(translateDbError('TD_NOT_FOUND')).toMatch(/nu mai există/);
    expect(translateDbError('TD_FORBIDDEN')).toMatch(/Nu ai dreptul/);
    expect(translateDbError('TD_UNAUTHENTICATED')).toMatch(/Intră din nou în cont/);
  });

  it('🟥 „Not authorized to…" nu e înghițit de „Not authorized"', () => {
    expect(translateDbError('Not authorized to delete this message')).toMatch(/mesajele tale/);
    expect(translateDbError('Not authorized to modify assignees')).toMatch(/Doar patronul/);
    expect(translateDbError('Not authorized')).toBe('Nu ai dreptul la acțiunea asta.');
  });

  it('coloana înghețată se explică o singură dată, pentru toate', () => {
    for (const m of [
      'notifications.title is immutable',
      'test_drives.dealership_id is immutable',
      'dealership_id is immutable on service_orders',
    ]) {
      expect(translateDbError(m)).toMatch(/nu se mai poate schimba/);
    }
    // …dar costul de la semnare are explicaţia lui, mai precisă.
    expect(translateDbError('cost_at_signing is immutable once set')).toMatch(
      /Costul de la semnare/
    );
  });

  it('schimbarea de status refuzată se explică și în engleză, cu valorile ei', () => {
    const r = translateDbError('Invalid status transition: in_progress → completed');
    expect(r).toContain('in_progress');
    expect(r).toContain('completed');
    expect(r).not.toContain('Invalid status transition');
  });

  it('mesajele care erau deja în română rămân neatinse', () => {
    const romanesti = [
      'Comanda are 2 facturi legate. Storno-le mai întâi.',
      'Nu mai există coș de gunoi pe „cars".',
      'Acces interzis: doar staff Primkron poate acorda un plan.',
    ];
    for (const m of romanesti) {
      expect(translateDbError(m)).toBe(m);
    }
  });

  it('un mesaj necunoscut trece mai departe, nu dispare', () => {
    expect(translateDbError('ceva ce nu ştim')).toBe('ceva ce nu ştim');
  });
});
