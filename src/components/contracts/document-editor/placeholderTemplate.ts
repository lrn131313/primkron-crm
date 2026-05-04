import type { JSONContent } from '@tiptap/react';

/**
 * D-U6 Slice 4c — single placeholder template applied to ALL 9 document
 * types initially, per user spec ("momentan facem un document placeholder
 * si l punem la toate, ca sa vedem cum arata"). Slice 5 / Slice 6 will
 * fan out into per-`document_type` templates configurable from
 * `/setari/documente`.
 *
 * Variable chips reference `(sourceTable, sourceField)` pairs that are
 * resolved live by `DocumentVariablesProvider`.
 */

const variable = (
  sourceTable: 'customer' | 'car' | 'sale' | 'contract',
  sourceField: string,
  label: string
): JSONContent => ({
  type: 'contractVariable',
  attrs: { sourceTable, sourceField, label },
});

const text = (value: string): JSONContent => ({ type: 'text', text: value });

const paragraph = (...content: JSONContent[]): JSONContent => ({
  type: 'paragraph',
  content,
});

const heading = (level: 1 | 2 | 3, value: string): JSONContent => ({
  type: 'heading',
  attrs: { level },
  content: [text(value)],
});

export const PLACEHOLDER_TEMPLATE: JSONContent = {
  type: 'doc',
  content: [
    heading(1, 'Contract de Vânzare-Cumpărare'),
    paragraph(
      text('Număr contract: '),
      variable('contract', 'contract_number', 'Număr contract'),
      text(' · Data: '),
      variable('contract', 'created_at', 'Data')
    ),

    heading(2, '1. Părțile contractante'),
    paragraph(
      text('Cumpărător: '),
      variable('customer', 'full_name', 'Nume client'),
      text(', CNP / CUI '),
      variable('customer', 'cnp', 'CNP'),
      text(', telefon '),
      variable('customer', 'phone', 'Telefon'),
      text(', email '),
      variable('customer', 'email', 'Email'),
      text('.')
    ),

    heading(2, '2. Obiectul contractului'),
    paragraph(
      text('Vehiculul: '),
      variable('car', 'make_model_year', 'Mașină'),
      text(', VIN '),
      variable('car', 'vin', 'VIN'),
      text(', număr stoc '),
      variable('car', 'stock_number', 'Nr. stoc'),
      text('.')
    ),

    heading(2, '3. Prețul'),
    paragraph(
      text('Prețul total este de '),
      variable('sale', 'sale_price', 'Preț vânzare'),
      text(', plătibil conform anexelor.')
    ),

    heading(2, '4. Clauze speciale'),
    paragraph(text('—')),

    heading(2, '5. Semnături'),
    paragraph(
      text('Vânzător: ___________________________   Cumpărător: ___________________________')
    ),
    paragraph(text('Data semnării: '), variable('contract', 'signed_date', 'Data semnării')),
  ],
};
