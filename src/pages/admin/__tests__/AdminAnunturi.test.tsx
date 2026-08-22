import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RUTE_DE_OFERIT, RUTE_PERMISE, TIPAR_RUTA_PERMISA } from '@/lib/anunturi/rutePermise';
import AdminAnunturi from '../AdminAnunturi';

/**
 * Ecranul din care PRIMKRON trimite un anunţ în clopoţelul dealerilor.
 *
 * Clopoţelul e singurul canal rămas de pe 16 august 2026, când ownerul a scos
 * toate notificările automate. Masa, poliţia de acces, timpul real şi marcarea
 * ca citit mergeau; lipsea ecranul din care apeşi. Măsurat pe 22 aug, înainte
 * de asta: `notifications` avea ZERO rânduri, iar funcţia din bază n-o chemase
 * nimeni, niciodată.
 *
 * Probele de aici păzesc cele trei lucruri care nu se pot lua înapoi.
 */

const destinatari = vi.hoisted(() => ({
  cati: 6 as number | undefined,
  seIncarca: false,
}));

vi.mock('@/hooks/useAnunturi', () => ({
  useCatiPrimescAnuntul: () => ({
    data: destinatari.cati,
    isLoading: destinatari.seIncarca,
    refetch: vi.fn(),
  }),
  useAnunturileTrimise: () => ({ data: [], isLoading: false, error: null }),
  useTrimiteAnunt: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/useAdminData', () => ({
  useAdminDealerships: () => ({
    data: [{ id: 'd1', company_name: 'HardTech Motors SRL', email: '', current_plan_code: null }],
    isLoading: false,
  }),
}));

/** Umple titlul şi mesajul — fără ele butonul e mort din alt motiv. */
function scrieAnuntul() {
  const titlu = screen.getByLabelText('Titlu') as HTMLInputElement;
  const mesaj = screen.getByLabelText('Mesaj') as HTMLTextAreaElement;
  const set = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, 'value')?.set?.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  set(titlu, 'Titlu de probă');
  set(mesaj, 'Mesaj de probă');
}

const butonul = () => screen.getByRole('button', { name: /Trimite anunțul/ });

describe('🟥 anunţul nu pleacă pe o socoteală nesigură', () => {
  beforeEach(() => {
    destinatari.cati = 6;
    destinatari.seIncarca = false;
  });

  it('cu destinatari număraţi, butonul e viu', () => {
    render(<AdminAnunturi />);
    scrieAnuntul();
    expect(butonul()).not.toBeDisabled();
    expect(screen.getByText('6 persoane')).toBeInTheDocument();
  });

  it('când baza N-A RĂSPUNS la „câţi primesc", butonul e mort', () => {
    /* Controlul negativ al regulii: pune `destinatari.cati = 6` şi rândul ăsta
       cade. „N-am întrebat" nu se citeşte „e liber" — clasa notată în
       `useFereastraDeStergere`, aceeaşi formă, alt ecran. Aici e mai grav: un
       anunţ trimis nu se poate lua înapoi. */
    destinatari.cati = undefined;
    render(<AdminAnunturi />);
    scrieAnuntul();
    expect(butonul()).toBeDisabled();
    expect(screen.getByText(/Nu am putut întreba baza la câți ajunge/)).toBeInTheDocument();
  });

  it('cât timp încă se numără, butonul e mort', () => {
    destinatari.cati = undefined;
    destinatari.seIncarca = true;
    render(<AdminAnunturi />);
    scrieAnuntul();
    expect(butonul()).toBeDisabled();
  });

  it('la ZERO destinatari spune asta pe faţă şi nu lasă să pleace', () => {
    /* Măsurat pe baza reală: Platinum Test SRL e firmă ACTIVĂ cu zero conturi
       active. Fără rândul ăsta, ownerul ar apăsa şi ar citi „trimis la 0". */
    destinatari.cati = 0;
    render(<AdminAnunturi />);
    scrieAnuntul();
    expect(butonul()).toBeDisabled();
    expect(screen.getByText('Anunțul n-ar ajunge la nimeni.')).toBeInTheDocument();
  });

  it('fără titlu sau fără mesaj nu pleacă nimic', () => {
    render(<AdminAnunturi />);
    expect(butonul()).toBeDisabled();
  });
});

describe('rutele oferite sunt aceleaşi pe care le acceptă paza', () => {
  it('tot ce se poate ALEGE trece şi de paza de la clic', () => {
    /* Altfel ownerul ar putea alege o pagină pe care paza o taie: dealerul
       apasă anunţul şi nu se întâmplă nimic. Nici măcar o eroare. */
    for (const { ruta } of RUTE_DE_OFERIT) {
      expect(RUTE_PERMISE as readonly string[]).toContain(ruta);
      expect(TIPAR_RUTA_PERMISA.test(`/${ruta}`), `/${ruta} nu trece de pază`).toBe(true);
    }
  });

  it('paza refuză ce nu e în listă', () => {
    for (const rea of ['/nimic', 'https://alt.site/masini', '//alt.site', '/masinile']) {
      expect(TIPAR_RUTA_PERMISA.test(rea), `${rea} a trecut`).toBe(false);
    }
  });

  it('paza acceptă subrutele şi întrebările', () => {
    expect(TIPAR_RUTA_PERMISA.test('/masini/123')).toBe(true);
    expect(TIPAR_RUTA_PERMISA.test('/pipeline?selected=x')).toBe(true);
  });

  it('`NotificationItem` nu-şi mai scrie lista a doua oară', () => {
    const cod = readFileSync(
      path.join(__dirname, '../../../components/notifications/NotificationItem.tsx'),
      'utf8'
    );
    expect(cod).toContain('TIPAR_RUTA_PERMISA');
    expect(cod, 'lista de rute a fost scrisă din nou în component').not.toMatch(
      /dashboard\|calendar\|sarcini/
    );
  });
});

describe('🟥 clopoţelul arată mesajul ÎNTREG', () => {
  /* ⚠️ Comentariile se scot ÎNAINTE de căutare. Prima variantă a picat pe
     comentariul din `NotificationItem` care POVESTEŞTE ce s-a scos: el scrie
     chiar `line-clamp-1`, iar paza s-a speriat de descrierea hoţului. Aceeaşi
     clasă e notată în depozit — o probă care citeşte cod trebuie să taie şi
     „comentariu-bloc", nu doar `//`. */
  const cod = readFileSync(
    path.join(__dirname, '../../../components/notifications/NotificationItem.tsx'),
    'utf8'
  )
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

  it('mesajul nu mai e tăiat la un rând', () => {
    /* Măsurat în browser pe 22 aug 2026, pe primul anunţ trimis vreodată:
       mesajul avea 110 caractere şi cerea 48px, dar se vedeau 16px. Două
       treimi tăiate, fără niciun „vezi tot" — un clic ducea în altă parte sau
       doar îl marca citit. Avea sens cât clopoţelul suna singur cu şase feluri
       de înştiinţări scurte; de pe 16 august a rămas un singur fel, scris de
       mână ca să fie CITIT. */
    expect(cod, 'a revenit tăierea la un rând a mesajului').not.toContain('line-clamp-1');
    expect(cod).toContain('whitespace-pre-line');
  });

  it('titlul nu mai e retezat', () => {
    expect(cod, 'a revenit retezarea titlului').not.toContain("'text-sm truncate'");
  });
});
