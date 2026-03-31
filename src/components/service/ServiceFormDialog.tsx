import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ArrowLeft, Check, ChevronsUpDown, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useAuth } from '@/hooks/useAuth';
import { useServiceNotes } from '@/hooks/useServiceNotes';
import {
  SERVICE_ITEM_TYPES,
  SERVICE_PRIORITIES,
  SERVICE_STATUSES,
  type ServiceItemInsert,
  type ServiceOrderInsert,
  type ServiceOrderStatus,
  type ServiceOrderWithRelations,
  type ServicePartInsert,
  type ServicePriority,
} from '@/hooks/useServiceOrders';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { type PendingPhoto, ServicePhotoUpload } from './ServicePhotoUpload';

// ============================================================================
// TYPES
// ============================================================================

interface ServiceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: ServiceOrderWithRelations | null;
  onSubmit: (data: ServiceOrderInsert) => void;
  isSubmitting: boolean;
  mode?: 'dialog' | 'page';
  fixedCarId?: string;
  defaultTab?: string;
}

// ============================================================================
// HELPERS
// ============================================================================

const emptyItem = (): ServiceItemInsert => ({
  description: '',
  item_type: 'labor',
  quantity: 1,
  unit_price: 0,
  total_price: 0,
});

const emptyPart = (): ServicePartInsert => ({
  part_name: '',
  part_number: null,
  quantity: 1,
  unit_price: 0,
  total_price: 0,
  supplier: null,
});

const formatCurrency = (value: number) =>
  new Intl.NumberFormat('ro-RO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const toLocalDatetime = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
};

const _nowLocalDatetime = () => {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
};

// ============================================================================
// COMPONENT
// ============================================================================

