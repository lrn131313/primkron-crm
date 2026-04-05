import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type FieldErrors, useForm } from 'react-hook-form';
import { z } from 'zod';

import { useAuth } from '@/hooks/useAuth';
import { type Car, useCars } from '@/hooks/useCars';
import { type Customer, useCustomers } from '@/hooks/useCustomers';
import { useDealNotes, type DealNote } from '@/hooks/useDealNotes';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { PIPELINE_STAGES, type DealFormData, type PipelineDeal } from '@/hooks/usePipeline';

export const dealFormSchema = z.object({
  customer_id: z.string().min(1, 'Clientul este obligatoriu'),
  car_id: z.string().optional().nullable(),
  assigned_to: z.string().min(1, 'Agentul este obligatoriu'),
  stage: z.string().min(1, 'Stage-ul este obligatoriu'),
  expected_price: z.coerce.number().min(0).optional().nullable(),
  probability_percentage: z.number().min(0).max(100).optional().nullable(),
  notes: z.string().optional().nullable(),
  source: z.string().optional().nullable(),
  priority: z.string().optional().nullable(),
  follow_up_date: z.string().optional().nullable(),
});

export type DealFormValues = z.infer<typeof dealFormSchema>;

export const DEAL_FORM_TABS = ['general', 'comercial', 'note'] as const;
export type TabValue = (typeof DEAL_FORM_TABS)[number];

export const DEAL_FORM_STEPS: { value: TabValue; label: string; sublabel: string }[] = [
  { value: 'general', label: 'Bază', sublabel: '' },
  { value: 'comercial', label: 'Comercial', sublabel: '' },
  { value: 'note', label: 'Notițe', sublabel: '' },
];

const EMPTY_VALUES: DealFormValues = {
  customer_id: '',
  car_id: null,
  assigned_to: '',
  stage: 'nou',
  expected_price: null,
  probability_percentage: 10,
  notes: '',
  source: null,
  priority: 'medium',
  follow_up_date: null,
};

const normalizeTab = (tab?: string): TabValue | null =>
  tab && (DEAL_FORM_TABS as readonly string[]).includes(tab) ? (tab as TabValue) : null;

const normalizeStage = (stage?: string) =>
  PIPELINE_STAGES.some((item) => item.value === stage) ? stage || 'nou' : 'nou';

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
    ],
    note: ['notes'],
  };

  for (const tab of DEAL_FORM_TABS) {
    if (tabFields[tab].some((field) => errorFields.includes(field))) {
      return tab;
    }
  }
  return null;
};

