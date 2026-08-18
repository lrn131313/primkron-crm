import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAddInvoiceLine } from '@/hooks/useInvoices';

/**
 * Unitățile de măsură oferite pe factură.
 *
 * Se scriu pe HÂRTIE așa cum apar aici. Traducerea în codurile UN/ECE cerute de
 * ANAF (`BUC` → `H87`, `ORA` → `HUR`, …) se face la trimitere, în
 * `lib/efactura/unitatiMasura` — un singur loc, ca eticheta de pe hârtia
 * clientului să nu depindă de ce cere formularul electronic.
 */
const UNITATI = ['BUC', 'SET', 'ORA', 'KM', 'L', 'KG', 'MP'] as const;

interface AdaugaLinieFacturaProps {
  invoiceId: string;
  /** Moneda facturii — se arată lângă preț, ca omul să știe în ce scrie. */
  moneda: string;
  /** Cota care se va aplica, citită de pe factură. Doar informativ. */
  cota: number;
}

/**
 * Rândul de adăugare a unei linii pe factură.
 *
 * # De ce există
 *
 * 🟥 Fila „Linii factură" era doar de citit: se putea schimba DOAR cota de TVA a
 * unei linii existente. Pe o factură reală mai apar însă transport, un set de
 * chei, un covoraș — lucruri care există în viață și n-aveau unde să intre. Dealerul
 * fie le lăsa pe dinafară, fie umfla prețul mașinii ca să iasă totalul.
 *
 * # Cota NU se alege aici
 *
 * Vine de pe factură și se arată ca text, nu ca listă. O linie cu 21% pe o
 * factură în regim de marjă (art. 312) sau de la o firmă neplătitoare de TVA
 * (art. 310) ar contrazice documentul — iar cifra ar pleca așa la ANAF. Dacă o
 * linie chiar are nevoie de altă cotă, se schimbă după, în coloana ei, unde
 * există deja controlul și paza lui.
 *
 * # Ce nu e aici
 *
 * Paza. O factură cu număr fiscal nu-și mai schimbă liniile, iar asta o refuză
 * BAZA (`_invoice_lines_block_after_send`). Componenta se randează doar cât timp
 * factura e ciornă; ascunderea unui control nu e însă o protecție.
 */
export function AdaugaLinieFactura({ invoiceId, moneda, cota }: AdaugaLinieFacturaProps) {
  const [deschis, setDeschis] = useState(false);
  const [descriere, setDescriere] = useState('');
  const [unitate, setUnitate] = useState<string>('BUC');
  const [cantitate, setCantitate] = useState('1');
  const [pret, setPret] = useState('');

  const adauga = useAddInvoiceLine();

  const cantitateNr = Number(cantitate.replace(',', '.'));
  const pretNr = Number(pret.replace(',', '.'));
  const gata =
    descriere.trim() !== '' &&
    Number.isFinite(cantitateNr) &&
    cantitateNr > 0 &&
    Number.isFinite(pretNr);

  const inchide = () => {
    setDeschis(false);
    setDescriere('');
    setUnitate('BUC');
    setCantitate('1');
    setPret('');
  };

  if (!deschis) {
    return (
      <Button variant="outline" size="sm" className="gap-2" onClick={() => setDeschis(true)}>
        <Plus className="h-4 w-4" />
        Adaugă linie
      </Button>
    );
  }

  return (
    <div className="mt-4 rounded-lg border border-border bg-muted/30 p-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_5rem_5rem_8rem]">
        <Input
          autoFocus
          value={descriere}
          onChange={(e) => setDescriere(e.target.value)}
          placeholder="Denumire produs/serviciu"
          className="h-8 text-sm"
        />
        <Select value={unitate} onValueChange={setUnitate}>
          <SelectTrigger className="h-8 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {UNITATI.map((u) => (
              <SelectItem key={u} value={u}>
                {u}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={cantitate}
          onChange={(e) => setCantitate(e.target.value)}
          inputMode="decimal"
          placeholder="Cant."
          className="h-8 text-sm"
        />
        <Input
          value={pret}
          onChange={(e) => setPret(e.target.value)}
          inputMode="decimal"
          placeholder={`Preț ${moneda}`}
          className="h-8 text-sm"
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {cota > 0
            ? `Se aplică TVA ${cota}%, cota facturii. Prețul se scrie FĂRĂ TVA.`
            : 'Factura e emisă fără TVA, deci linia nu primește TVA.'}
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={inchide} disabled={adauga.isPending}>
            Anulează
          </Button>
          <Button
            size="sm"
            disabled={!gata || adauga.isPending}
            onClick={() =>
              adauga.mutate(
                {
                  invoiceId,
                  descriere,
                  unitCode: unitate,
                  cantitate: cantitateNr,
                  pretUnitar: pretNr,
                },
                { onSuccess: inchide }
              )
            }
          >
            {adauga.isPending ? 'Se adaugă…' : 'Adaugă'}
          </Button>
        </div>
      </div>
    </div>
  );
}
