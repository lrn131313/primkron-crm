import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { golInseamnaNimic, RUBRICI_CARE_POT_FI_GOALE } from '@/lib/dealership/golInseamnaNimic';

/**
 * Măsurat în browser pe 21 aug 2026, ca proprietar Silver Test SRL (firmă cu
 * telefonul, codul poştal şi site-ul goale, configurarea terminată):
 * „Salvează" răspundea „Valoare invalidă — verificați câmpurile", iar în reţea
 * era `400` cu `PostgREST; error=23514` — o regulă de FORMĂ din bază, nu
 * lacătul datelor de configurare.
 */
describe('gol înseamnă nimic', () => {
  it('🟥 căsuţa goală pleacă drept `null`, nu ca text gol', () => {
    expect(golInseamnaNimic({ phone: '' })).toEqual({ phone: null });
    expect(golInseamnaNimic({ email: '   ' })).toEqual({ email: null });
  });

  it('valoarea scrisă rămâne, fără spaţiile de la capete', () => {
    expect(golInseamnaNimic({ phone: ' 0723114114 ' })).toEqual({ phone: '0723114114' });
  });

  it('ce nu e text nu se atinge — `null` rămâne `null`', () => {
    expect(golInseamnaNimic({ phone: null })).toEqual({});
    expect(golInseamnaNimic({})).toEqual({});
  });

  it('🟥 rubricile cerute NU sunt în listă — n-au voie să devină `null`', () => {
    const cerute = ['company_name', 'cui', 'country', 'capital_social', 'bank_accounts'];
    for (const camp of cerute) {
      expect(RUBRICI_CARE_POT_FI_GOALE).not.toContain(camp);
    }
  });

  it('🟥 fiecare rubrică cu regulă de formă în bază e acoperită', () => {
    // `chk_phone_format`, `chk_email_format`, `chk_address_not_empty`,
    // `chk_city_not_empty`, `chk_county_not_empty` — toate resping `''`.
    for (const camp of ['phone', 'email', 'address', 'city', 'county']) {
      expect(RUBRICI_CARE_POT_FI_GOALE).toContain(camp);
    }
  });

  it('🟥 formularul chiar o foloseşte la trimitere', () => {
    /* Un ajutor scris şi nechemat e un paznic angajat fără tură. */
    const pagina = readFileSync(
      path.resolve(__dirname, '../../../..', 'src/pages/settings/CompanyEditPage.tsx'),
      'utf8'
    );
    expect(pagina).toMatch(/\.\.\.golInseamnaNimic\(rest\)/);
    // …şi DUPĂ `...rest`, altfel n-ar corecta nimic.
    expect(pagina.indexOf('...rest,')).toBeLessThan(pagina.indexOf('...golInseamnaNimic(rest)'));
  });
});
