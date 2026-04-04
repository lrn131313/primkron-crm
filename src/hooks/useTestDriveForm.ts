import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';

import {
  checkOverlap,
  hasActiveTestDrive,
  testDriveFormSchema,
} from '@/components/test-drives/TestDriveFormFields';
import {
  type TestDriveDetail,
  useAllTestDrives,
  useCreateTestDrive,
  useTestDriveById,
  useUpdateTestDrive,
} from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { useCustomers } from '@/hooks/useCustomers';

const pageFormSchema = testDriveFormSchema
  .extend({
    customer_id: z.string().min(1, 'Selectează un client'),
    customer_feedback: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.test_drive_km_start !== undefined &&
      data.test_drive_km_end !== undefined &&
      data.test_drive_km_end < data.test_drive_km_start
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'KM final trebuie să fie mai mare sau egal cu KM plecare',
        path: ['test_drive_km_end'],
      });
    }
  });

export type TestDrivePageFormValues = z.infer<typeof pageFormSchema>;

export const TEST_DRIVE_FORM_TABS = ['details', 'notes'] as const;
export type TestDriveFormTab = (typeof TEST_DRIVE_FORM_TABS)[number];

export const TEST_DRIVE_FORM_STEPS: { value: TestDriveFormTab; label: string; sublabel: string }[] =
  [
    { value: 'details', label: 'Programare', sublabel: '' },
    { value: 'notes', label: 'Observații', sublabel: '& Feedback' },
  ];

function getInitialTab(tabParam: string | null): TestDriveFormTab {
  return tabParam === 'notes' ? 'notes' : 'details';
}

function getEditDefaults(testDrive: TestDriveDetail, profileId?: string): TestDrivePageFormValues {
  return {
    customer_id: testDrive.customer_id || '',
    car_id: testDrive.car_id || '',
    test_drive_date: testDrive.test_drive_date
      ? new Date(testDrive.test_drive_date).toISOString().slice(0, 16)
      : '',
    test_drive_route: testDrive.test_drive_route || '',
    test_drive_duration: testDrive.test_drive_duration || undefined,
    test_drive_km_start: testDrive.test_drive_km_start ?? undefined,
    test_drive_km_end: testDrive.test_drive_km_end ?? undefined,
    assigned_agent_id: testDrive.assigned_agent_id || profileId || '',
    status: testDrive.status || 'scheduled',
    test_drive_interested: testDrive.test_drive_interested === true,
    notes: testDrive.notes || '',
    customer_feedback: testDrive.customer_feedback || '',
  };
}

function getAddDefaults(
  profileId?: string,
  customerId?: string,
  carId?: string
): TestDrivePageFormValues {
  return {
    customer_id: customerId || '',
    car_id: carId || '',
    test_drive_date: '',
    test_drive_route: '',
    test_drive_duration: undefined,
    test_drive_km_start: undefined,
    test_drive_km_end: undefined,
    assigned_agent_id: profileId || '',
    status: 'scheduled',
    test_drive_interested: false,
    notes: '',
    customer_feedback: '',
  };
}

