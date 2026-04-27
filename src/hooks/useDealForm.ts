import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type FieldErrors, useForm } from 'react-hook-form';

import {
  createDealFormDefaultValues,
  dealFormValuesToPayload,
  dealToFormValues,
} from '@/features/deal-form/mappers';
import {
  DEAL_FORM_TABS,
  type DealFormValues,
  dealFormSchema,
  type TabValue,
} from '@/features/deal-form/schema';
import { useCarById } from '@/hooks/useCars';
import { useCustomerById } from '@/hooks/useCustomers';
import type { DealFormData, PipelineDeal } from '@/hooks/usePipeline';
import { useTeamMembers } from '@/hooks/useTeamMembers';

export {
  dealFormValuesToPayload,
  getDealCarLabel,
  getDealCustomerLabel,
} from '@/features/deal-form/mappers';
export {
  DEAL_FORM_STEPS,
  DEAL_FORM_TABS,
  type DealFormValues,
  dealFormSchema,
  type TabValue,
} from '@/features/deal-form/schema';

const normalizeTab = (tab?: string): TabValue | null =>
  tab && (DEAL_FORM_TABS as readonly string[]).includes(tab) ? (tab as TabValue) : null;

export const getTabWithFirstError = (
  errors: FieldErrors<DealFormValues> | Record<string, unknown>
): TabValue | null => {
  const errorFields = Object.keys(errors);
  const tabFields: Record<TabValue, string[]> = {
    general: ['customer_id', 'car_id', 'assigned_to', 'stage'],
    comercial: [
      'source',
      'priority',
      'expected_price',
      'probability_percentage',
      'follow_up_date',
      'loss_reason',
    ],
  };

  for (const tab of DEAL_FORM_TABS) {
    if (tabFields[tab].some((field) => errorFields.includes(field))) {
      return tab;
    }
  }
  return null;
};

interface UseDealFormParams {
  deal: PipelineDeal | null;
  onSubmit: (data: DealFormData) => Promise<void> | void;
  onClose: () => void;
  defaultStage?: string;
  defaultCustomerId?: string;
  defaultCarId?: string;
  defaultTab?: string;
  onTabChangeExternal?: (tab: string) => void;
}

export function useDealForm({
  deal,
  onSubmit,
  onClose,
  defaultStage = 'nou',
  defaultCustomerId,
  defaultCarId,
  defaultTab,
  onTabChangeExternal,
}: UseDealFormParams) {
  const { members: teamMembers } = useTeamMembers();

  const isEditMode = !!deal;
  const [activeTab, setActiveTab] = useState<TabValue>(normalizeTab(defaultTab) || 'general');
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  const form = useForm<DealFormValues>({
    resolver: zodResolver(dealFormSchema),
    defaultValues: createDealFormDefaultValues({
      defaultStage,
      defaultCustomerId,
      defaultCarId,
      assignedTo: '',
    }),
  });

  // Watch selected customer/car IDs so we can resolve their labels for
  // deal_name auto-generation at submit time. Both hooks are gated by
  // `enabled: !!id` and share React Query cache with CustomerCombobox/
  // CarCombobox — zero extra network requests.
  const watchedCustomerId = form.watch('customer_id');
  const watchedCarId = form.watch('car_id');
  const { customer: selectedCustomer } = useCustomerById(watchedCustomerId || undefined);
  const { car: selectedCar } = useCarById(watchedCarId || undefined);

  const hasSetDefaultAgent = useRef(false);

  useEffect(() => {
    if (deal) {
      form.reset(dealToFormValues(deal));
      return;
    }

    form.reset(
      createDealFormDefaultValues({
        defaultStage,
        defaultCustomerId,
        defaultCarId,
        assignedTo: hasSetDefaultAgent.current ? form.getValues('assigned_to') : '',
      })
    );
  }, [deal, defaultStage, defaultCustomerId, defaultCarId, form]);

  // Set the default agent once on initial load when teamMembers become available
  useEffect(() => {
    if (hasSetDefaultAgent.current) return;
    if (!teamMembers.length) return;
    if (deal) return;
    hasSetDefaultAgent.current = true;
    form.setValue('assigned_to', teamMembers[0].id, { shouldDirty: false });
  }, [teamMembers, deal, form]);

  // Sync the URL once on mount so direct loads of /pipeline/.../nou land on
  // the right tab. A ref guard makes this run exactly once even if
  // onTabChangeExternal isn't memo-stable (otherwise an unstable callback
  // would loop the effect).
  const hasSyncedInitialTab = useRef(false);
  useEffect(() => {
    if (hasSyncedInitialTab.current) return;
    hasSyncedInitialTab.current = true;
    if (!defaultTab || !normalizeTab(defaultTab)) {
      onTabChangeExternal?.(activeTab);
    }
  }, [defaultTab, activeTab, onTabChangeExternal]);

  const hasUnsavedChanges = form.formState.isDirty;

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        event.preventDefault();
        event.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const handleTabChange = useCallback(
    (tab: string) => {
      const target = normalizeTab(tab) || 'general';
      setActiveTab(target);
      onTabChangeExternal?.(target);
    },
    [onTabChangeExternal]
  );

  const goToNextTab = useCallback(async () => {
    const currentIndex = DEAL_FORM_TABS.indexOf(activeTab);
    if (currentIndex < DEAL_FORM_TABS.length - 1) {
      if (activeTab === 'general') {
        const valid = await form.trigger(['customer_id', 'assigned_to', 'stage']);
        if (!valid) return;
      }
      const next = DEAL_FORM_TABS[currentIndex + 1];
      setActiveTab(next);
      onTabChangeExternal?.(next);
    }
  }, [activeTab, onTabChangeExternal, form]);

  const goToPrevTab = useCallback(() => {
    const currentIndex = DEAL_FORM_TABS.indexOf(activeTab);
    if (currentIndex > 0) {
      const prev = DEAL_FORM_TABS[currentIndex - 1];
      setActiveTab(prev);
      onTabChangeExternal?.(prev);
    }
  }, [activeTab, onTabChangeExternal]);

  const handleCloseAttempt = useCallback(() => {
    if (hasUnsavedChanges) {
      setShowCloseConfirm(true);
    } else {
      onClose();
    }
  }, [hasUnsavedChanges, onClose]);

  const confirmClose = useCallback(() => {
    setShowCloseConfirm(false);
    form.reset();
    onClose();
  }, [form, onClose]);

  const handleFormSubmit = useCallback(
    async (values: DealFormValues) => {
      await onSubmit(dealFormValuesToPayload(values, selectedCustomer, selectedCar));
    },
    [selectedCustomer, selectedCar, onSubmit]
  );

  const submitForm = useCallback(() => {
    form.handleSubmit(
      async (values) => {
        await handleFormSubmit(values);
      },
      (errors) => {
        const tab = getTabWithFirstError(errors);
        if (tab) {
          setActiveTab(tab);
          onTabChangeExternal?.(tab);
        }
      }
    )();
  }, [form, handleFormSubmit, onTabChangeExternal]);

  return {
    form,
    deal,
    isEditMode,
    activeTab,
    setActiveTab,
    handleTabChange,
    goToNextTab,
    goToPrevTab,
    showCloseConfirm,
    setShowCloseConfirm,
    handleCloseAttempt,
    confirmClose,
    handleFormSubmit,
    submitForm,
    teamMembers,
  };
}
