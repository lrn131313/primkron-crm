import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { CustomerCombobox } from '@/components/customers/CustomerCombobox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormField } from '@/components/ui/form';
import { useAllTestDrives, useCreateTestDrive } from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { useCustomers } from '@/hooks/useCustomers';
import {
  type TestDriveFormValues,
  TestDriveFormFields,
  testDriveFormSchema,
  checkOverlap,
  hasActiveTestDrive,
} from './TestDriveFormFields';

// Extended schema that includes customer_id for when no customerId prop is given
const dialogFormSchema = testDriveFormSchema.extend({
  customer_id: z.string().optional(),
});

type DialogFormValues = z.infer<typeof dialogFormSchema>;

interface TestDriveAddDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Pre-selected customer (from customer detail page). When omitted, a customer selector is shown. */
  customerId?: string;
  /** Pre-selected car (from car detail page). When provided, the car field is hidden. */
  carId?: string;
}

export function TestDriveAddDialog({
  open,
  onOpenChange,
  customerId,
  carId,
}: TestDriveAddDialogProps) {
  const createTestDrive = useCreateTestDrive();
  const { profile } = useAuth();
  const { data: allTestDrives = [] } = useAllTestDrives();

  const isCustomerFixed = !!customerId;
  const { customers } = useCustomers();

  // Always require customer_id
  const resolvedSchema = dialogFormSchema.refine((data) => !!data.customer_id, {
    message: 'Selectează un client',
    path: ['customer_id'],
  });

  const form = useForm<DialogFormValues>({
    resolver: zodResolver(resolvedSchema),
    defaultValues: {
      customer_id: customerId || '',
      car_id: carId || '',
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
        customer_id: customerId || '',
        car_id: carId || '',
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
  }, [open, form, profile?.id, carId, customerId]);

  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [showActiveWarning, setShowActiveWarning] = useState(false);
  const [pendingValues, setPendingValues] = useState<DialogFormValues | null>(null);

  // Subscribe to isDirty by reading during render (react-hook-form proxy requirement)
  const { isDirty } = form.formState;

  const handleClose = () => {
    if (isDirty) {
      setShowCloseConfirm(true);
    } else {
      onOpenChange(false);
    }
  };

  const confirmClose = () => {
    setShowCloseConfirm(false);
    onOpenChange(false);
  };

  const doCreate = async (values: DialogFormValues) => {
    const resolvedCarId = carId || values.car_id;
    const resolvedCustomerId = customerId || values.customer_id;

    try {
      await createTestDrive.mutateAsync({
        customer_id: resolvedCustomerId,
        car_id: resolvedCarId || undefined,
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

  const onSubmit = async (values: DialogFormValues) => {
    const resolvedCarId = carId || values.car_id;

    // Hard block: time overlap (same car, same time slot)
    if (resolvedCarId && values.test_drive_date && values.test_drive_duration) {
      if (
        checkOverlap(
          allTestDrives,
          resolvedCarId,
          values.test_drive_date,
          values.test_drive_duration
        )
      ) {
        toast.error('Suprapunere de program', {
          description:
            'Această mașină are deja un test drive programat în intervalul selectat. Alege altă dată sau oră.',
        });
        return;
      }
    }

    // Soft warning: car has another active test drive (different time)
    if (resolvedCarId && hasActiveTestDrive(allTestDrives, resolvedCarId)) {
      setPendingValues(values);
      setShowActiveWarning(true);
      return;
    }

    await doCreate(values);
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) handleClose();
          else onOpenChange(v);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">Programează Test Drive</DialogTitle>
            <DialogDescription>Selectează mașina și completează detaliile.</DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <TestDriveFormFields
                form={form}
                allTestDrives={allTestDrives}
                fixedCarId={carId}
                customerSlot={
                  <FormField
                    control={form.control}
                    name="customer_id"
                    render={({ field }) => (
                      <CustomerCombobox
                        field={field}
                        customers={customers}
                        disabled={isCustomerFixed}
                      />
                    )}
                  />
                }
              />

              <DialogFooter className="pt-3 border-t">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={handleClose}
                >
                  Anulează
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  className="h-8"
                  disabled={createTestDrive.isPending}
                >
                  {createTestDrive.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Programează
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showCloseConfirm} onOpenChange={setShowCloseConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Închizi formularul?</AlertDialogTitle>
            <AlertDialogDescription>
              Datele introduse nu au fost salvate și vor fi pierdute.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuă editarea</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmClose}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Închide fără salvare
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showActiveWarning} onOpenChange={setShowActiveWarning}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center justify-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Mașină cu test drive activ
            </AlertDialogTitle>
            <AlertDialogDescription>
              Această mașină are deja un test drive programat. Ești sigur că vrei să programezi încă
              unul?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 text-sm" onClick={() => setPendingValues(null)}>
              Anulează
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-8 text-sm"
              onClick={async () => {
                if (pendingValues) {
                  await doCreate(pendingValues);
                  setPendingValues(null);
                }
                setShowActiveWarning(false);
              }}
            >
              Programează oricum
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
