import { bold, center, chip, h, li, p, text, ul } from './builders';
import type { DefaultTemplate } from './types';

/**
 * Formular Test Drive — INTERNAL design (plan Task 14f): no partner
 * source document exists; the Romanian legal-style wording below is
 * authored in-house following the structure locked in the plan:
 * title → intro (azi `contract.today`, la `dealership.company_name`)
 * → client block (full_name, cnp, id_full, driving_license) → car
 * block (make, model, year, vin, registration_number, mileage) →
 * dotted editable lines for traseu/durată/kilometraj la start (the
 * test-drive module stores these on the contract row — no chips exist
 * for them in v1, dealers fill them in per test) → declarație de
 * răspundere (valid license, sober state, liability for fines/damage,
 * follows agent instructions) → agent prezent (`agent.full_name`) →
 * semnături + both anchors.
 *
 * Notes (no source = no transcription deviations to log):
 *   - `car.mileage` renders its own „km" unit — the car-block line
 *     carries no literal unit
 *   - signature row as literal-space columns (pre-wrap PDF
 *     convention, like pvr)
 */
export const testDriveTemplate: DefaultTemplate = {
  documentType: 'test_drive',
  body: {
    type: 'doc',
    content: [
      center(h(1, text('Formular Test Drive'))),
      p(
        text('Încheiat astăzi '),
        chip('contract', 'test_drive_date', 'Data test drive'),
        text(' la sediul societății '),
        chip('dealership', 'company_name', 'Firma'),
        text(', cu ocazia efectuării unui test de conducere (test drive).')
      ),
      p(text('Client:', bold)),
      p(text('Nume și prenume: '), chip('customer', 'full_name', 'Nume client')),
      p(text('CNP: '), chip('customer', 'cnp', 'CNP')),
      p(text('Act de identitate: '), chip('customer', 'id_full', 'C.I. (serie + număr)')),
      p(text('Permis de conducere nr.: '), chip('customer', 'driving_license', 'Permis conducere')),
      p(text('Autovehicul:', bold)),
      p(
        text('Marca: '),
        chip('car', 'make', 'Marca'),
        text(', model: '),
        chip('car', 'model', 'Model'),
        text(', an fabricație: '),
        chip('car', 'year', 'An fabricație')
      ),
      p(text('Serie șasiu (VIN): '), chip('car', 'vin', 'VIN')),
      p(text('Număr de înmatriculare: '), chip('car', 'registration_number', 'Nr. înmatriculare')),
      p(text('Kilometraj curent: '), chip('car', 'mileage', 'Rulaj')),
      p(text('Detalii test drive:', bold)),
      p(text('Traseu: ....................................................................')),
      p(text('Durată estimată: ...........................................................')),
      p(text('Kilometraj la începutul testului: ..........................................')),
      p(text('Declarație de răspundere', bold)),
      p(text('Subsemnatul, în calitate de client, declar pe propria răspundere că:')),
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
      p(
        text('Testul de conducere se desfășoară în prezența reprezentantului societății: '),
        chip('agent', 'full_name', 'Nume agent'),
        text('.')
      ),
      p(
        text('Reprezentant:', bold),
        text('                                                  '),
        text('Client:', bold)
      ),
      p(
        chip('agent', 'full_name', 'Nume agent'),
        text('                                                  '),
        chip('customer', 'full_name', 'Nume client')
      ),
      { type: 'signatureAnchor', attrs: { signer: 'dealer' } },
      { type: 'signatureAnchor', attrs: { signer: 'customer' } },
    ],
  },
};
