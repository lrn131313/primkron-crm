import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { DocumentFormContextValue } from '@/features/document-form/context/DocumentFormContext';
import {
  contractToFormValues,
  emptyValues,
  formValuesToInsert,
} from '@/features/document-form/mappers';
import {
  type DocumentFormData,
  documentFormSchema,
  nextTab,
  prevTab,
  TAB_ORDER,
  type TabValue,
} from '@/features/document-form/schema';
import type { Contract, ContractType, CreateContractInput } from '@/hooks/useContracts';

interface UseDocumentFormParams {
  contract: Contract | null;
  /** `formData` = raw form values — carries UI-only flags (e.g. the Task 17
   *  „Generează și:" package checkboxes) that the insert payload strips. */
  onSubmit: (data: CreateContractInput, formData: DocumentFormData) => Promise<void>;
  onClose: () => void;
  defaultTab?: string;
  defaultDocumentType?: ContractType;
  defaultCustomerId?: string;
  defaultCarId?: string;
  defaultSalePrice?: number;
  isEditMode?: boolean;
  onTabChangeExternal?: (tab: string) => void;
}

function isValidTab(value: unknown): value is TabValue {
  return typeof value === 'string' && (TAB_ORDER as string[]).includes(value);
}

export function useDocumentForm(params: UseDocumentFormParams): DocumentFormContextValue {
  const {
    contract,
    onSubmit,
    onClose,
    defaultTab,
    defaultDocumentType,
    defaultCustomerId,
    defaultCarId,
    defaultSalePrice,
    isEditMode = false,
    onTabChangeExternal,
  } = params;

  const form = useForm<DocumentFormData>({
    resolver: zodResolver(documentFormSchema),
    defaultValues: contract
      ? contractToFormValues(contract)
      : emptyValues({
          document_type: defaultDocumentType,
          customer_id: defaultCustomerId,
          car_id: defaultCarId,
          sale_price: defaultSalePrice,
        }),
    mode: 'onChange',
  });

  const [activeTabState, setActiveTabState] = useState<TabValue>(() =>
    isValidTab(defaultTab) ? defaultTab : 'tip'
  );
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const setActiveTab = useCallback(
    (tab: TabValue) => {
      setActiveTabState(tab);
      onTabChangeExternal?.(tab);
    },
    [onTabChangeExternal]
  );

  // Hydrate form when contract identity changes (edit mode reopens or different ID)
  const contractIdRef = useRef<string | undefined>(undefined);
  const hydratedRef = useRef(false);
  useEffect(() => {
    const currentId = contract?.id;
    if (hydratedRef.current && currentId === contractIdRef.current) return;
    hydratedRef.current = true;
    contractIdRef.current = currentId;
    if (contract) {
      form.reset(contractToFormValues(contract));
    }
  }, [contract, form]);

  // Seed active tab from URL once
  const tabSeededRef = useRef(false);
  useEffect(() => {
    if (tabSeededRef.current) return;
    tabSeededRef.current = true;
    if (isValidTab(defaultTab)) setActiveTabState(defaultTab);
  }, [defaultTab]);

  const handleFormSubmit = useCallback(
    async (data: DocumentFormData) => {
      setIsSubmitting(true);
      try {
        const payload = formValuesToInsert(data);
        await onSubmit(payload, data);
      } finally {
        setIsSubmitting(false);
      }
    },
    [onSubmit]
  );

  const handleTabChange = useCallback(
    async (tab: string) => {
      if (!isValidTab(tab)) return;
      setActiveTab(tab);
    },
    [setActiveTab]
  );

  const handleContinue = useCallback(async () => {
    // Validate current tab fields before advancing.
    const fieldsByTab: Record<TabValue, (keyof DocumentFormData)[]> = {
      tip: ['document_type'],
      parti: ['customer_id', 'car_id'],
      date: [
        'sale_price',
        'down_payment',
        'discount',
        'payment_method',
        'signed_date',
        'test_drive_date',
        'test_drive_route',
        'test_drive_duration',
        'test_drive_km_start',
        'test_drive_km_end',
      ],
    };
    const valid = await form.trigger(fieldsByTab[activeTabState]);
    if (!valid) return;
    const next = nextTab(activeTabState);
    if (next) setActiveTab(next);
    else void form.handleSubmit(handleFormSubmit)();
  }, [activeTabState, form, handleFormSubmit, setActiveTab]);

  const handleBack = useCallback(() => {
    const prev = prevTab(activeTabState);
    if (prev) setActiveTab(prev);
  }, [activeTabState, setActiveTab]);

  const handleClose = useCallback(() => {
    if (form.formState.isDirty && !isEditMode) {
      setShowCloseConfirm(true);
    } else {
      onClose();
    }
  }, [form.formState.isDirty, isEditMode, onClose]);

  const confirmClose = useCallback(() => {
    setShowCloseConfirm(false);
    onClose();
  }, [onClose]);

  return {
    form,
    contract,
    isSubmitting,
    handleFormSubmit,
    activeTab: activeTabState,
    setActiveTab,
    handleTabChange,
    handleContinue,
    handleBack,
    handleClose,
    showCloseConfirm,
    setShowCloseConfirm,
    confirmClose,
  };
}
