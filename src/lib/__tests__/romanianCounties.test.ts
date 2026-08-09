import { describe, expect, it } from 'vitest';
import { potriveresteJudet, romanianCounties } from '../romanianCounties';

describe('potriveresteJudet', () => {
  it('potriveşte „ş" cu sedilă — cazul care a golit câmpul pe ecran', () => {
    // U+015F (sedilă, din registrul comerţului) vs U+0219 (virgulă, lista noastră).
    const dinRegistru = 'Braşov';
    expect(dinRegistru).not.toBe('Brașov'); // chiar sunt şiruri diferite
    expect(potriveresteJudet(dinRegistru)).toBe('Brașov');
  });

  it('potriveşte şi scrierea fără diacritice', () => {
    expect(potriveresteJudet('BRASOV')).toBe('Brașov');
    expect(potriveresteJudet('bistrita nasaud')).toBe('Bistrița-Năsăud');
    expect(potriveresteJudet('Caras Severin')).toBe('Caraș-Severin');
  });

  it('taie prefixele administrative', () => {
    expect(potriveresteJudet('Judeţul Timiş')).toBe('Timiș');
    expect(potriveresteJudet('Jud. Cluj')).toBe('Cluj');
    expect(potriveresteJudet('Municipiul Bucureşti')).toBe('București');
  });

  it('trimite sectoarele Capitalei la Bucureşti', () => {
    expect(potriveresteJudet('Sector 3')).toBe('București');
    expect(potriveresteJudet('Sectorul 1')).toBe('București');
  });

  it('întoarce null când nu e judeţ — formularul trebuie să ceară alegerea', () => {
    expect(potriveresteJudet('')).toBeNull();
    expect(potriveresteJudet(null)).toBeNull();
    expect(potriveresteJudet('Transilvania')).toBeNull();
    expect(potriveresteJudet('Sector 9')).toBeNull();
  });

  it('fiecare judeţ din listă se potriveşte cu el însuşi', () => {
    for (const judet of romanianCounties) {
      expect(potriveresteJudet(judet)).toBe(judet);
    }
  });
});
