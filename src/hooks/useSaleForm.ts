import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { SaleWithRelations } from '@/hooks/useSales';
import { useAuth } from './useAuth';

export const SALE_PAYMENT_METHODS = [
  { value: 'cash', label: 'Numerar' },
  { value: 'bank_transfer', label: 'Transfer bancar' },
  { value: 'financing', label: 'Finanțare' },
  { value: 'leasing', label: 'Leasing' },
  { value: 'card', label: 'Card' },
  { value: 'mixed', label: 'Mixt' },
] as const;

export const SALE_TYPES = [
  { value: 'retail', label: 'Retail' },
  { value: 'fleet', label: 'Fleet' },
  { value: 'trade_in', label: 'Trade-in' },
  { value: 'buy_back', label: 'Buy-back' },
  { value: 'demo', label: 'Demo' },
  { value: 'internal', label: 'Intern' },
] as const;

export const SALE_DELIVERY_TYPES = [
  { value: 'dealership', label: 'Ridicare din showroom' },
  { value: 'home_delivery', label: 'Livrare la client' },
  { value: 'transport', label: 'Transport' },
] as const;

export const SALE_FORM_TABS = ['general', 'livrare', 'note'] as const;
export type SaleFormTab = (typeof SALE_FORM_TABS)[number];

export const saleFormSchema = z
  .object({
    customer_id: z.string().min(1, 'Selectează clientul'),
    car_id: z.string().optional(),
    agent_id: z.string().min(1, 'Selectează agentul'),
    sale_price: z.coerce.number().min(0, 'Prețul trebuie să fie pozitiv sau zero'),
    discount_amount: z.coerce.number().min(0, 'Discountul trebuie să fie pozitiv sau zero'),
    status: z.string().min(1, 'Selectează statusul'),
    payment_method: z.string().optional(),
    sale_type: z.string().optional(),
    delivery_type: z.string().optional(),
    estimated_delivery_date: z.string().optional(),
    actual_delivery_date: z.string().optional(),
    delivery_address: z.string().optional(),
    delivery_notes: z.string().optional(),
    is_financially_secured: z.boolean().default(false),
    notes: z.string().optional(),
    lost_reason: z.string().optional(),
    lost_reason_detail: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.discount_amount > data.sale_price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Discountul nu poate depăși prețul de vânzare',
        path: ['discount_amount'],
      });
    }

    if (data.status === 'pierdut' && !data.lost_reason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Selectează motivul pierderii',
        path: ['lost_reason'],
      });
    }

    if (data.delivery_type === 'transport' && !data.delivery_address?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Adresa de livrare este obligatorie pentru transport',
        path: ['delivery_address'],
      });
    }
  });

export type SaleFormValues = z.infer<typeof saleFormSchema>;

interface UseSaleFormArgs {
  sale: SaleWithRelations | null;
  defaultTab?: string;
  fixedCustomerId?: string;
  fixedCarId?: string;
}

const FIELD_TAB_MAP: Partial<Record<keyof SaleFormValues, SaleFormTab>> = {
  customer_id: 'general',
  car_id: 'general',
  agent_id: 'general',
  sale_price: 'general',
  discount_amount: 'general',
  status: 'general',
  payment_method: 'general',
  sale_type: 'general',
  lost_reason: 'general',
  lost_reason_detail: 'general',
  delivery_type: 'livrare',
  estimated_delivery_date: 'livrare',
  actual_delivery_date: 'livrare',
  delivery_address: 'livrare',
  delivery_notes: 'livrare',
  is_financially_secured: 'livrare',
  notes: 'note',
};

function normalizeDefaultTab(defaultTab?: string): SaleFormTab {
  if (defaultTab && SALE_FORM_TABS.includes(defaultTab as SaleFormTab)) {
    return defaultTab as SaleFormTab;
  }
  return 'general';
}

export function getSaleTabWithFirstError(errors: Record<string, unknown>): SaleFormTab | null {
  for (const fieldName of Object.keys(errors)) {
    const tab = FIELD_TAB_MAP[fieldName as keyof SaleFormValues];
    if (tab) return tab;
  }
  return null;
}

export function useSaleForm({ sale, defaultTab, fixedCustomerId, fixedCarId }: UseSaleFormArgs) {
  const { profile, role } = useAuth();
  const isEditMode = !!sale;
  const isAgent = role === 'agent';
  const [activeTab, setActiveTab] = useState<SaleFormTab>(normalizeDefaultTab(defaultTab));
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const initialValues = useMemo<SaleFormValues>(
    () => ({
      customer_id: sale?.customer_id || fixedCustomerId || '',
      car_id: sale?.car_id || fixedCarId || '',
      agent_id: sale?.agent_id || profile?.id || '',
      sale_price: sale?.sale_price || 0,
      discount_amount: sale?.discount_amount || 0,
      status: sale?.status || 'waiting_payment',
      payment_method: sale?.payment_method || '',
      sale_type: sale?.sale_type || 'retail',
      delivery_type: sale?.delivery_type || 'dealership',
      estimated_delivery_date: sale?.estimated_delivery_date || '',
      actual_delivery_date: sale?.actual_delivery_date || '',
      delivery_address: sale?.delivery_address || '',
      delivery_notes: sale?.delivery_notes || '',
      is_financially_secured: sale?.is_financially_secured ?? false,
      notes: sale?.notes || '',
      lost_reason: sale?.lost_reason || '',
      lost_reason_detail: sale?.lost_reason_detail || '',
    }),
    [fixedCarId, fixedCustomerId, profile?.id, sale]
  );

  const form = useForm<SaleFormValues>({
    resolver: zodResolver(saleFormSchema),
    defaultValues: initialValues,
  });

  useEffect(() => {
    form.reset(initialValues);
  }, [form, initialValues]);

  useEffect(() => {
    setActiveTab(normalizeDefaultTab(defaultTab));
  }, [defaultTab]);

  useEffect(() => {
    if (!isEditMode && isAgent && profile?.id) {
      form.setValue('agent_id', profile.id, { shouldDirty: false });
    }
  }, [form, isAgent, isEditMode, profile?.id]);

  const isDirtyRef = useRef(false);
  isDirtyRef.current = form.formState.isDirty;

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const goToNextTab = async () => {
    const currentIndex = SALE_FORM_TABS.indexOf(activeTab);
    if (currentIndex < SALE_FORM_TABS.length - 1) {
      if (activeTab === 'general') {
        const valid = await form.trigger(['customer_id', 'agent_id', 'status']);
        if (!valid) return;
      }
      setActiveTab(SALE_FORM_TABS[currentIndex + 1]);
    }
  };

  const goToPrevTab = () => {
    const currentIndex = SALE_FORM_TABS.indexOf(activeTab);
    if (currentIndex > 0) {
      setActiveTab(SALE_FORM_TABS[currentIndex - 1]);
    }
  };

  const handleOpenChange = (open: boolean, onClose: () => void) => {
    if (open) return;
    if (form.formState.isDirty) {
      setShowCloseConfirm(true);
      return;
    }
    onClose();
  };

  const confirmClose = (onClose: () => void) => {
    setShowCloseConfirm(false);
    onClose();
  };

  return {
    form,
    activeTab,
    setActiveTab,
    goToNextTab,
    goToPrevTab,
    showCloseConfirm,
    setShowCloseConfirm,
    handleOpenChange,
    confirmClose,
    isEditMode,
    isAgent,
  };
}
