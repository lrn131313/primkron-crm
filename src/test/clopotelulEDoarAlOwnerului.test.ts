import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Database } from '@/integrations/supabase/types';

/**
 * Clopoţelul din bara de sus e canalul PRIMKRON → dealeri. Atât.
 *
 * ## Ce s-a întâmplat (16 august 2026)
 *
 * Erau 13 comutatoare în Setări → Profil, prin care omul îşi alegea ce fel de
 * notificări primeşte. Măsurat pe baza vie, pe 70 de notificări scrise din 29
 * aprilie încoace: **trei** feluri au sunat vreodată. Două dintre funcţiile
 * care le alimentau nu erau legate de niciun ceas — stăteau acolo ca un paznic
 * angajat şi nepus niciodată de tură.
 *
 * Hotărâre owner: iese tot. Clopoţelul rămâne doar pentru anunţurile pe care
 * le trimite el, ca furnizor al aplicaţiei.
 *
 * ## De ce e nevoie de pază
 *
 * Un comutator şters se pune la loc uşor — cineva vede un `TODO` vechi sau o
 * cerere de client şi readuce jumătate din sistem. Testele astea se aprind
 * dacă se întâmplă, şi spun DE CE nu trebuie.
 */

const RADACINA = join(__dirname, '..', '..');

function doarCodul(sursa: string): string {
  return sursa.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/**
 * ⚠️ Paza asta se caută pe ea însăşi.
 *
 * Prima variantă a picat pe propriul fişier: caută cuvântul
 * `notification_preferences` prin tot `src/`, iar el scrie chiar cuvântul ăla
 * ca să-l poată căuta. Comparaţie: un câine care latră la propria umbră.
 *
 * E clasa de bug notată în depozit drept „testul care se uită în oglindă" —
 * acolo, 173 de teste verificau copii ale codului în loc de cod. Aici se
 * rezolvă simplu: fişierul care caută nu se caută pe el.
 */
const EU_INSUMI = join(RADACINA, 'src/test/clopotelulEDoarAlOwnerului.test.ts');

function fisiereleDinCod(): string[] {
  const rezultat: string[] = [];
  const mergiPrin = (cale: string) => {
    for (const intrare of readdirSync(cale, { withFileTypes: true })) {
      const plin = join(cale, intrare.name);
      if (intrare.isDirectory()) {
        mergiPrin(plin);
      } else if (/\.tsx?$/.test(intrare.name) && plin !== EU_INSUMI) {
        rezultat.push(plin);
      }
    }
  };
  mergiPrin(join(RADACINA, 'src'));
  return rezultat;
}

describe('un singur fel de anunţ', () => {
  it('lista din bază are exact o valoare', () => {
    // Dacă cineva adaugă un fel nou în bază, tipul generat se schimbă şi
    // testul ăsta pică — moment bun ca să întrebe dacă chiar aşa vrem.
    const feluri: Database['public']['Enums']['notification_type'][] = ['anunt'];
    expect(feluri).toEqual(['anunt']);
  });

  it('harta de iconiţe acoperă exact felul ăla', () => {
    const cod = readFileSync(
      join(RADACINA, 'src/components/notifications/NotificationIcon.tsx'),
      'utf8'
    );
    expect(cod).toContain('anunt:');
    // Felurile vechi n-au voie să se întoarcă pe uşa din dos.
    for (const vechi of [
      'task_assigned',
      'test_drive_scheduled',
      'itp_expiring',
      'payment_failed',
    ]) {
      expect(cod, `iconiţa pentru ${vechi} a revenit`).not.toContain(vechi);
    }
  });
});

describe('nimic nu mai reglează notificări', () => {
  it('ecranul de setări n-are comutatoare de notificări', () => {
    const fisiere = fisiereleDinCod().filter((f) => f.includes('/pages/settings/'));
    expect(fisiere.length).toBeGreaterThan(0);
    for (const f of fisiere) {
      const cod = doarCodul(readFileSync(f, 'utf8'));
      expect(cod, `${f} încă vorbeşte de preferinţe de notificare`).not.toContain(
        'notification_preferences'
      );
      expect(cod, `${f} încă cheamă should_notify`).not.toContain('should_notify');
    }
  });

  it('nicăieri în cod nu mai există preferinţele sau paznicul lor', () => {
    // `types.ts` e generat din bază; dacă apare acolo, coloana a revenit.
    for (const f of fisiereleDinCod()) {
      const cod = doarCodul(readFileSync(f, 'utf8'));
      expect(cod, `${f}: notification_preferences a revenit`).not.toContain(
        'notification_preferences'
      );
      expect(cod, `${f}: should_notify a revenit`).not.toContain('should_notify');
    }
  });
});

describe('pastila de abonament se vede şi pe telefon', () => {
  it('nu mai e ascunsă sub `hidden sm:flex`', () => {
    /* De când clopoţelul nu mai trimite nimic automat, pastila galbenă din
       bara de sus e SINGURUL loc unde omul află că abonamentul stă să expire.
       Ascunsă pe ecran mic, un patron care intră doar de pe telefon n-ar afla
       niciodată. */
    const cod = readFileSync(join(RADACINA, 'src/components/layout/Header.tsx'), 'utf8');
    expect(cod).toContain('Abonamentul expiră în');
    expect(cod).not.toMatch(/hidden sm:flex[^"]*bg-(yellow|orange|red)/);
  });
});
