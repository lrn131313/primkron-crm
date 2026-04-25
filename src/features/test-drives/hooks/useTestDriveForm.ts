import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { checkOverlap, hasActiveTestDrive } from '@/features/test-drives/form/helpers';
import {
  formValuesToTestDriveInsert,
  formValuesToTestDriveUpdate,
  getEmptyTestDriveFormValues,
  testDriveToFormValues,
} from '@/features/test-drives/form/mappers';
import {
  TEST_DRIVE_FORM_TABS,
  type TestDriveFormTab,
  type TestDrivePageFormValues,
  testDrivePageFormSchema,
} from '@/features/test-drives/form/schema';
import { useTestDriveById } from '@/features/test-drives/hooks/useTestDriveById';
import { useTestDriveMutations } from '@/features/test-drives/hooks/useTestDriveMutations';
import { useAllTestDrives } from '@/features/test-drives/hooks/useTestDrives';
import { useAuth } from '@/hooks/useAuth';

// Re-export for consumers that imported these from the hook previously.
export {
  TEST_DRIVE_FORM_STEPS,
  TEST_DRIVE_FORM_TABS,
  type TestDriveFormTab,
  type TestDrivePageFormValues,
} from '@/features/test-drives/form/schema';

function getInitialTab(tabParam: string | null): TestDriveFormTab {
  const validTab = TEST_DRIVE_FORM_TABS.find((t) => t === tabParam);
  return validTab || 'detalii';
}

export function useTestDriveForm() {
  const { id } = useParams<{ id: string }>();
  const isEditMode = !!id;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { profile } = useAuth();
  const { data: testDrive, isLoading: isLoadingTestDrive } = useTestDriveById(id);
  const { data: allTestDrives = [] } = useAllTestDrives();
  const { create: createTestDrive, update: updateTestDrive } = useTestDriveMutations();

  const fixedCustomerId = !isEditMode ? searchParams.get('customerId') || undefined : undefined;
  const fixedCarId = !isEditMode ? searchParams.get('carId') || undefined : undefined;
  const initialTab = getInitialTab(searchParams.get('tab'));

  const form = useForm<TestDrivePageFormValues>({
    resolver: zodResolver(testDrivePageFormSchema),
    defaultValues: getEmptyTestDriveFormValues(profile?.id, fixedCustomerId, fixedCarId),
  });

  const [activeTab, setActiveTab] = useState<TestDriveFormTab>(initialTab);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  // INV-22: hydrate once per unique entity id — background refetch must NOT
  // reset user edits. Identity guard + hydratedRef mirror Customer/Service pattern.
  const entityIdRef = useRef<string | undefined>(undefined);
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (!isEditMode) {
      hydratedRef.current = false;
      entityIdRef.current = undefined;
      return;
    }
    if (!testDrive) return;
    const currentId = testDrive.id;
    if (hydratedRef.current && currentId === entityIdRef.current) return;
    hydratedRef.current = true;
    entityIdRef.current = currentId;
    form.reset(testDriveToFormValues(testDrive, profile?.id));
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
      const next = TEST_DRIVE_FORM_TABS.find((t) => t === tab) || 'detalii';
      setActiveTab(next);
      setSearchParams(
        (prev) => {
          prev.set('tab', next);
          return prev;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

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
        await updateTestDrive.mutateAsync(formValuesToTestDriveUpdate(values, id));
        navigate(`/test-drive/${id}`);
        return;
      }

      await createTestDrive.mutateAsync(formValuesToTestDriveInsert(values));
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
    handleCloseAttempt,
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
