import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '@/hooks/useAuth';
import { useServiceNotes, type ServiceNote } from '@/hooks/useServiceNotes';
import {
  type ServiceItemInsert,
  type ServiceOrderInsert,
  type ServiceOrderStatus,
  type ServiceOrderWithRelations,
  type ServicePartInsert,
  type ServicePriority,
} from '@/hooks/useServiceOrders';
import { supabase } from '@/integrations/supabase/client';
import { type PendingPhoto } from '@/components/service/ServicePhotoUpload';

export const SERVICE_FORM_TABS = ['general', 'items', 'parts', 'photos'] as const;
export type ServiceFormTabValue = (typeof SERVICE_FORM_TABS)[number];

export const SERVICE_FORM_STEPS: { value: ServiceFormTabValue; label: string; sublabel: string }[] =
  [
    { value: 'general', label: 'General', sublabel: '' },
    { value: 'items', label: 'Lucrări', sublabel: '' },
    { value: 'parts', label: 'Piese', sublabel: '' },
    { value: 'photos', label: 'Fotografii', sublabel: '' },
  ];

export interface ServiceCarOption {
  id: string;
  make: string;
  model: string;
  year: number | null;
  registration_number: string | null;
}

export interface ServiceFormItem extends ServiceItemInsert {
  _key: string;
}

export interface ServiceFormPart extends ServicePartInsert {
  _key: string;
}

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
  order: ServiceOrderWithRelations | null;
  currentUserId: string | null;
  isCarLocked: boolean;
  cars: ServiceCarOption[];
  activeTab: ServiceFormTabValue;
  setActiveTab: (tab: ServiceFormTabValue) => void;
  handleTabChange: (tab: string) => void;
  handleContinue: () => void;
  handleBack: () => void;
  carId: string;
  setCarId: (value: string) => void;
  carSearchOpen: boolean;
  setCarSearchOpen: (value: boolean) => void;
  mechanicText: string;
  setMechanicText: (value: string) => void;
  status: ServiceOrderStatus;
  setStatus: (value: ServiceOrderStatus) => void;
  priority: ServicePriority;
  setPriority: (value: ServicePriority) => void;
  receptionDate: string;
  setReceptionDate: (value: string) => void;
  estimatedCompletion: string;
  setEstimatedCompletion: (value: string) => void;
  kmAtReception: string;
  setKmAtReception: (value: string) => void;
  internalNotes: string;
  setInternalNotes: (value: string) => void;
  currency: 'RON' | 'EUR';
  setCurrency: (value: 'RON' | 'EUR') => void;
  exchangeRate: string;
  setExchangeRate: (value: string) => void;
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
  items: ServiceFormItem[];
  parts: ServiceFormPart[];
  laborSubtotal: number;
  partsSubtotal: number;
  updateItem: (index: number, field: keyof ServiceItemInsert, value: string | number) => void;
  addItem: () => void;
  removeItem: (index: number) => void;
  updatePart: (index: number, field: keyof ServicePartInsert, value: string | number) => void;
  addPart: () => void;
  removePart: (index: number) => void;
  handleSubmit: () => void;
  canSubmit: boolean;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (value: boolean) => void;
  handleCloseAttempt: () => void;
  confirmClose: () => void;
}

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

const toLocalDatetime = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
};

