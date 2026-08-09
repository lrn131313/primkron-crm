import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  normalizeSaleFormTab,
  SALE_FORM_TABS,
  type SaleFormValues,
  saleFormSchema,
} from '@/features/sale-form/schema';
import type { SaleWithRelations } from '@/hooks/useSales';
import { useAuth } from './useAuth';

export {
  getSaleTabWithFirstError,
  SALE_DELIVERY_TYPES,
  SALE_FORM_STEPS,
  SALE_FORM_TABS,
  SALE_PAYMENT_METHODS,
  SALE_TYPES,
  type SaleFormTab,
  type SaleFormValues,
  saleFormSchema,
} from '@/features/sale-form/schema';

interface UseSaleFormArgs {
  sale: SaleWithRelations | null;
  defaultTab?: string;
  fixedCustomerId?: string;
  fixedCarId?: string;
}

export function useSaleForm({ sale, defaultTab, fixedCustomerId, fixedCarId }: UseSaleFormArgs) {
  const { profile, role } = useAuth();
  const isEditMode = !!sale;
  const isAgent = role === 'agent';
  const [activeTab, setActiveTab] = useState(normalizeSaleFormTab(defaultTab));
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const initialValues = useMemo<SaleFormValues>(
    () => ({
      customer_id: sale?.customer_id || fixedCustomerId || '',
      car_id: sale?.car_id || fixedCarId || '',
      agent_id: sale?.agent_id || profile?.id || '',
      // null default = empty input; user types in fresh. See schema's
      // preprocess for the NaN/required validation behaviour.
      sale_price: sale?.sale_price ?? null,
      discount_amount: sale?.discount_amount ?? null,
      // Poza salvată e adevărul pentru ce s-a negociat atunci. Rămâne `null` pe
      // vânzările vechi și pe cele fără mașină; formularul o completează din
      // mașină doar când e goală (vezi `SaleFormBasicsTab`).
      list_price: sale?.list_price ?? null,
      status: sale?.status || 'castigat',
      payment_method: sale?.payment_method || '',
      sale_type: sale?.sale_type || 'retail',
      delivery_type: sale?.delivery_type || 'dealership',
      estimated_delivery_date: sale?.estimated_delivery_date || '',
      actual_delivery_date: sale?.actual_delivery_date || '',
      delivery_address: sale?.delivery_address || '',
      delivery_notes: sale?.delivery_notes || '',
      is_financially_secured: sale?.is_financially_secured ?? false,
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
    setActiveTab(normalizeSaleFormTab(defaultTab));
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

  const goToNextTab = useCallback(async () => {
    const currentIndex = SALE_FORM_TABS.indexOf(activeTab);
    if (currentIndex < SALE_FORM_TABS.length - 1) {
      if (activeTab === 'general') {
        const valid = await form.trigger(['customer_id', 'agent_id', 'status']);
        if (!valid) return;
      }
      setActiveTab(SALE_FORM_TABS[currentIndex + 1]);
    }
  }, [activeTab, form]);

  const goToPrevTab = useCallback(() => {
    const currentIndex = SALE_FORM_TABS.indexOf(activeTab);
    if (currentIndex > 0) {
      setActiveTab(SALE_FORM_TABS[currentIndex - 1]);
    }
  }, [activeTab]);

  const handleOpenChange = useCallback(
    (open: boolean, onClose: () => void) => {
      if (open) return;
      if (form.formState.isDirty) {
        setShowCloseConfirm(true);
        return;
      }
      onClose();
    },
    [form.formState.isDirty]
  );

  const confirmClose = useCallback((onClose: () => void) => {
    setShowCloseConfirm(false);
    onClose();
  }, []);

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
