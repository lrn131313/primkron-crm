import { AlertTriangle, Loader2, RefreshCw, Send, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ETRANSPORT_STATUS_COLORS,
  ETRANSPORT_STATUS_LABELS,
  type EtransportData,
  SCOP_OPERATIUNE_OPTIONS,
  TIP_OPERATIUNE_OPTIONS,
  useCheckEtransportStatus,
  useSaveEtransportData,
  useSendEtransportDeclaration,
} from '@/hooks/useEtransport';

interface EtransportCardProps {
  saleId: string;
  etransportStatus: string;
  etransportUit: string | null;
  etransportUploadId: string | null;
  etransportData: EtransportData | null;
  etransportError?: string | null;
  deliveryAddress?: string;
  disabled?: boolean;
}

const EMPTY_DATA: EtransportData = {
  nr_vehicul: '',
  nr_remorca: '',
  loc_start_addr: '',
  loc_start_city: '',
  loc_start_county: '',
  loc_end_addr: '',
  loc_end_city: '',
  loc_end_county: '',
  data_transport: new Date().toISOString().split('T')[0],
  greutate_bruta: 1500,
  scop_operatiune: '101',
  tip_operatiune: '20',
  cod_nc: '8703',
};

export function EtransportCard({
  saleId,
  etransportStatus,
  etransportUit,
  etransportUploadId,
  etransportData,
  etransportError,
  deliveryAddress,
  disabled,
}: EtransportCardProps) {
  const saveData = useSaveEtransportData();
  const sendDeclaration = useSendEtransportDeclaration();
  const checkStatus = useCheckEtransportStatus();

  const [form, setForm] = useState<EtransportData>(() => ({
    ...EMPTY_DATA,
    ...etransportData,
    loc_end_addr: etransportData?.loc_end_addr || deliveryAddress || '',
  }));

  // Sync form with upstream data changes (e.g., after React Query refetch)
  useEffect(() => {
    if (etransportData) {
      setForm((prev) => ({ ...prev, ...etransportData }));
    }
  }, [etransportData]);
  const [expanded, setExpanded] = useState(
    etransportStatus !== 'not_required' && etransportStatus !== 'confirmed'
  );

  const statusLabel = ETRANSPORT_STATUS_LABELS[etransportStatus] || etransportStatus;
  const statusColor = ETRANSPORT_STATUS_COLORS[etransportStatus] || '';

  const isEditable = !disabled && etransportStatus !== 'confirmed';

  const handleSave = () => {
    saveData.mutate({ saleId, data: form });
  };

  const handleSend = () => {
    // First save the form data, then submit to ANAF
    saveData.mutate(
      { saleId, data: form },
      {
        onSuccess: () => {
          sendDeclaration.mutate({ saleId });
        },
      }
    );
  };

  const handleCheckStatus = () => {
    checkStatus.mutate({ saleId });
  };

  const updateField = (field: keyof EtransportData, value: string | number) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Truck className="h-4 w-4 text-primary" />
          e-Transport ANAF
        </h3>
        <div className="flex items-center gap-2">
          {etransportUit && (
            <Badge className="bg-green-100 text-green-700 border-green-200 font-mono">
              UIT: {etransportUit}
            </Badge>
          )}
          <Badge variant="outline" className={statusColor}>
            {statusLabel}
          </Badge>
        </div>
      </div>
      {etransportStatus === 'not_required' && (
        <div className="rounded-md border border-border bg-muted/30 p-3 mb-4">
          <p className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-medium text-foreground">
              Vânzarea internă a unei mașini nu se declară în e-Transport.
            </span>{' '}
            Autoturismele (cod NC 8703) nu figurează pe lista bunurilor cu risc fiscal ridicat din
            OPANAF 802/2022, indiferent de valoarea vânzării.
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-2">
            Obligația apare la <span className="font-medium">transportul internațional</span>, care
            se declară indiferent de categoria de risc — de exemplu când aduci o mașină din alt stat
            UE. Acolo obligația e a ta, ca beneficiar al achiziției intracomunitare, iar codul UIT
            trebuie obținut înainte de plecarea transportului.
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-2">
            Contează <span className="font-medium">cum</span> vine mașina. Pe platformă (camion de
            minimum 2,5 t, marfă peste 500 kg sau peste 10.000 lei) —{' '}
            <span className="font-medium">se declară</span>. Adusă pe roți proprii, nu e marfă
            încărcată pe un vehicul monitorizat — <span className="font-medium">nu se declară</span>
            . Nedeclararea costă 20.000–100.000 lei, iar la repetare se confiscă 15%, apoi 50% din
            valoarea bunurilor.
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-2">
            Fluxul de achiziție intracomunitară nu e acoperit de ecranul de față, care ține de
            vânzare.
          </p>
        </div>
      )}

      {/* Error display */}
      {etransportStatus === 'error' && etransportError && (
        <div className="flex items-start gap-2 rounded-md bg-red-50 border border-red-200 p-3 mb-4">
          <AlertTriangle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-medium text-red-700">Eroare ANAF</p>
            <p className="text-xs text-red-600 mt-0.5">{etransportError}</p>
          </div>
        </div>
      )}

      {expanded && (
        <div className="space-y-4">
          {/* Vehicle transport */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Nr. vehicul transport</Label>
              <Input
                placeholder="ex: B-123-ABC"
                value={form.nr_vehicul}
                onChange={(e) => updateField('nr_vehicul', e.target.value)}
                disabled={!isEditable}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Nr. remorcă (opțional)</Label>
              <Input
                placeholder="ex: B-456-DEF"
                value={form.nr_remorca || ''}
                onChange={(e) => updateField('nr_remorca', e.target.value)}
                disabled={!isEditable}
              />
            </div>
          </div>

          {/* Start location */}
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-2">Loc start traseu</p>
            <div className="grid grid-cols-3 gap-2">
              <Input
                placeholder="Adresă"
                value={form.loc_start_addr}
                onChange={(e) => updateField('loc_start_addr', e.target.value)}
                disabled={!isEditable}
              />
              <Input
                placeholder="Localitate"
                value={form.loc_start_city}
                onChange={(e) => updateField('loc_start_city', e.target.value)}
                disabled={!isEditable}
              />
              <Input
                placeholder="Județ"
                value={form.loc_start_county}
                onChange={(e) => updateField('loc_start_county', e.target.value)}
                disabled={!isEditable}
              />
            </div>
          </div>

          {/* End location */}
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-2">Loc final traseu</p>
            <div className="grid grid-cols-3 gap-2">
              <Input
                placeholder="Adresă"
                value={form.loc_end_addr}
                onChange={(e) => updateField('loc_end_addr', e.target.value)}
                disabled={!isEditable}
              />
              <Input
                placeholder="Localitate"
                value={form.loc_end_city}
                onChange={(e) => updateField('loc_end_city', e.target.value)}
                disabled={!isEditable}
              />
              <Input
                placeholder="Județ"
                value={form.loc_end_county}
                onChange={(e) => updateField('loc_end_county', e.target.value)}
                disabled={!isEditable}
              />
            </div>
          </div>

          {/* Transport details */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Data transport</Label>
              <Input
                type="date"
                value={form.data_transport}
                onChange={(e) => updateField('data_transport', e.target.value)}
                disabled={!isEditable}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Greutate brută (kg)</Label>
              <Input
                type="number"
                value={form.greutate_bruta}
                onChange={(e) => updateField('greutate_bruta', Number(e.target.value))}
                disabled={!isEditable}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Scop operațiune</Label>
              <Select
                value={form.scop_operatiune}
                onValueChange={(v) => updateField('scop_operatiune', v)}
                disabled={!isEditable}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCOP_OPERATIUNE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tip operațiune</Label>
              <Select
                value={form.tip_operatiune}
                onValueChange={(v) => updateField('tip_operatiune', v)}
                disabled={!isEditable}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIP_OPERATIUNE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Actions */}
          {isEditable && (
            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleSave}
                disabled={saveData.isPending || !form.nr_vehicul}
              >
                {saveData.isPending ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                Salvează ciornă
              </Button>
              <Button
                size="sm"
                onClick={handleSend}
                disabled={
                  sendDeclaration.isPending ||
                  saveData.isPending ||
                  !form.nr_vehicul ||
                  !form.loc_start_addr ||
                  !form.loc_end_addr
                }
              >
                {sendDeclaration.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                ) : (
                  <Send className="h-4 w-4 mr-1" />
                )}
                Trimite la ANAF
              </Button>
              {(etransportStatus === 'sent' || etransportStatus === 'error') &&
                etransportUploadId && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCheckStatus}
                    disabled={checkStatus.isPending}
                  >
                    {checkStatus.isPending ? (
                      <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4 mr-1" />
                    )}
                    Verifică status
                  </Button>
                )}
            </div>
          )}
        </div>
      )}

      {!expanded && (
        <Button variant="ghost" size="sm" className="text-xs" onClick={() => setExpanded(true)}>
          {etransportStatus === 'not_required' ? 'Creează declarație' : 'Editează declarație'}
        </Button>
      )}
    </div>
  );
}
