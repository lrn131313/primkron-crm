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
import { useAllTestDrives, useCreateTestDrive } from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import {
  type TestDriveFormValues,
  TestDriveFormFields,
  testDriveFormSchema,
  checkOverlap,
  hasActiveTestDrive,
} from './TestDriveFormFields';

interface TestDriveAddDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
}

export function TestDriveAddDialog({ open, onOpenChange, customerId }: TestDriveAddDialogProps) {
  const createTestDrive = useCreateTestDrive();
  const { profile } = useAuth();
  const { data: allTestDrives = [] } = useAllTestDrives();

  const form = useForm<TestDriveFormValues>({
    resolver: zodResolver(testDriveFormSchema),
    defaultValues: {
      car_id: '',
      assigned_agent_id: profile?.id || '',
      test_drive_date: '',
      test_drive_route: '',
      test_drive_duration: undefined,
      test_drive_km_start: undefined,
      test_drive_km_end: undefined,
      status: 'scheduled',
      test_drive_interested: false,
      notes: '',
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        car_id: '',
        assigned_agent_id: profile?.id || '',
        test_drive_date: '',
        test_drive_route: '',
        test_drive_duration: undefined,
        test_drive_km_start: undefined,
        test_drive_km_end: undefined,
        status: 'scheduled',
        test_drive_interested: false,
        notes: '',
      });
    }
  }, [open, form, profile?.id]);

  const onSubmit = async (values: TestDriveFormValues) => {
    if (values.car_id && hasActiveTestDrive(allTestDrives, values.car_id)) {
      toast.error('Mașină indisponibilă', {
        description: 'Această mașină este deja într-un test drive activ. Finalizează-l mai întâi.',
      });
      return;
    }

    if (values.car_id && values.test_drive_date && values.test_drive_duration) {
      if (
        checkOverlap(
          allTestDrives,
          values.car_id,
          values.test_drive_date,
          values.test_drive_duration
        )
      ) {
        toast.error('Suprapunere de program', {
          description: 'Această mașină are deja un test drive programat în intervalul selectat.',
        });
        return;
      }
    }

    try {
      await createTestDrive.mutateAsync({
        customer_id: customerId,
        car_id: values.car_id || undefined,
        assigned_agent_id: values.assigned_agent_id || undefined,
        test_drive_date: values.test_drive_date || undefined,
        test_drive_route: values.test_drive_route || undefined,
        test_drive_duration: values.test_drive_duration || undefined,
        test_drive_km_start: values.test_drive_km_start || undefined,
        test_drive_km_end: values.test_drive_km_end || undefined,
        status: values.status || undefined,
        test_drive_interested: values.test_drive_interested || undefined,
        notes: values.notes || undefined,
      });
      onOpenChange(false);
    } catch {
      // Error handled by mutation
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Programează Test Drive</DialogTitle>
          <DialogDescription className="sr-only">Formular programare test drive</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <TestDriveFormFields form={form} allTestDrives={allTestDrives} />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Anulează
              </Button>
              <Button type="submit" disabled={createTestDrive.isPending}>
                {createTestDrive.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Programează
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
