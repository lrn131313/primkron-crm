import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form } from '@/components/ui/form';
import { BasicsSection } from '@/features/test-drives/form/components/BasicsSection';
import { MileageSection } from '@/features/test-drives/form/components/MileageSection';
import { OutcomeSection } from '@/features/test-drives/form/components/OutcomeSection';
import { ScheduleSection } from '@/features/test-drives/form/components/ScheduleSection';
import { TestDriveFormProvider } from '@/features/test-drives/form/context/TestDriveFormContext';
import {
  type TestDrivePageFormValues,
  testDrivePageFormSchema,
} from '@/features/test-drives/form/schema';
import { useTestDriveMutations } from '@/features/test-drives/hooks/useTestDriveMutations';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface TestDriveEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  testDrive: TestDriveWithRelations | null;
}

export function TestDriveEditDialog({ open, onOpenChange, testDrive }: TestDriveEditDialogProps) {
  const { update: updateTestDrive } = useTestDriveMutations();
  const { profile } = useAuth();

  const form = useForm<TestDrivePageFormValues>({
    resolver: zodResolver(testDrivePageFormSchema),
    defaultValues: {
      customer_id: '',
      car_id: '',
      assigned_agent_id: '',
      test_drive_date: '',
      test_drive_route: '',
      test_drive_duration: undefined,
      test_drive_km_start: undefined,
      test_drive_km_end: undefined,
      status: 'scheduled',
      test_drive_interested: false,
      notes: '',
      customer_feedback: '',
    },
  });

  useEffect(() => {
    if (testDrive && open) {
      form.reset({
        customer_id: testDrive.customer_id || '',
        car_id: testDrive.car_id || '',
        assigned_agent_id: testDrive.assigned_agent_id || profile?.id || '',
        test_drive_date: testDrive.test_drive_date
          ? new Date(testDrive.test_drive_date).toISOString().slice(0, 16)
          : '',
        test_drive_route: testDrive.test_drive_route || '',
        test_drive_duration: testDrive.test_drive_duration ?? undefined,
        test_drive_km_start: testDrive.test_drive_km_start ?? undefined,
        test_drive_km_end: testDrive.test_drive_km_end ?? undefined,
        status: testDrive.status || 'scheduled',
        test_drive_interested: testDrive.test_drive_interested === true,
        notes: '',
        customer_feedback: testDrive.customer_feedback || '',
      });
    }
  }, [testDrive, open, form, profile?.id]);

  const onSubmit = async (values: TestDrivePageFormValues) => {
    if (!testDrive) return;

    if (values.car_id && values.test_drive_date && values.test_drive_duration) {
      const { data: hasOverlap } = await supabase.rpc('check_td_overlap', {
        p_car_id: values.car_id,
        p_date: values.test_drive_date,
        p_duration_minutes: values.test_drive_duration,
        p_exclude_td_id: testDrive.id,
      });
      if (hasOverlap) {
        toast.error('Suprapunere de program', {
          description: 'Această mașină are deja un test drive programat în intervalul selectat.',
        });
        return;
      }
    }

    await updateTestDrive.mutateAsync({
      id: testDrive.id,
      // String fields — empty string is "clear" → null (use `||`).
      car_id: values.car_id || null,
      assigned_agent_id: values.assigned_agent_id || null,
      test_drive_date: values.test_drive_date || null,
      test_drive_route: values.test_drive_route || null,
      // Numeric fields — preserve legit 0 (use `??`). Pre-fix `|| null` coerced
      // a deliberate 0 km_start to null.
      test_drive_duration: values.test_drive_duration ?? null,
      test_drive_km_start: values.test_drive_km_start ?? null,
      test_drive_km_end: values.test_drive_km_end ?? null,
      status: values.status || undefined,
      test_drive_interested: values.test_drive_interested ?? false,
    });

    onOpenChange(false);
  };

  if (!testDrive) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Editare Test Drive</DialogTitle>
          <DialogDescription className="sr-only">Formular editare test drive</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <TestDriveFormProvider
              value={{
                form,
                isEditMode: true,
                isSubmitting: updateTestDrive.isPending,
                editingTestDriveId: testDrive.id,
                fixedCustomerId: testDrive.customer_id || undefined,
              }}
            >
              <BasicsSection />
              <ScheduleSection />
              <MileageSection />
              <OutcomeSection />
            </TestDriveFormProvider>

            <DialogFooter className="pt-3 border-t">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => onOpenChange(false)}
              >
                Anulează
              </Button>
              <Button type="submit" size="sm" className="h-8" disabled={updateTestDrive.isPending}>
                {updateTestDrive.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Salvează
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
