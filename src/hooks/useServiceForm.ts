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

export type ServiceFormPreStep = 'select' | 'form';

export interface UseServiceFormResult {
  form: UseFormReturn<ServiceFormValues>;
  preStep: ServiceFormPreStep;
  onCarSelectContinue: () => void;
  onRequestCarChange: () => void;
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
  // Pre-step: EDIT mode + fixedCarId skip the car-select screen.
  const [preStep, setPreStep] = useState<ServiceFormPreStep>(() =>
    order || fixedCarId ? 'form' : 'select'
  );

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
      orderIdRef.current = undefined;
      return;
    }

    setActiveTabState(isValidServiceTab(defaultTab) ? defaultTab : 'general');
    setPreStep(order || fixedCarId ? 'form' : 'select');
    setCarSearchOpen(false);
    setNewNote('');
    setEditingNoteId(null);
    setEditingNoteContent('');
    setShowCloseConfirm(false);
    pendingPhotosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    pendingPhotosRef.current = [];
    setPendingPhotos([]);

    const currentOrderId = order?.id;
    if (currentOrderId === orderIdRef.current && currentOrderId !== undefined) return;
    orderIdRef.current = currentOrderId;

    if (order) {
      form.reset(serviceOrderToFormValues(order));
    } else {
      form.reset({
        ...EMPTY_SERVICE_FORM_VALUES,
        car_id: fixedCarId || '',
      });
    }
  }, [open, order, form, fixedCarId, defaultTab]);

  // Sync defaultTab → URL on first open
  useEffect(() => {
    if (!open) return;
    if (isValidServiceTab(defaultTab)) return;
    onTabChangeExternal?.(activeTab);
  }, [open, activeTab, defaultTab, onTabChangeExternal]);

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

  // ── Pre-step (car-select screen) ───────────────────────────────────
  const onCarSelectContinue = useCallback(() => {
    if (!form.getValues('car_id')) return;
    setPreStep('form');
  }, [form]);

  const onRequestCarChange = useCallback(() => {
    if (order) return; // edit mode: car is locked to the order
    setPreStep('select');
  }, [order]);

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
    preStep,
    onCarSelectContinue,
    onRequestCarChange,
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