export function useTestDriveForm() {
  const { id } = useParams<{ id: string }>();
  const isEditMode = !!id;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { profile } = useAuth();
  const { customers } = useCustomers();
  const { data: testDrive, isLoading: isLoadingTestDrive } = useTestDriveById(id);
  const { data: allTestDrives = [] } = useAllTestDrives();
  const createTestDrive = useCreateTestDrive();
  const updateTestDrive = useUpdateTestDrive();

  const fixedCustomerId = !isEditMode ? searchParams.get('customerId') || undefined : undefined;
  const fixedCarId = !isEditMode ? searchParams.get('carId') || undefined : undefined;
  const initialTab = getInitialTab(searchParams.get('tab'));

  const form = useForm<TestDrivePageFormValues>({
    resolver: zodResolver(pageFormSchema),
    defaultValues: getAddDefaults(profile?.id, fixedCustomerId, fixedCarId),
  });

  const [activeTab, setActiveTab] = useState<TestDriveFormTab>(initialTab);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  useEffect(() => {
    if (isEditMode && testDrive) {
      form.reset(getEditDefaults(testDrive, profile?.id));
    }
  }, [form, isEditMode, profile?.id, testDrive]);

  useEffect(() => {
    if (!searchParams.get('tab')) {
      setSearchParams(
        (prev) => {
          prev.set('tab', activeTab);
          return prev;
        },
        { replace: true }
      );
    }
  }, [activeTab, searchParams, setSearchParams]);

  const handleTabChange = useCallback(
    (tab: string) => {
      const nextTab = tab === 'notes' ? 'notes' : 'details';
      setActiveTab(nextTab);
      setSearchParams(
        (prev) => {
          prev.set('tab', nextTab);
          return prev;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const handleContinue = useCallback(() => {
    handleTabChange('notes');
  }, [handleTabChange]);

  const handleBack = useCallback(() => {
    handleTabChange('details');
  }, [handleTabChange]);

  const handleCloseAttempt = useCallback(() => {
    if (form.formState.isDirty) {
      setShowCloseConfirm(true);
      return;
    }

    navigate(isEditMode && id ? `/test-drives/${id}` : '/test-drives');
  }, [form.formState.isDirty, id, isEditMode, navigate]);

  const confirmClose = useCallback(() => {
    setShowCloseConfirm(false);
    navigate(isEditMode && id ? `/test-drives/${id}` : '/test-drives');
  }, [id, isEditMode, navigate]);

  const onSubmit = useCallback(
    async (values: TestDrivePageFormValues) => {
      if (
        values.car_id &&
        hasActiveTestDrive(allTestDrives, values.car_id, isEditMode ? id : undefined)
      ) {
        toast.error('Mașină indisponibilă', {
          description:
            'Această mașină este deja într-un test drive activ. Finalizează-l mai întâi.',
        });
        return;
      }

      if (values.car_id && values.test_drive_date && values.test_drive_duration) {
        if (
          checkOverlap(
            allTestDrives,
            values.car_id,
            values.test_drive_date,
            values.test_drive_duration,
            isEditMode ? id : undefined
          )
        ) {
          toast.error('Suprapunere de program', {
            description: 'Această mașină are deja un test drive programat în intervalul selectat.',
          });
          return;
        }
      }

      if (isEditMode && id) {
        await updateTestDrive.mutateAsync({
          id,
          customer_id: values.customer_id || undefined,
          car_id: values.car_id || undefined,
          test_drive_date: values.test_drive_date || undefined,
          test_drive_route: values.test_drive_route || undefined,
          test_drive_duration: values.test_drive_duration || undefined,
          test_drive_km_start: values.test_drive_km_start || undefined,
          test_drive_km_end: values.test_drive_km_end || undefined,
          assigned_agent_id: values.assigned_agent_id || undefined,
          status: values.status || undefined,
          test_drive_interested: values.test_drive_interested || undefined,
        });
        navigate(`/test-drives/${id}`);
        return;
      }

      await createTestDrive.mutateAsync({
        customer_id: values.customer_id || undefined,
        car_id: values.car_id || undefined,
        notes: values.notes || undefined,
        customer_feedback: values.customer_feedback || undefined,
        test_drive_date: values.test_drive_date || undefined,
        test_drive_route: values.test_drive_route || undefined,
        test_drive_duration: values.test_drive_duration || undefined,
        test_drive_km_start: values.test_drive_km_start || undefined,
        test_drive_km_end: values.test_drive_km_end || undefined,
        assigned_agent_id: values.assigned_agent_id || undefined,
        status: values.status || undefined,
        test_drive_interested: values.test_drive_interested || undefined,
      });
      navigate('/test-drives');
    },
    [allTestDrives, createTestDrive, id, isEditMode, navigate, updateTestDrive]
  );

  const isSubmitting = createTestDrive.isPending || updateTestDrive.isPending;

  return {
    activeTab,
    allTestDrives,
    confirmClose,
    customers,
    fixedCarId,
    fixedCustomerId,
    form,
    handleBack,
    handleCloseAttempt,
    handleContinue,
    handleTabChange,
    isEditMode,
    isLoadingTestDrive,
    isSubmitting,
    onSubmit,
    setShowCloseConfirm,
    showCloseConfirm,
    testDrive,
    testDriveId: id,
  };
}