const isValidTab = (tab?: string): tab is ServiceFormTabValue =>
  !!tab && (SERVICE_FORM_TABS as readonly string[]).includes(tab);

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
  const [activeTab, setActiveTab] = useState<ServiceFormTabValue>(
    isValidTab(defaultTab) ? defaultTab : 'general'
  );
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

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

  const nextKeyRef = useRef(0);
  const pendingPhotosRef = useRef<PendingPhoto[]>([]);
  const getKey = useCallback(() => `k${nextKeyRef.current++}`, []);

  const [items, setItems] = useState<ServiceFormItem[]>([{ ...emptyItem(), _key: 'k0' }]);
  const [parts, setParts] = useState<ServiceFormPart[]>([{ ...emptyPart(), _key: 'k0' }]);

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

  useEffect(() => {
    pendingPhotosRef.current = pendingPhotos;
  }, [pendingPhotos]);

  useEffect(() => {
    return () => {
      pendingPhotosRef.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    nextKeyRef.current = 0;
    setActiveTab(isValidTab(defaultTab) ? defaultTab : 'general');
    setCarSearchOpen(false);
    setNewNote('');
    setEditingNoteId(null);
    setEditingNoteContent('');
    setShowCloseConfirm(false);
    pendingPhotosRef.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
    pendingPhotosRef.current = [];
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
      setCurrency('RON');
      setExchangeRate(order.exchange_rate?.toString() || '');
      setItems(
        order.service_items.length > 0
          ? order.service_items.map((item) => ({
              description: item.description,
              item_type: item.item_type,
              quantity: item.quantity,
              unit_price: item.unit_price,
              total_price: item.total_price,
              sort_order: item.sort_order,
              _key: getKey(),
            }))
          : [{ ...emptyItem(), _key: getKey() }]
      );
      setParts(
        order.service_parts.length > 0
          ? order.service_parts.map((part) => ({
              part_name: part.part_name,
              part_number: part.part_number,
              quantity: part.quantity,
              unit_price: part.unit_price,
              total_price: part.total_price,
              supplier: part.supplier,
              sort_order: part.sort_order,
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
  }, [open, order, getKey, fixedCarId]);

  useEffect(() => {
    if (!open) return;
    if (isValidTab(defaultTab)) return;
    onTabChangeExternal?.(activeTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const isDirty =
    mechanicText !== '' ||
    internalNotes !== '' ||
    receptionDate !== '' ||
    kmAtReception !== '' ||
    items.some((item) => item.description.trim() !== '') ||
    parts.some((part) => part.part_name.trim() !== '') ||
    pendingPhotos.length > 0;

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

  const laborSubtotal = useMemo(
    () => items.reduce((sum, item) => sum + (item.total_price || 0), 0),
    [items]
  );
  const partsSubtotal = useMemo(
    () => parts.reduce((sum, part) => sum + (part.total_price || 0), 0),
    [parts]
  );

  const updateItem = (index: number, field: keyof ServiceItemInsert, value: string | number) => {
    setItems((prev) => {
      const next = [...prev];
      const item = { ...next[index], [field]: value };
      if (field === 'quantity' || field === 'unit_price') {
        item.total_price = (item.quantity || 0) * (item.unit_price || 0);
      }
      next[index] = item as ServiceFormItem;
      return next;
    });
  };

  const addItem = () => setItems((prev) => [...prev, { ...emptyItem(), _key: getKey() }]);
  const removeItem = (index: number) => {
    setItems((prev) =>
      prev.length <= 1 ? [{ ...emptyItem(), _key: getKey() }] : prev.filter((_, i) => i !== index)
    );
  };

  const updatePart = (index: number, field: keyof ServicePartInsert, value: string | number) => {
    setParts((prev) => {
      const next = [...prev];
      const part = { ...next[index], [field]: value };
      if (field === 'quantity' || field === 'unit_price') {
        part.total_price = (part.quantity || 0) * (part.unit_price || 0);
      }
      next[index] = part as ServiceFormPart;
      return next;
    });
  };

  const addPart = () => setParts((prev) => [...prev, { ...emptyPart(), _key: getKey() }]);
  const removePart = (index: number) => {
    setParts((prev) =>
      prev.length <= 1 ? [{ ...emptyPart(), _key: getKey() }] : prev.filter((_, i) => i !== index)
    );
  };

  const handleTabChange = useCallback(
    (tab: string) => {
      if (!isValidTab(tab)) return;
      setActiveTab(tab);
      onTabChangeExternal?.(tab);
    },
    [onTabChangeExternal]
  );

  const handleContinue = useCallback(() => {
    const currentIndex = SERVICE_FORM_TABS.indexOf(activeTab);
    if (currentIndex < SERVICE_FORM_TABS.length - 1) {
      const next = SERVICE_FORM_TABS[currentIndex + 1];
      setActiveTab(next);
      onTabChangeExternal?.(next);
    }
  }, [activeTab, onTabChangeExternal]);

  const handleBack = useCallback(() => {
    const currentIndex = SERVICE_FORM_TABS.indexOf(activeTab);
    if (currentIndex > 0) {
      const prev = SERVICE_FORM_TABS[currentIndex - 1];
      setActiveTab(prev);
      onTabChangeExternal?.(prev);
    }
  }, [activeTab, onTabChangeExternal]);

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

  const handleSubmit = useCallback(() => {
    void onSubmit({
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
      items: items.filter((item) => item.description.trim()).map(({ _key, ...rest }) => rest),
      parts: parts.filter((part) => part.part_name.trim()).map(({ _key, ...rest }) => rest),
      pendingPhotos,
    });
  }, [
    onSubmit,
    carId,
    mechanicText,
    status,
    priority,
    receptionDate,
    estimatedCompletion,
    kmAtReception,
    internalNotes,
    currency,
    exchangeRate,
    items,
    parts,
    pendingPhotos,
  ]);

  return {
    order,
    currentUserId: profile?.id || null,
    isCarLocked: !!fixedCarId,
    cars,
    activeTab,
    setActiveTab,
    handleTabChange,
    handleContinue,
    handleBack,
    carId,
    setCarId,
    carSearchOpen,
    setCarSearchOpen,
    mechanicText,
    setMechanicText,
    status,
    setStatus,
    priority,
    setPriority,
    receptionDate,
    setReceptionDate,
    estimatedCompletion,
    setEstimatedCompletion,
    kmAtReception,
    setKmAtReception,
    internalNotes,
    setInternalNotes,
    currency,
    setCurrency,
    exchangeRate,
    setExchangeRate,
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
    items: items as ServiceFormItem[],
    parts: parts as ServiceFormPart[],
    laborSubtotal,
    partsSubtotal,
    updateItem,
    addItem,
    removeItem,
    updatePart,
    addPart,
    removePart,
    handleSubmit,
    canSubmit: !!carId,
    showCloseConfirm,
    setShowCloseConfirm,
    handleCloseAttempt,
    confirmClose,
  };
}
