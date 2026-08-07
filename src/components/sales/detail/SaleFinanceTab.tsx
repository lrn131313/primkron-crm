import { CreditCard, Loader2, Save, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { SaleWithRelations } from '@/hooks/useSales';
import { paymentMethodLabel } from '@/lib/paymentMethods';
import { DetailRow } from './SaleDetailFields';

interface SaleFinanceTabProps {
  sale: SaleWithRelations;
  isTerminal: boolean;
  isTogglingFinanciallySecured: boolean;
  onToggleFinanciallySecured: (value: boolean) => void;
  onSaveFinancingDetails: (details: Record<string, string>) => void;
  isSavingFinancingDetails: boolean;
}

export function SaleFinanceTab({
  sale,
  isTerminal,
  isTogglingFinanciallySecured,
  onToggleFinanciallySecured,
  onSaveFinancingDetails,
  isSavingFinancingDetails,
}: SaleFinanceTabProps) {
  return (
    <div className="flex flex-col gap-5">
      {/* Status Finanțare — full-width card with 2-col stacked detail rows + toggle row */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Status Finanțare
          </h3>
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-4">
          <DetailRow label="Tip finanțare" value={sale.financing_type || null} />
          <DetailRow label="Metodă plată" value={paymentMethodLabel(sale.payment_method)} />
        </div>
        <div className="mt-3 flex items-center justify-between rounded-md border border-border/60 bg-muted/30 px-3 py-2.5">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground uppercase tracking-wide">
              Finanțare securizată
            </span>
            <span className="text-xs text-muted-foreground">
              Bifează dacă clientul are finanțare aprobată (leasing, credit auto).
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {sale.is_financially_secured ? (
              <Badge
                variant="outline"
                className="border-green-200 bg-green-50 text-green-700 text-xs"
              >
                Confirmată
              </Badge>
            ) : (
              <span className="text-xs text-muted-foreground">Neconfirmată</span>
            )}
            <Switch
              checked={sale.is_financially_secured ?? false}
              disabled={isTerminal || isTogglingFinanciallySecured}
              onCheckedChange={onToggleFinanciallySecured}
            />
          </div>
        </div>
      </div>

      {/* Detalii Finanțare — separate card below */}
      <FinancingDetailsCard
        financingDetails={(sale.financing_details as Record<string, string>) || {}}
        onSave={onSaveFinancingDetails}
        isPending={isSavingFinancingDetails}
        disabled={isTerminal}
      />
    </div>
  );
}

const FinancingDetailsCard = ({
  financingDetails,
  onSave,
  isPending,
  disabled,
}: {
  financingDetails: Record<string, string>;
  onSave: (details: Record<string, string>) => void;
  isPending: boolean;
  disabled: boolean;
}) => {
  const [form, setForm] = useState({
    financier: financingDetails.financier || '',
    approval_number: financingDetails.approval_number || '',
    down_payment: financingDetails.down_payment || '',
    contract_duration: financingDetails.contract_duration || '',
  });

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-primary" />
          Detalii Finanțare
        </h3>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="financier" className="text-sm">
            Finanțator
          </Label>
          <Input
            id="financier"
            placeholder="Ex: BRD, ING..."
            value={form.financier}
            onChange={(event) => setForm({ ...form, financier: event.target.value })}
            disabled={disabled}
            className="h-8 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="approval_number" className="text-sm">
            Nr. aprobare
          </Label>
          <Input
            id="approval_number"
            placeholder="Nr. aprobare credit"
            value={form.approval_number}
            onChange={(event) => setForm({ ...form, approval_number: event.target.value })}
            disabled={disabled}
            className="h-8 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="down_payment" className="text-sm">
            Avans
          </Label>
          <Input
            id="down_payment"
            type="number"
            placeholder="0"
            value={form.down_payment}
            onChange={(event) => setForm({ ...form, down_payment: event.target.value })}
            disabled={disabled}
            className="h-8 text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="contract_duration" className="text-sm">
            Durată contract
          </Label>
          <Input
            id="contract_duration"
            placeholder="Ex: 60 luni"
            value={form.contract_duration}
            onChange={(event) => setForm({ ...form, contract_duration: event.target.value })}
            disabled={disabled}
            className="h-8 text-sm"
          />
        </div>
      </div>
      <div className="flex justify-end mt-4">
        <Button
          size="sm"
          className="gap-1.5"
          disabled={disabled || isPending}
          onClick={() => onSave(form)}
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvează
        </Button>
      </div>
    </div>
  );
};