export function ServiceFormDialog({
  open,
  onOpenChange,
  order,
  onSubmit,
  isSubmitting,
  mode = 'dialog',
  fixedCarId,
  defaultTab,
}: ServiceFormDialogProps) {
  const { profile } = useAuth();

  // ---- General fields ----
  const [carId, setCarId] = useState('');
  const [carSearchOpen, setCarSearchOpen] = useState(false);
  const [mechanicText, setMechanicText] = useState('');
  const [status, setStatus] = useState<ServiceOrderStatus>('scheduled');
  const [priority, setPriority] = useState<ServicePriority>('normal');
  const [receptionDate, setReceptionDate] = useState('');
  const [estimatedCompletion, setEstimatedCompletion] = useState('');
  const [kmAtReception, setKmAtReception] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [currency, setCurrency] = useState<'RON' | 'EUR'>('RON');
  const [exchangeRate, setExchangeRate] = useState('');
  const [activeTab, setActiveTab] = useState('general');
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);

  // ---- Notes (edit mode only) ----
  const {
    notes: serviceNotes,
    addNote,
    updateNote,
    deleteNote,
  } = useServiceNotes(order?.id || null);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  // ---- Items & Parts (with stable keys for React) ----
  const nextKeyRef = useRef(0);
  const getKey = useCallback(() => `k${nextKeyRef.current++}`, []);

  const [items, setItems] = useState<(ServiceItemInsert & { _key: string })[]>([
    { ...emptyItem(), _key: 'k0' },
  ]);
  const [parts, setParts] = useState<(ServicePartInsert & { _key: string })[]>([
    { ...emptyPart(), _key: 'k0' },
  ]);

  // ---- Reset form when dialog opens/closes or order changes ----
  useEffect(() => {
    if (open) {
      nextKeyRef.current = 0;
      setActiveTab(
        defaultTab && ['general', 'items', 'parts', 'photos'].includes(defaultTab)
          ? (defaultTab as 'general' | 'items' | 'parts' | 'photos')
          : 'general'
      );
      setNewNote('');
      setEditingNoteId(null);
      setEditingNoteContent('');
      // Cleanup preview URLs and reset pending photos
      pendingPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setPendingPhotos([]);
      if (order) {
        setCarId(order.car_id);
        setMechanicText(order.mechanic_text || '');
        setStatus(order.status || 'scheduled');
        setPriority(order.priority);
        setReceptionDate(toLocalDatetime(order.reception_date));
        setEstimatedCompletion(toLocalDatetime(order.estimated_completion));
        setKmAtReception(order.km_at_reception?.toString() || '');
        setInternalNotes(order.internal_notes || '');
        setCurrency(order.currency || 'RON');
        setExchangeRate(order.exchange_rate?.toString() || '');
        setItems(
          order.service_items.length > 0
            ? order.service_items.map((i) => ({
                description: i.description,
                item_type: i.item_type,
                quantity: i.quantity,
                unit_price: i.unit_price,
                total_price: i.total_price,
                sort_order: i.sort_order,
                _key: getKey(),
              }))
            : [{ ...emptyItem(), _key: getKey() }]
        );
        setParts(
          order.service_parts.length > 0
            ? order.service_parts.map((p) => ({
                part_name: p.part_name,
                part_number: p.part_number,
                quantity: p.quantity,
                unit_price: p.unit_price,
                total_price: p.total_price,
                supplier: p.supplier,
                sort_order: p.sort_order,
                _key: getKey(),
              }))
            : [{ ...emptyPart(), _key: getKey() }]
        );
      } else {
        setCarId(fixedCarId || '');
        setMechanicText('');
        setStatus('scheduled');
        setPriority('normal');
        setReceptionDate('');
        setEstimatedCompletion('');
        setKmAtReception('');
        setInternalNotes('');
        setCurrency('RON');
        setExchangeRate('');
        setItems([{ ...emptyItem(), _key: getKey() }]);
        setParts([{ ...emptyPart(), _key: getKey() }]);
      }
    }
  }, [
    open,
    order,
    getKey,
    fixedCarId, // Cleanup preview URLs and reset pending photos
    defaultTab,
    pendingPhotos.forEach,
  ]);

  // ---- Data fetching ----
  const { data: cars = [] } = useQuery({
    queryKey: ['cars_select', profile?.dealership_id],
    queryFn: async () => {
      const { data } = await supabase
        .from('cars')
        .select('id, make, model, year, registration_number')
        .eq('dealership_id', profile?.dealership_id!)
        .order('make');
      return data || [];
    },
    enabled: !!profile?.dealership_id && open,
  });

  // ---- Computed totals ----
  const laborSubtotal = useMemo(
    () => items.reduce((sum, i) => sum + (i.total_price || 0), 0),
    [items]
  );

  const partsSubtotal = useMemo(
    () => parts.reduce((sum, p) => sum + (p.total_price || 0), 0),
    [parts]
  );

  const _grandTotal = laborSubtotal + partsSubtotal;

  // ---- Item handlers ----
  const updateItem = (index: number, field: keyof ServiceItemInsert, value: string | number) => {
    setItems((prev) => {
      const updated = [...prev];
      const item = { ...updated[index], [field]: value };

      if (field === 'quantity' || field === 'unit_price') {
        item.total_price = (item.quantity || 0) * (item.unit_price || 0);
      }

      updated[index] = item;
      return updated;
    });
  };

  const addItem = () => setItems((prev) => [...prev, { ...emptyItem(), _key: getKey() }]);

  const removeItem = (index: number) => {
    setItems((prev) =>
      prev.length <= 1 ? [{ ...emptyItem(), _key: getKey() }] : prev.filter((_, i) => i !== index)
    );
  };

  // ---- Part handlers ----
  const updatePart = (index: number, field: keyof ServicePartInsert, value: any) => {
    setParts((prev) => {
      const updated = [...prev];
      const part = { ...updated[index], [field]: value };

      if (field === 'quantity' || field === 'unit_price') {
        part.total_price = (part.quantity || 0) * (part.unit_price || 0);
      }

      updated[index] = part;
      return updated;
    });
  };

  const addPart = () => setParts((prev) => [...prev, { ...emptyPart(), _key: getKey() }]);

  const removePart = (index: number) => {
    setParts((prev) =>
      prev.length <= 1 ? [{ ...emptyPart(), _key: getKey() }] : prev.filter((_, i) => i !== index)
    );
  };

  // ---- Submit ----
  const handleSubmit = () => {
    onSubmit({
      car_id: carId,
      mechanic_text: mechanicText || null,
      status,
      priority,
      reception_date: receptionDate,
      estimated_completion: estimatedCompletion || null,
      km_at_reception: kmAtReception ? Number(kmAtReception) : null,
      internal_notes: internalNotes || null,
      currency,
      exchange_rate: exchangeRate ? Number(exchangeRate) : null,
      items: items.filter((i) => i.description.trim()).map(({ _key, ...rest }) => rest),
      parts: parts.filter((p) => p.part_name.trim()).map(({ _key, ...rest }) => rest),
      pendingPhotos,
    });
  };

  // ---- Shared form content ----
  const formContent = (
    <>
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="general" className="shrink-0">
            General
          </TabsTrigger>
          <TabsTrigger value="items" className="shrink-0">
            Lucrări
          </TabsTrigger>
          <TabsTrigger value="parts" className="shrink-0">
            Piese
          </TabsTrigger>
          <TabsTrigger value="photos" className="shrink-0">
            Fotografii
          </TabsTrigger>
        </TabsList>

        {/* ================================================================ */}
        {/* TAB 1: GENERAL */}
        {/* ================================================================ */}
        <TabsContent value="general" className="space-y-4 mt-4">
          <div className="grid gap-4 grid-cols-1">
            {/* Car — searchable combobox */}
            <div className="space-y-2 sm:col-span-2">
              <Label>Mașină *</Label>
              <Popover open={!fixedCarId && carSearchOpen} onOpenChange={setCarSearchOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={carSearchOpen}
                    disabled={!!fixedCarId}
                    className="w-full justify-between rounded-md font-normal"
                  >
                    {carId
                      ? (() => {
                          const c = cars.find((c) => c.id === carId);
                          return c
                            ? `${c.make} ${c.model} ${c.year ? `(${c.year})` : ''} ${c.registration_number ? `- ${c.registration_number}` : ''}`
                            : 'Selectează mașina';
                        })()
                      : 'Selectează mașina'}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Caută mașina..." />
                    <CommandList>
                      <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                      <CommandGroup>
                        {cars.map((c) => {
                          const label = `${c.make} ${c.model} ${c.year ? `(${c.year})` : ''}`;
                          const regNum = c.registration_number ? ` - ${c.registration_number}` : '';
                          return (
                            <CommandItem
                              key={c.id}
                              value={`${label}${regNum} ${c.id}`}
                              onSelect={() => {
                                setCarId(c.id);
                                setCarSearchOpen(false);
                              }}
                            >
                              <Check
                                className={cn(
                                  'mr-2 h-4 w-4',
                                  carId === c.id ? 'opacity-100' : 'opacity-0'
                                )}
                              />
                              {label}
                              {regNum}
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Status */}
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="rounded-md">
                  <SelectValue placeholder="Selectează status" />
                </SelectTrigger>
                <SelectContent>
                  {SERVICE_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Priority */}
            <div className="space-y-2">
              <Label>Prioritate</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger className="rounded-md">
                  <SelectValue placeholder="Selectează prioritatea" />
                </SelectTrigger>
                <SelectContent>
                  {SERVICE_PRIORITIES.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* KM at entry */}
            <div className="space-y-2">
              <Label>KM Intrare</Label>
              <Input
                type="number"
                className="rounded-md"
                placeholder="ex: 125000"
                value={kmAtReception}
                onChange={(e) => setKmAtReception(e.target.value)}
              />
            </div>

            {/* Appointment date */}
            <div className="space-y-2">
              <Label>Data Programare</Label>
              <DateTimePicker
                value={receptionDate ? new Date(receptionDate) : undefined}
                onChange={(date) => setReceptionDate(date ? date.toISOString() : '')}
                placeholder="Selectează data și ora"
                minHour={6}
                maxHour={22}
                maxMinute={0}
              />
            </div>

            {/* Estimated completion */}
            <div className="space-y-2">
              <Label>Estimare Finalizare</Label>
              <Input
                type="date"
                className="rounded-md"
                value={estimatedCompletion ? estimatedCompletion.slice(0, 10) : ''}
                onChange={(e) =>
                  setEstimatedCompletion(e.target.value ? `${e.target.value}T00:00:00` : '')
                }
              />
            </div>

            {/* Mechanic (text input) */}
            <div className="space-y-2">
              <Label>Mecanic / Service</Label>
              <Input
                className="rounded-md"
                placeholder="ex: Service Auto Popescu"
                value={mechanicText}
                onChange={(e) => setMechanicText(e.target.value)}
              />
            </div>

            {/* Currency toggle */}
            <div className="space-y-2">
              <Label>Monedă</Label>
              <ToggleGroup
                type="single"
                value={currency}
                onValueChange={(v) => {
                  if (v) setCurrency(v as 'RON' | 'EUR');
                }}
                className="justify-start"
              >
                <ToggleGroupItem
                  value="RON"
                  className="rounded-md px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-sm"
                >
                  RON
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="EUR"
                  className="rounded-md px-4 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-sm"
                >
                  EUR
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            {/* Exchange rate */}
            <div className="space-y-2">
              <Label>Curs {currency === 'EUR' ? 'EUR → RON' : 'RON → EUR'}</Label>
              <Input
                type="number"
                step="0.0001"
                className="rounded-md"
                placeholder="ex: 4.97"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
              />
            </div>
          </div>

          {/* Notes */}
          {order ? (
            /* Edit mode: full notes CRUD */
            <div className="space-y-3">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Notițe
              </Label>
              <Textarea
                className="rounded-md"
                placeholder="Scrie o notă nouă..."
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                rows={3}
              />
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  disabled={!newNote.trim() || addNote.isPending}
                  onClick={() => {
                    if (!newNote.trim()) return;
                    addNote.mutate(newNote.trim(), {
                      onSuccess: () => setNewNote(''),
                    });
                  }}
                >
                  {addNote.isPending ? 'Se adaugă...' : 'Adaugă notă'}
                </Button>
              </div>
              {serviceNotes.length > 0 && (
                <div className="space-y-2">
                  {serviceNotes.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-md border bg-white dark:bg-background p-3 space-y-2 overflow-hidden"
                    >
                      {editingNoteId === note.id ? (
                        <div className="space-y-2">
                          <Textarea
                            value={editingNoteContent}
                            onChange={(e) => setEditingNoteContent(e.target.value)}
                            rows={3}
                          />
                          <div className="flex gap-2 justify-end">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7"
                              onClick={() => setEditingNoteId(null)}
                            >
                              Anulează
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              className="h-7"
                              disabled={!editingNoteContent.trim() || updateNote.isPending}
                              onClick={() => {
                                updateNote.mutate(
                                  { noteId: note.id, content: editingNoteContent.trim() },
                                  { onSuccess: () => setEditingNoteId(null) }
                                );
                              }}
                            >
                              {updateNote.isPending ? 'Se salvează...' : 'Salvează'}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
                      )}
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          {note.author?.full_name || 'Necunoscut'} &middot;{' '}
                          {note.created_at
                            ? format(new Date(note.created_at), 'dd MMM yyyy, HH:mm', {
                                locale: ro,
                              })
                            : ''}
                          {note.updated_at && note.updated_at !== note.created_at && ' (editat)'}
                        </span>
                        {note.created_by === profile?.id && editingNoteId !== note.id && (
                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2"
                              onClick={() => {
                                setEditingNoteId(note.id);
                                setEditingNoteContent(note.content);
                              }}
                            >
                              <Pencil className="h-3 w-3 mr-1" />
                              Editează
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-destructive hover:text-destructive"
                              onClick={() => deleteNote.mutate(note.id)}
                              disabled={deleteNote.isPending}
                            >
                              <Trash2 className="h-3 w-3 mr-1" />
                              Șterge
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* New mode: simple textarea */
            <div className="space-y-2">
              <Label>Note</Label>
              <Textarea
                className="rounded-md"
                placeholder="Note vizibile doar pentru echipă..."
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                rows={3}
              />
            </div>
          )}
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB 2: LUCRARI (ITEMS) */}
        {/* ================================================================ */}
        <TabsContent value="items" className="space-y-3 mt-4">
          {items.map((item, index) => (
            <div key={item._key} className="flex gap-2 items-start">
              <div className="flex-1">
                <Input
                  className="rounded-md"
                  placeholder="Descriere lucrare"
                  value={item.description}
                  onChange={(e) => updateItem(index, 'description', e.target.value)}
                />
              </div>
              <Select
                value={item.item_type || 'labor'}
                onValueChange={(v) => updateItem(index, 'item_type', v)}
              >
                <SelectTrigger className="w-[140px] rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SERVICE_ITEM_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                className="w-[80px] rounded-md"
                placeholder="Cant."
                value={item.quantity || ''}
                onChange={(e) => updateItem(index, 'quantity', Number(e.target.value) || 0)}
              />
              <Input
                type="number"
                className="w-[100px] rounded-md"
                placeholder="Pret unit."
                value={item.unit_price || ''}
                onChange={(e) => updateItem(index, 'unit_price', Number(e.target.value) || 0)}
              />
              <span className="w-[90px] text-right text-sm font-medium pt-2">
                {formatCurrency(item.total_price || 0)} {currency}
              </span>
              <Button type="button" variant="ghost" size="sm" onClick={() => removeItem(index)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-md"
            onClick={addItem}
          >
            <Plus className="h-4 w-4 mr-1" />
            Adaugă Lucrare
          </Button>

          <div className="text-right text-sm font-semibold pt-2 border-t">
            Subtotal Manoperă: {formatCurrency(laborSubtotal)} {currency}
          </div>
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB 3: PIESE (PARTS) */}
        {/* ================================================================ */}
        <TabsContent value="parts" className="space-y-3 mt-4">
          {parts.map((part, index) => (
            <div key={part._key} className="flex gap-2 items-start">
              <Input
                className="flex-1 rounded-md"
                placeholder="Denumire piesă"
                value={part.part_name}
                onChange={(e) => updatePart(index, 'part_name', e.target.value)}
              />
              <Input
                type="number"
                className="w-[80px] rounded-md"
                placeholder="Cant."
                value={part.quantity || ''}
                onChange={(e) => updatePart(index, 'quantity', Number(e.target.value) || 0)}
              />
              <Input
                type="number"
                className="w-[100px] rounded-md"
                placeholder="Preț unit."
                value={part.unit_price || ''}
                onChange={(e) => updatePart(index, 'unit_price', Number(e.target.value) || 0)}
              />
              <span className="w-[90px] text-right text-sm font-medium pt-2">
                {formatCurrency(part.total_price || 0)} {currency}
              </span>
              <Button type="button" variant="ghost" size="sm" onClick={() => removePart(index)}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-md"
            onClick={addPart}
          >
            <Plus className="h-4 w-4 mr-1" />
            Adaugă Piesă
          </Button>

          <div className="text-right text-sm font-semibold pt-2 border-t">
            Subtotal Piese: {formatCurrency(partsSubtotal)} {currency}
          </div>
        </TabsContent>

        {/* ================================================================ */}
        {/* TAB 4: FOTOGRAFII */}
        {/* ================================================================ */}
        <TabsContent value="photos" className="space-y-4 mt-4">
          <ServicePhotoUpload
            serviceOrderId={order?.id || null}
            pendingPhotos={pendingPhotos}
            onPendingChange={setPendingPhotos}
          />
        </TabsContent>
      </Tabs>

      {/* ================================================================ */}
      {/* SHARED FOOTER — matches car form pattern */}
      {/* ================================================================ */}
      <div className="flex justify-between pt-3 border-t">
        <div>
          {activeTab !== 'general' && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => {
                const order = ['general', 'items', 'parts', 'photos'];
                const idx = order.indexOf(activeTab);
                if (idx > 0) setActiveTab(order[idx - 1]);
              }}
            >
              Înapoi
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8"
            onClick={() => onOpenChange(false)}
          >
            Anulează
          </Button>
          {activeTab === 'photos' ? (
            <Button
              size="sm"
              className="h-8"
              onClick={handleSubmit}
              disabled={isSubmitting || !carId}
            >
              {isSubmitting ? 'Se salvează...' : order ? 'Salvează' : 'Adaugă Comandă'}
            </Button>
          ) : (
            <>
              {order && (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  className="h-8"
                  onClick={handleSubmit}
                  disabled={isSubmitting || !carId}
                >
                  <Save className="h-4 w-4 mr-1" />
                  {isSubmitting ? 'Se salvează...' : 'Actualizează'}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                className="h-8"
                onClick={() => {
                  const tabOrder = ['general', 'items', 'parts', 'photos'];
                  const idx = tabOrder.indexOf(activeTab);
                  if (idx < tabOrder.length - 1) setActiveTab(tabOrder[idx + 1]);
                }}
              >
                Continuă
              </Button>
            </>
          )}
        </div>
      </div>
    </>
  );

  // ---- Render ----
  if (mode === 'page') {
    if (!open) return null;
    return (
      <div className="space-y-6">
        <Button variant="default" size="sm" onClick={() => onOpenChange(false)}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Înapoi la service
        </Button>
        <div className="max-w-3xl mx-auto space-y-6">
          <div>
            <h1 className="text-xl font-bold">
              {order ? 'Editează Comanda' : 'Comandă Nouă de Service'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {order
                ? `Comandă ${order.order_number}`
                : 'Completează datele pentru a crea o comandă nouă de service.'}
            </p>
          </div>
          {formContent}
        </div>
      </div>
    );
  }

  // ---- Dialog mode: simplified form (essentials only) ----
  const dialogContent = (
    <div className="space-y-4">
      {/* Car — searchable combobox */}
      <div className="space-y-2">
        <Label className="text-sm">Mașină *</Label>
        <Popover open={!fixedCarId && carSearchOpen} onOpenChange={setCarSearchOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              role="combobox"
              aria-expanded={carSearchOpen}
              disabled={!!fixedCarId}
              className="w-full justify-between rounded-md font-normal h-8 text-sm"
            >
              {carId
                ? (() => {
                    const c = cars.find((car) => car.id === carId);
                    return c
                      ? `${c.make} ${c.model} ${c.year ? `(${c.year})` : ''}`
                      : 'Selectează mașina';
                  })()
                : 'Selectează mașina'}
              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
            <Command>
              <CommandInput placeholder="Caută mașina..." />
              <CommandList>
                <CommandEmpty>Nicio mașină găsită.</CommandEmpty>
                <CommandGroup>
                  {cars.map((c) => {
                    const carLabel = `${c.make} ${c.model} ${c.year ? `(${c.year})` : ''}`;
                    return (
                      <CommandItem
                        key={c.id}
                        value={`${carLabel} ${c.id}`}
                        onSelect={() => {
                          setCarId(c.id);
                          setCarSearchOpen(false);
                        }}
                      >
                        <Check
                          className={cn(
                            'mr-2 h-4 w-4',
                            carId === c.id ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        {carLabel}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      {/* Status + Priority */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label className="text-sm">Status</Label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SERVICE_STATUSES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label className="text-sm">Prioritate</Label>
          <Select value={priority} onValueChange={setPriority}>
            <SelectTrigger className="h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SERVICE_PRIORITIES.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Date + Mechanic */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label className="text-sm">Data Programare</Label>
          <DateTimePicker
            value={receptionDate ? new Date(receptionDate) : undefined}
            onChange={(date) => setReceptionDate(date ? date.toISOString() : '')}
            placeholder="Selectează data"
            minHour={6}
            maxHour={22}
            maxMinute={0}
          />
        </div>
        <div className="space-y-2">
          <Label className="text-sm">Mecanic / Service</Label>
          <Input
            className="h-8 text-sm"
            placeholder="ex: Service Auto Popescu"
            value={mechanicText}
            onChange={(e) => setMechanicText(e.target.value)}
          />
        </div>
      </div>

      {/* KM */}
      <div className="space-y-2">
        <Label className="text-sm">KM Intrare</Label>
        <Input
          type="number"
          className="h-8 text-sm"
          placeholder="ex: 125000"
          value={kmAtReception}
          onChange={(e) => setKmAtReception(e.target.value)}
        />
      </div>

      {/* Internal notes */}
      <div className="space-y-2">
        <Label className="text-sm">Note interne</Label>
        <Textarea
          className="text-sm"
          rows={3}
          placeholder="Observații pentru echipă..."
          value={internalNotes}
          onChange={(e) => setInternalNotes(e.target.value)}
        />
      </div>

      {/* Footer */}
      <div className="flex justify-end gap-2 pt-3 border-t">
        <Button variant="outline" size="sm" className="h-8" onClick={() => onOpenChange(false)}>
          Anulează
        </Button>
        <Button size="sm" className="h-8" onClick={handleSubmit} disabled={isSubmitting || !carId}>
          {isSubmitting ? 'Se salvează...' : order ? 'Salvează' : 'Programează'}
        </Button>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">
            {order ? 'Editează Comanda' : 'Programează Service'}
          </DialogTitle>
          <DialogDescription>
            {order
              ? `Editează detaliile comenzii ${order.order_number}.`
              : 'Completează datele esențiale. Lucrări și piese pot fi adăugate ulterior.'}
          </DialogDescription>
        </DialogHeader>
        {dialogContent}
      </DialogContent>
    </Dialog>
  );
}
