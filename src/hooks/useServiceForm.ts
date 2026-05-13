import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type UseFormReturn, useFieldArray, useForm, useWatch } from 'react-hook-form';
import type { PendingPhoto } from '@/components/service/ServicePhotoUpload';
import {
  EMPTY_SERVICE_FORM_VALUES,
  formValuesToSubmit,
  type ServiceFormSubmitData,
  serviceOrderToFormValues,
} from '@/features/service-form/mappers';
import {
  getTabWithFirstError,
  isValidServiceTab,
  SERVICE_FORM_TABS,
  type ServiceFormTabValue,
  type ServiceFormValues,
  serviceFormSchema,
} from '@/features/service-form/schema';
import { useAuth } from '@/hooks/useAuth';
import { type ServiceNote, useServiceNotes } from '@/hooks/useServiceNotes';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';
import { supabase } from '@/integrations/supabase/client';

export type { ServiceFormSubmitData } from '@/features/service-form/mappers';
// Re-export for consumers that imported from this hook historically.
export {
  SERVICE_FORM_STEPS,
  SERVICE_FORM_TABS,
  type ServiceFormTabValue,
  type ServiceFormValues,
  serviceFormSchema,
} from '@/features/service-form/schema';

export interface ServiceCarOption {
  id: string;
  make: string;
  model: string;
  year: number | null;
  registration_number: string | null;
  mileage: number | null;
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
    ? serviceOrderToFormValues(order)
    : { ...EMPTY_SERVICE_FORM_VALUES, car_id: fixedCarId || '' };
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
    isValidServiceTab(defaultTab) ? defaultTab : 'general'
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
  } = useServiceNotes(order?.id || null, order?.car_id ?? null);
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
    queryKey: ['cars_select_for_service', profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];
      const { data } = await supabase
        .from('cars')
        .select('id, make, model, year, registration_number, mileage')
        .eq('dealership_id', profile.dealership_id)
        .is('deleted_at', null)
        .order('make')
        .limit(500);
      return (data || []) as ServiceCarOption[];
    },
    enabled: !!profile?.dealership_id && open,
  });

  // ── Form + UI hydration — fires on first open and when the underlying
  // order identity actually changes. MUST NOT depend on defaultTab/activeTab:
  // the page wrapper syncs the active tab back to the URL on every click,
  // and if this effect re-ran, form.reset() would wipe pendingPhotos + all
  // in-progress user input on every tab switch.
  const orderIdRef = useRef<string | undefined>();
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (!open) {
      hydratedRef.current = false;
      orderIdRef.current = undefined;
      return;
    }

    const currentOrderId = order?.id;
    if (hydratedRef.current && currentOrderId === orderIdRef.current) return;
    hydratedRef.current = true;
    orderIdRef.current = currentOrderId;

    setCarSearchOpen(false);
    setNewNote('');
    setEditingNoteId(null);
    setEditingNoteContent('');
    setShowCloseConfirm(false);
    pendingPhotosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    pendingPhotosRef.current = [];
    setPendingPhotos([]);

    if (order) {
      form.reset(serviceOrderToFormValues(order));
    } else {
      form.reset({
        ...EMPTY_SERVICE_FORM_VALUES,
        car_id: fixedCarId || '',
      });
    }
  }, [open, order, form, fixedCarId]);

  // ── Seed activeTab from ?tab=... on first open only ───────────────
  const tabSeededRef = useRef(false);
  useEffect(() => {
    if (!open) {
      tabSeededRef.current = false;
      return;
    }
    if (tabSeededRef.current) return;
    tabSeededRef.current = true;
    if (isValidServiceTab(defaultTab)) {
      setActiveTabState(defaultTab);
    } else {
      onTabChangeExternal?.(activeTab);
    }
  }, [open, defaultTab, activeTab, onTabChangeExternal]);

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
      if (!isValidServiceTab(tab)) return;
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
      return onSubmit(formValuesToSubmit(data, pendingPhotosRef.current));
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