export const getDealCustomerLabel = (
  customer: Pick<Customer, 'customer_type' | 'company_name' | 'first_name' | 'last_name'>
) => {
  if (customer.customer_type === 'business') {
    return customer.company_name || 'Companie';
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Client';
};

export const getDealCarLabel = (car: Pick<Car, 'make' | 'model' | 'year' | 'stock_number'>) =>
  `${car.make} ${car.model} ${car.year}`.trim();

export type DealNotesState = {
  notes: DealNote[];
  isLoading: boolean;
  newNote: string;
  setNewNote: (value: string) => void;
  editingNoteId: string | null;
  setEditingNoteId: (value: string | null) => void;
  editingNoteContent: string;
  setEditingNoteContent: (value: string) => void;
  addNote: ReturnType<typeof useDealNotes>['addNote'];
  updateNote: ReturnType<typeof useDealNotes>['updateNote'];
  deleteNote: ReturnType<typeof useDealNotes>['deleteNote'];
  currentUserId: string | null;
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
  const { profile } = useAuth();
  const { customers } = useCustomers({});
  const { cars } = useCars({});
  const { members: teamMembers } = useTeamMembers();
  const {
    notes: dealNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useDealNotes(deal?.id || null);

  const isEditMode = !!deal;
  const [activeTab, setActiveTab] = useState<TabValue>(normalizeTab(defaultTab) || 'general');
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [customerPopoverOpen, setCustomerPopoverOpen] = useState(false);
  const [carPopoverOpen, setCarPopoverOpen] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  const availableCars = useMemo(
    () =>
      cars.filter(
        (car) => car.status === 'available' || car.id === deal?.car_id || car.id === defaultCarId
      ),
    [cars, deal?.car_id, defaultCarId]
  );

  const form = useForm<DealFormValues>({
    resolver: zodResolver(dealFormSchema),
    defaultValues: EMPTY_VALUES,
  });

  const hasSetDefaultAgent = useRef(false);

  useEffect(() => {
    const resolvedStage = normalizeStage(deal?.stage || defaultStage);
    const resolvedProbability =
      PIPELINE_STAGES.find((stage) => stage.value === resolvedStage)?.probability ?? 10;

    if (deal) {
      form.reset({
        customer_id: deal.customer_id,
        car_id: deal.car_id || null,
        assigned_to: deal.assigned_to,
        stage: resolvedStage,
        expected_price: deal.expected_price,
        probability_percentage: deal.probability_percentage,
        notes: deal.notes || '',
        source: deal.source || null,
        priority: deal.priority || 'medium',
        follow_up_date: deal.follow_up_date || null,
      });
      return;
    }

    form.reset({
      customer_id: defaultCustomerId || '',
      car_id: defaultCarId || null,
      assigned_to: hasSetDefaultAgent.current ? form.getValues('assigned_to') : '',
      stage: resolvedStage,
      expected_price: null,
      probability_percentage: resolvedProbability,
      notes: '',
      source: null,
      priority: 'medium',
      follow_up_date: null,
    });
  }, [deal, defaultStage, defaultCustomerId, defaultCarId, form]);

  // Set the default agent once on initial load when teamMembers become available
  useEffect(() => {
    if (hasSetDefaultAgent.current) return;
    if (!teamMembers.length) return;
    if (deal) return;
    hasSetDefaultAgent.current = true;
    form.setValue('assigned_to', teamMembers[0].id, { shouldDirty: false });
  }, [teamMembers, deal, form]);

  useEffect(() => {
    if (!defaultTab || !normalizeTab(defaultTab)) {
      onTabChangeExternal?.(activeTab);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasUnsavedChanges =
    form.formState.isDirty ||
    newNote.trim().length > 0 ||
    (editingNoteId !== null && editingNoteContent.trim().length > 0);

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
    setNewNote('');
    setEditingNoteId(null);
    setEditingNoteContent('');
    onClose();
  }, [form, onClose]);

  const handleFormSubmit = useCallback(
    async (values: DealFormValues) => {
      const customer = customers.find((item) => item.id === values.customer_id);
      const car = availableCars.find((item) => item.id === values.car_id);
      const customerLabel = customer ? getDealCustomerLabel(customer) : 'Client';
      const carLabel = car ? `${car.make} ${car.model}` : '';
      const dealName = carLabel ? `${customerLabel} - ${carLabel}` : customerLabel;

      await onSubmit({
        deal_name: dealName,
        customer_id: values.customer_id,
        car_id: values.car_id || null,
        assigned_to: values.assigned_to,
        stage: values.stage,
        expected_price: values.expected_price || null,
        probability_percentage: values.probability_percentage || null,
        notes: values.notes || null,
        source: values.source || null,
        priority: values.priority || null,
        follow_up_date: values.follow_up_date || null,
      });
    },
    [availableCars, customers, onSubmit]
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
    customerPopoverOpen,
    setCustomerPopoverOpen,
    carPopoverOpen,
    setCarPopoverOpen,
    customers,
    cars,
    availableCars,
    teamMembers,
    notesState: isEditMode
      ? {
          notes: dealNotes,
          isLoading: notesLoading,
          newNote,
          setNewNote,
          editingNoteId,
          setEditingNoteId,
          editingNoteContent,
          setEditingNoteContent,
          addNote,
          updateNote,
          deleteNote,
          currentUserId: profile?.id || null,
        }
      : null,
  };
}
