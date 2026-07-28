import { bold, center, chip, h, jp, li, p, text, ul } from './builders';
import { signatoryCols } from './specBlocks';
import type { DefaultTemplate } from './types';

/**
 * Formular Test Drive — INTERNAL design (plan Task 14f): no partner
 * source document exists; the Romanian legal-style wording below is
 * authored in-house following the structure locked in the plan:
 * title → intro (azi `contract.test_drive_date`, la
 * `dealership.company_name`) → client block (signatory_name, cnp,
 * id_full, driving_license) → car block (make, model, year, vin,
 * registration_number, mileage) → dotted editable lines for
 * traseu/durată/kilometraj la start (the test-drive module stores these
 * on the contract row — no chips exist for them in v1, dealers fill
 * them in per test) → declarație de răspundere (valid license, sober
 * state, liability for fines/damage, follows agent instructions) →
 * agent prezent (`agent.full_name`) → semnături + both anchors.
 *
 * Notes (no source = no transcription deviations to log):
 *   - `car.mileage` renders its own „km" unit — the car-block line
 *     carries no literal unit
 *   - house-style pass (2026-07-18, no draft → conventions from the
 *     shipped cvc_cadru/pvr/gdpr passes): prose sentences → `jp()`;
 *     label-value rows and dotted lines stay `p()` (justify is a
 *     visual no-op on single-line rows, PVR precedent); the OPERATIVE
 *     data values → bold chips (date + client block + car block —
 *     GDPR-contact-block precedent for label rows, PVR car-paragraph
 *     precedent for the prose date); dealership + agent chips stay
 *     plain; signature row → shared `signatoryCols` borderless table
 *     (space-padding can't align proportional-font columns) with
 *     custom cells „Reprezentant:"/„Client:" = agent chip + signatory
 *     chip, names bold (PVR/cvc_cadru precedent)
 */
export const testDriveTemplate: DefaultTemplate = {
  documentType: 'test_drive',
  body: {
    type: 'doc',
    content: [
      center(h(1, text('Formular Test Drive'))),
      jp(
        text('Încheiat astăzi '),
        chip('contract', 'test_drive_date', 'Data test drive', { bold: true }),
        text(' la sediul societății '),
        chip('dealership', 'company_name', 'Firma'),
        text(', cu ocazia efectuării unui test de conducere (test drive).')
      ),
      // Clientul e PARTEA (firma, când mașina o încearcă un angajat), iar
      // conducătorul auto e omul de la volan. Înainte exista un singur rând,
      // „Client: «semnatar»", deci la o firmă hârtia nu pomenea firma nicăieri
      // — procesul-verbal nu se putea lega de clientul din CRM. La o persoană
      // fizică cele două sunt același om, și e normal să apară în ambele
      // calități: el e și clientul, și cel care conduce.
      p(text('Client:', bold)),
      p(text('Denumire / nume: '), chip('customer', 'full_name', 'Nume client', { bold: true })),
      p(text('Conducător auto:', bold)),
      p(text('Nume și prenume: '), chip('customer', 'signatory_name', 'Semnatar', { bold: true })),
      p(text('CNP: '), chip('customer', 'cnp', 'CNP', { bold: true })),
      p(
        text('Act de identitate: '),
        chip('customer', 'id_full', 'C.I. (serie + număr)', { bold: true })
      ),
      p(
        text('Permis de conducere nr.: '),
        chip('customer', 'driving_license', 'Permis conducere', { bold: true })
      ),
      p(text('Autovehicul:', bold)),
      p(
        text('Marca: '),
        chip('car', 'make', 'Marca', { bold: true }),
        text(', model: '),
        chip('car', 'model', 'Model', { bold: true }),
        text(', an fabricație: '),
        chip('car', 'year', 'An fabricație', { bold: true })
      ),
      p(text('Serie șasiu (VIN): '), chip('car', 'vin', 'VIN', { bold: true })),
      p(
        text('Număr de înmatriculare: '),
        chip('car', 'registration_number', 'Nr. înmatriculare', { bold: true })
      ),
      p(text('Kilometraj curent: '), chip('car', 'mileage', 'Rulaj', { bold: true })),
      p(text('Detalii test drive:', bold)),
      // Cele trei rânduri erau puncte tipărite, cu explicaţia „nu există
      // chip-uri pentru ele în v1". Între timp formularul de document le cere
      // (Traseu, Durată, Km start), baza le ţine în coloane proprii şi fişa
      // documentului le afişează — doar hârtia dată clientului rămăsese goală.
      p(text('Traseu: '), chip('contract', 'test_drive_route', 'Traseu', { bold: true })),
      p(
        text('Durată estimată: '),
        chip('contract', 'test_drive_duration', 'Durată', { bold: true })
      ),
      p(
        text('Kilometraj la începutul testului: '),
        chip('contract', 'test_drive_km_start', 'Km la plecare', { bold: true })
      ),
      p(text('Declarație de răspundere', bold)),
      jp(text('Subsemnatul, în calitate de client, declar pe propria răspundere că:')),
      ul(
        li(
          text(
            'dețin un permis de conducere valabil pentru categoria din care face parte autovehiculul testat;'
          )
        ),
        li(
          text(
            'nu mă aflu sub influența alcoolului, a substanțelor psihoactive sau a medicamentelor care îmi pot afecta capacitatea de a conduce;'
          )
        ),
        li(
          text(
            'voi respecta legislația rutieră în vigoare și instrucțiunile reprezentantului societății pe întreaga durată a testului de conducere;'
          )
        ),
        li(
          text(
            'îmi asum integral răspunderea pentru amenzile și sancțiunile contravenționale aplicate ca urmare a faptelor mele, precum și pentru daunele produse autovehiculului sau terților din culpa mea pe durata testului de conducere.'
          )
        )
      ),
      jp(
        text('Testul de conducere se desfășoară în prezența reprezentantului societății: '),
        chip('agent', 'full_name', 'Nume agent'),
        text('.')
      ),
      // Semnează cine a condus, nu firma — de asta `signatory_name` și aici.
      signatoryCols({
        labels: ['Reprezentant:', 'Conducător auto:'],
        names: [
          chip('agent', 'full_name', 'Nume agent', { bold: true }),
          chip('customer', 'signatory_name', 'Semnatar', { bold: true }),
        ],
      }),
    ],
  },
};
