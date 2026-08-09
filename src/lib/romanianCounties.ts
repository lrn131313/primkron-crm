export const romanianCounties = [
  'Alba',
  'Arad',
  'Argeș',
  'Bacău',
  'Bihor',
  'Bistrița-Năsăud',
  'Botoșani',
  'Brașov',
  'Brăila',
  'București',
  'Buzău',
  'Caraș-Severin',
  'Călărași',
  'Cluj',
  'Constanța',
  'Covasna',
  'Dâmbovița',
  'Dolj',
  'Galați',
  'Giurgiu',
  'Gorj',
  'Harghita',
  'Hunedoara',
  'Ialomița',
  'Iași',
  'Ilfov',
  'Maramureș',
  'Mehedinți',
  'Mureș',
  'Neamț',
  'Olt',
  'Prahova',
  'Satu Mare',
  'Sălaj',
  'Sibiu',
  'Suceava',
  'Teleorman',
  'Timiș',
  'Tulcea',
  'Vaslui',
  'Vâlcea',
  'Vrancea',
] as const;

export type RomanianCounty = (typeof romanianCounties)[number];

/**
 * Aduce un judeţ scris oricum la forma EXACTĂ din listă.
 *
 * ## Ce se vedea
 *
 * Pe pasul 1 din configurarea contului, „Judeţ *" apărea **gol** deşi registrul
 * comerţului trimisese „Braşov". Câmp obligatoriu, cu stea, gol.
 *
 * ## De ce
 *
 * Sunt două litere „ş" diferite în Unicode: cea cu virgulă dedesubt (`ș`,
 * româna corectă) şi cea cu sedilă (`ş`, moştenită din turcă). Se văd la fel pe
 * ecran, dar pentru calculator sunt la fel de diferite ca „a" şi „b". Lista
 * noastră are „Braşov" cu virgulă, registrul l-a trimis cu sedilă, iar
 * comparaţia n-a potrivit nimic — ca două chei identice la vedere care nu intră
 * în aceeaşi broască.
 *
 * Măsurat în bază: „Braşov" (sedilă) şi „Brașov" (virgulă) stau ca două judeţe
 * diferite. Un raport pe judeţe le-ar număra separat.
 *
 * ## Cum potriveşte
 *
 * Taie accentele de tot (`ș`, `ş` şi `s` devin toate `s`), ignoră literele mari
 * şi prefixele administrative („Judeţul", „Municipiul", „Sector 3"). Aşa intră
 * şi „BRASOV" scris de mână, fără diacritice, de pe o factură veche.
 *
 * Întoarce `null` dacă nu e niciun judeţ românesc — atunci formularul cere
 * omului să aleagă, în loc să scrie o valoare inventată.
 */
export function potriveresteJudet(brut: string | null | undefined): RomanianCounty | null {
  if (!brut) return null;

  const dezbracat = (s: string) =>
    s
      .normalize('NFD') // desface litera în „literă + accent"
      .replace(/[\u0300-\u036f]/g, '') // aruncă accentele
      .toLowerCase()
      .replace(/^(jude[t]?ul|jud\.?|municipiul|mun\.?|oras(ul)?)\s+/, '')
      .replace(/[-\s]+/g, ' ')
      .trim();

  const cheie = dezbracat(brut);
  if (!cheie) return null;

  // Sectoarele Capitalei sunt Bucureşti, nu judeţe separate.
  if (/^sector(ul)?\s*[1-6]$/.test(cheie)) return 'București';

  return romanianCounties.find((judet) => dezbracat(judet) === cheie) ?? null;
}
