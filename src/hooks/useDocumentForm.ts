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
  fieldsForTab,
  getTabWithFirstError,
  nextTab,
  prevTab,
  TAB_ORDER,
  type TabValue,
} from '@/features/document-form/schema';
import { useAuth } from '@/hooks/useAuth';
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
  /** Programarea de test drive din care se tipărește acordul (`?testDriveId=`). */
  defaultTestDriveId?: string;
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
    defaultTestDriveId,
    isEditMode = false,
    onTabChangeExternal,
  } = params;

  // Doar pentru documentele NOI. La editare păstrăm agentul care e deja pe
  // document: dacă l-am completa cu cel logat, un coleg care doar deschide
  // documentul altcuiva ca să-l corecteze i-ar lua locul pe hârtie, fără să
  // ceară nimeni asta.
  const { profile } = useAuth();

  const form = useForm<DocumentFormData>({
    resolver: zodResolver(documentFormSchema),
    defaultValues: contract
      ? contractToFormValues(contract)
      : emptyValues({
          document_type: defaultDocumentType,
          customer_id: defaultCustomerId,
          car_id: defaultCarId,
          sale_price: defaultSalePrice,
          test_drive_id: defaultTestDriveId,
          profile_id: profile?.id,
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

  /**
   * Submit that says where the problem is. The button lives on the last step,
   * so before 2026-07-25 an error on „Părți" (e.g. no client) made it look
   * inert: RHF set the error and tried to focus a field that isn't mounted.
   * Jumping to the owning step renders its inline message — same pattern as the
   * deal / car / service forms.
   */
  const submitForm = useCallback(() => {
    void form.handleSubmit(handleFormSubmit, (errors) => {
      const tab = getTabWithFirstError(errors);
      if (tab) setActiveTab(tab);
    })();
  }, [form, handleFormSubmit, setActiveTab]);

  const handleContinue = useCallback(async () => {
    // Validate the current step before advancing. Field→step ownership comes
    // from the shared map so it can't drift from the error routing above.
    const valid = await form.trigger(fieldsForTab(activeTabState));
    if (!valid) return;
    const next = nextTab(activeTabState);
    if (next) setActiveTab(next);
    else submitForm();
  }, [activeTabState, form, setActiveTab, submitForm]);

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
    submitForm,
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
