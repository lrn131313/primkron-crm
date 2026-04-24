import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { checkOverlap, hasActiveTestDrive } from '@/features/test-drive-form/helpers';
import {
  TEST_DRIVE_FORM_TABS,
  type TestDriveFormTab,
  type TestDrivePageFormValues,
  testDrivePageFormSchema,
} from '@/features/test-drive-form/schema';
import {
  type TestDriveDetail,
  useAllTestDrives,
  useCreateTestDrive,
  useTestDriveById,
  useUpdateTestDrive,
} from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';

// Re-export for consumers that imported these from the hook previously.
export {
  TEST_DRIVE_FORM_STEPS,
  TEST_DRIVE_FORM_TABS,
  type TestDriveFormTab,
  type TestDrivePageFormValues,
} from '@/features/test-drive-form/schema';

function getInitialTab(tabParam: string | null): TestDriveFormTab {
  const validTab = TEST_DRIVE_FORM_TABS.find((t) => t === tabParam);
  return validTab || 'detalii';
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
    notes: '',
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
  const { data: testDrive, isLoading: isLoadingTestDrive } = useTestDriveById(id);
  const { data: allTestDrives = [] } = useAllTestDrives();
  const createTestDrive = useCreateTestDrive();
  const updateTestDrive = useUpdateTestDrive();

  const fixedCustomerId = !isEditMode ? searchParams.get('customerId') || undefined : undefined;
  const fixedCarId = !isEditMode ? searchParams.get('carId') || undefined : undefined;
  const initialTab = getInitialTab(searchParams.get('tab'));

  const form = useForm<TestDrivePageFormValues>({
    resolver: zodResolver(testDrivePageFormSchema),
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
      const nextTab = tab === 'note' ? 'note' : 'detalii';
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
    handleTabChange('note');
  }, [handleTabChange]);

  const handleBack = useCallback(() => {
    handleTabChange('detalii');
  }, [handleTabChange]);

  const handleCloseAttempt = useCallback(() => {
    if (form.formState.isDirty) {
      setShowCloseConfirm(true);
      return;
    }

    navigate(isEditMode && id ? `/test-drive/${id}` : '/test-drive');
  }, [form.formState.isDirty, id, isEditMode, navigate]);

  const confirmClose = useCallback(() => {
    setShowCloseConfirm(false);
    navigate(isEditMode && id ? `/test-drive/${id}` : '/test-drive');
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
        navigate(`/test-drive/${id}`);
        return;
      }

      await createTestDrive.mutateAsync({
        customer_id: values.customer_id || undefined,
        car_id: values.car_id || undefined,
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
      navigate('/test-drive');
    },
    [allTestDrives, createTestDrive, id, isEditMode, navigate, updateTestDrive]
  );

  const isSubmitting = createTestDrive.isPending || updateTestDrive.isPending;

  return {
    activeTab,
    allTestDrives,
    confirmClose,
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
