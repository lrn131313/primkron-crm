import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useFieldArray, useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { z } from 'zod';

import { useAuth } from '@/hooks/useAuth';
import { useServiceNotes, type ServiceNote } from '@/hooks/useServiceNotes';
import {
  type ServiceItemInsert,
  type ServiceOrderInsert,
  type ServiceOrderWithRelations,
  type ServicePartInsert,
} from '@/hooks/useServiceOrders';
import { supabase } from '@/integrations/supabase/client';
import { type PendingPhoto } from '@/components/service/ServicePhotoUpload';

export const SERVICE_FORM_TABS = ['general', 'lucrari', 'piese', 'fotografii'] as const;
export type ServiceFormTabValue = (typeof SERVICE_FORM_TABS)[number];

export const SERVICE_FORM_STEPS: { value: ServiceFormTabValue; label: string; sublabel: string }[] =
  [
    { value: 'general', label: 'General', sublabel: '' },
    { value: 'lucrari', label: 'Lucrări', sublabel: '' },
    { value: 'piese', label: 'Piese', sublabel: '' },
    { value: 'fotografii', label: 'Fotografii', sublabel: '' },
  ];

export interface ServiceCarOption {
  id: string;
  make: string;
  model: string;
  year: number | null;
  registration_number: string | null;
}

// ============================================================================
// ZOD SCHEMA
// ============================================================================

const nullableNumber = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? null : Number(val)),
  z.number().nullable().default(null)
);

const serviceItemSchema = z.object({
  id: z.string().optional(),
  item_type: z.string().default('labor'),
  description: z.string().default(''),
  quantity: z.coerce.number().min(0).default(1),
  unit_price: z.coerce.number().min(0).default(0),
  sort_order: z.number().optional().nullable(),
});

const servicePartSchema = z.object({
  id: z.string().optional(),
  part_name: z.string().default(''),
  part_number: z.string().nullable().default(null),
  quantity: z.coerce.number().min(0).default(1),
  unit_price: z.coerce.number().min(0).default(0),
  supplier: z.string().nullable().default(null),
  sort_order: z.number().optional().nullable(),
});

export const serviceFormSchema = z.object({
  car_id: z.string().min(1, 'Mașina este obligatorie'),
  status: z.enum(['scheduled', 'in_service', 'completed', 'cancelled']).default('scheduled'),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
  reception_date: z.string().min(1, 'Data recepției este obligatorie'),
  estimated_completion: z.string().nullable().default(null),
  km_at_reception: nullableNumber.pipe(z.number().int().min(0).nullable()),
  mechanic_text: z.string().nullable().default(null),
  internal_notes: z.string().nullable().default(null),
  currency: z.enum(['RON', 'EUR']).default('RON'),
  exchange_rate: nullableNumber.pipe(z.number().min(0).nullable()),
  items: z.array(serviceItemSchema).default([]),
  parts: z.array(servicePartSchema).default([]),
});

export type ServiceFormValues = z.infer<typeof serviceFormSchema>;

const EMPTY_VALUES: ServiceFormValues = {
  car_id: '',
  status: 'scheduled',
  priority: 'normal',
  reception_date: '',
  estimated_completion: null,
  km_at_reception: null,
  mechanic_text: null,
  internal_notes: null,
  currency: 'RON',
  exchange_rate: null,
  items: [{ item_type: 'labor', description: '', quantity: 1, unit_price: 0 }],
  parts: [{ part_name: '', part_number: null, quantity: 1, unit_price: 0, supplier: null }],
};

// ============================================================================
// HELPERS
// ============================================================================

function getTabWithFirstError(errors: Record<string, unknown>): ServiceFormTabValue | null {
  if (
    errors.car_id ||
    errors.reception_date ||
    errors.status ||
    errors.priority ||
    errors.km_at_reception ||
    errors.mechanic_text ||
    errors.internal_notes ||
    errors.currency ||
    errors.exchange_rate ||
    errors.estimated_completion
  )
    return 'general';
  if (errors.items) return 'lucrari';
  if (errors.parts) return 'piese';
  return null;
}

const toLocalDatetime = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
};

const isValidTab = (tab?: string): tab is ServiceFormTabValue =>
  !!tab && (SERVICE_FORM_TABS as readonly string[]).includes(tab);

function mapOrderToFormValues(order: ServiceOrderWithRelations): ServiceFormValues {
  return {
    car_id: order.car_id,
    status: order.status || 'scheduled',
    priority: order.priority,
    reception_date: toLocalDatetime(order.reception_date),
    estimated_completion: toLocalDatetime(order.estimated_completion) || null,
    km_at_reception: order.km_at_reception ?? null,
    mechanic_text: order.mechanic_text || null,
    internal_notes: order.internal_notes || null,
    currency: order.currency || 'RON',
    exchange_rate: order.exchange_rate ?? null,
    items:
      order.service_items.length > 0
        ? order.service_items.map((item) => ({
            id: item.id,
            description: item.description,
            item_type: item.item_type,
            quantity: item.quantity,
            unit_price: item.unit_price,
            sort_order: item.sort_order,
          }))
        : EMPTY_VALUES.items,
    parts:
      order.service_parts.length > 0
        ? order.service_parts.map((part) => ({
            id: part.id,
            part_name: part.part_name,
            part_number: part.part_number,
            quantity: part.quantity,
            unit_price: part.unit_price,
            supplier: part.supplier,
            sort_order: part.sort_order,
          }))
        : EMPTY_VALUES.parts,
  };
}

// ============================================================================
// TYPES
// ============================================================================

export interface ServiceFormSubmitData extends ServiceOrderInsert {
  pendingPhotos: PendingPhoto[];
}

export interface UseServiceFormParams {
  open: boolean;
  order: ServiceOrderWithRelations | null;
  defaultTab?: string;
  fixedCarId?: string;
  onSubmit: (data: ServiceFormSubmitData) => Promise<void> | void;
  onClose: () => void;
  onTabChangeExternal?: (tab: string) => void;
}

export interface UseServiceFormResult {
  form: UseFormReturn<ServiceFormValues>;
  itemFields: {
    fields: Array<ServiceFormValues['items'][number] & { _rhf_id: string }>;
    append: (value: ServiceFormValues['items'][number]) => void;
    remove: (index: number) => void;
  };
  partFields: {
    fields: Array<ServiceFormValues['parts'][number] & { _rhf_id: string }>;
    append: (value: ServiceFormValues['parts'][number]) => void;
    remove: (index: number) => void;
  };
  laborSubtotal: number;
  partsSubtotal: number;
  order: ServiceOrderWithRelations | null;
  currentUserId: string | null;
  isCarLocked: boolean;
  cars: ServiceCarOption[];
  activeTab: ServiceFormTabValue;
  setActiveTab: (tab: ServiceFormTabValue) => void;
  handleTabChange: (tab: string) => void;
  handleContinue: () => void;
  handleBack: () => void;
  carSearchOpen: boolean;
  setCarSearchOpen: (value: boolean) => void;
  pendingPhotos: PendingPhoto[];
  setPendingPhotos: (value: PendingPhoto[]) => void;
  serviceNotes: ServiceNote[];
  notesLoading: boolean;
  addNote: ReturnType<typeof useServiceNotes>['addNote'];
  updateNote: ReturnType<typeof useServiceNotes>['updateNote'];
  deleteNote: ReturnType<typeof useServiceNotes>['deleteNote'];
  newNote: string;
  setNewNote: (value: string) => void;
  editingNoteId: string | null;
  setEditingNoteId: (value: string | null) => void;
  editingNoteContent: string;
  setEditingNoteContent: (value: string) => void;
  onFormSubmit: (e?: React.BaseSyntheticEvent) => Promise<void>;
  canSubmit: boolean;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (value: boolean) => void;
  handleCloseAttempt: () => void;
  confirmClose: () => void;
}

// ============================================================================
// HOOK
// ============================================================================

export function useServiceForm({
  open,
  order,
  defaultTab,
  fixedCarId,
  onSubmit,
  onClose,
  onTabChangeExternal,
}: UseServiceFormParams): UseServiceFormResult {
  const { profile } = useAuth();

  // ── RHF form ───────────────────────────────────────────────────────
  const initialValues = order
    ? mapOrderToFormValues(order)
    : { ...EMPTY_VALUES, car_id: fixedCarId || '' };
  const form = useForm<ServiceFormValues>({
    resolver: zodResolver(serviceFormSchema),
    defaultValues: initialValues,
    mode: 'onBlur',
    reValidateMode: 'onChange',
  });

  const itemFields = useFieldArray({ control: form.control, name: 'items', keyName: '_rhf_id' });
  const partFields = useFieldArray({ control: form.control, name: 'parts', keyName: '_rhf_id' });

  // ── UI state (NOT form data) ──────────────────────────────────────
  const [activeTab, setActiveTabState] = useState<ServiceFormTabValue>(
    isValidTab(defaultTab) ? defaultTab : 'general'
  );
  const [carSearchOpen, setCarSearchOpen] = useState(false);
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  // Notes (mutations, not form state)
  const {
    notes: serviceNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useServiceNotes(order?.id || null);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  // ── Photo cleanup ref ──────────────────────────────────────────────
  const pendingPhotosRef = useRef<PendingPhoto[]>([]);
  useEffect(() => {
    pendingPhotosRef.current = pendingPhotos;
  }, [pendingPhotos]);
  useEffect(() => {
    return () => {
      pendingPhotosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  // ── Cars query ─────────────────────────────────────────────────────
  const { data: cars = [] } = useQuery({
    queryKey: ['cars_select', profile?.dealership_id],
    queryFn: async () => {
      const { data } = await supabase
        .from('cars')
        .select('id, make, model, year, registration_number')
        .eq('dealership_id', profile?.dealership_id!)
        .order('make');
      return (data || []) as ServiceCarOption[];
    },
    enabled: !!profile?.dealership_id && open,
  });

  // ── form.reset — ONLY when entity identity changes ────────────────
  const orderIdRef = useRef<string | undefined>();
  useEffect(() => {
    if (!open) {
      // Clear orderIdRef so reopening the same order resets the form
      orderIdRef.current = undefined;
      return;
    }

    // Reset UI state on every open
    setActiveTabState(isValidTab(defaultTab) ? defaultTab : 'general');
    setCarSearchOpen(false);
    setNewNote('');
    setEditingNoteId(null);
    setEditingNoteContent('');
    setShowCloseConfirm(false);
    pendingPhotosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    pendingPhotosRef.current = [];
    setPendingPhotos([]);

    // Reset form ONLY when entity identity changes
    const currentOrderId = order?.id;
    if (currentOrderId === orderIdRef.current && currentOrderId !== undefined) return;
    orderIdRef.current = currentOrderId;

    if (order) {
      form.reset(mapOrderToFormValues(order));
    } else {
      form.reset({
        ...EMPTY_VALUES,
        car_id: fixedCarId || '',
      });
    }
  }, [open, order, form, fixedCarId, defaultTab]);

  // Sync defaultTab → URL on first open
  useEffect(() => {
    if (!open) return;
    if (isValidTab(defaultTab)) return;
    onTabChangeExternal?.(activeTab);
  }, [open]);

  // ── Dirty tracking + beforeunload ──────────────────────────────────
  const isDirty = form.formState.isDirty || pendingPhotos.length > 0;

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // ── Computed: subtotals (useWatch for isolated re-renders) ──────────
  const watchedItems = useWatch({ control: form.control, name: 'items' });
  const watchedParts = useWatch({ control: form.control, name: 'parts' });

  const laborSubtotal = useMemo(
    () =>
      (watchedItems || []).reduce(
        (sum, item) => sum + (item.quantity || 0) * (item.unit_price || 0),
        0
      ),
    [watchedItems]
  );
  const partsSubtotal = useMemo(
    () =>
      (watchedParts || []).reduce(
        (sum, part) => sum + (part.quantity || 0) * (part.unit_price || 0),
        0
      ),
    [watchedParts]
  );

  // ── Tab navigation ─────────────────────────────────────────────────
  const setActiveTab = useCallback((tab: ServiceFormTabValue) => {
    setActiveTabState(tab);
  }, []);

  const handleTabChange = useCallback(
    (tab: string) => {
      if (!isValidTab(tab)) return;
      setActiveTabState(tab);
      onTabChangeExternal?.(tab);
    },
    [onTabChangeExternal]
  );

  const handleContinue = useCallback(() => {
    const currentIndex = SERVICE_FORM_TABS.indexOf(activeTab);
    if (currentIndex < SERVICE_FORM_TABS.length - 1) {
      const next = SERVICE_FORM_TABS[currentIndex + 1];
      setActiveTabState(next);
      onTabChangeExternal?.(next);
    }
  }, [activeTab, onTabChangeExternal]);

  const handleBack = useCallback(() => {
    const currentIndex = SERVICE_FORM_TABS.indexOf(activeTab);
    if (currentIndex > 0) {
      const prev = SERVICE_FORM_TABS[currentIndex - 1];
      setActiveTabState(prev);
      onTabChangeExternal?.(prev);
    }
  }, [activeTab, onTabChangeExternal]);

  // ── Close handling ─────────────────────────────────────────────────
  const handleCloseAttempt = useCallback(() => {
    if (isDirty && !order) {
      setShowCloseConfirm(true);
      return;
    }
    onClose();
  }, [isDirty, onClose, order]);

  const confirmClose = useCallback(() => {
    setShowCloseConfirm(false);
    onClose();
  }, [onClose]);

  // ── Submit via RHF handleSubmit ────────────────────────────────────
  const onFormSubmit = form.handleSubmit(
    (data) => {
      const submitData = {
        car_id: data.car_id,
        mechanic_text: data.mechanic_text || null,
        status: data.status,
        priority: data.priority,
        reception_date: data.reception_date,
        estimated_completion: data.estimated_completion || null,
        km_at_reception: data.km_at_reception,
        internal_notes: data.internal_notes || null,
        currency: data.currency,
        exchange_rate: data.exchange_rate,
        items: data.items
          .filter((item) => item.description.trim())
          .map((item, i) => ({
            ...(item.id ? { id: item.id } : {}),
            description: item.description,
            item_type: item.item_type,
            quantity: item.quantity,
            unit_price: item.unit_price,
            total_price: item.quantity * item.unit_price,
            sort_order: i,
          })),
        parts: data.parts
          .filter((part) => part.part_name.trim())
          .map((part, i) => ({
            ...(part.id ? { id: part.id } : {}),
            part_name: part.part_name,
            part_number: part.part_number,
            quantity: part.quantity,
            unit_price: part.unit_price,
            total_price: part.quantity * part.unit_price,
            supplier: part.supplier,
            sort_order: i,
          })),
        pendingPhotos: pendingPhotosRef.current,
      };
      return onSubmit(submitData);
    },
    (errors) => {
      const tab = getTabWithFirstError(errors);
      if (tab) {
        setActiveTabState(tab);
        onTabChangeExternal?.(tab);
      }
    }
  );

  // ── canSubmit ──────────────────────────────────────────────────────
  const watchedCarId = form.watch('car_id');
  const canSubmit = !!watchedCarId;

  // ── Return ─────────────────────────────────────────────────────────
  return {
    form,
    itemFields: { fields: itemFields.fields, append: itemFields.append, remove: itemFields.remove },
    partFields: { fields: partFields.fields, append: partFields.append, remove: partFields.remove },
    laborSubtotal,
    partsSubtotal,
    order,
    currentUserId: profile?.id || null,
    isCarLocked: !!fixedCarId,
    cars,
    activeTab,
    setActiveTab,
    handleTabChange,
    handleContinue,
    handleBack,
    carSearchOpen,
    setCarSearchOpen,
    pendingPhotos,
    setPendingPhotos,
    serviceNotes,
    notesLoading,
    addNote,
    updateNote,
    deleteNote,
    newNote,
    setNewNote,
    editingNoteId,
    setEditingNoteId,
    editingNoteContent,
    setEditingNoteContent,
    onFormSubmit,
    canSubmit,
    showCloseConfirm,
    setShowCloseConfirm,
    handleCloseAttempt,
    confirmClose,
  };
}
