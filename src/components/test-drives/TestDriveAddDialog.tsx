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
import {
  type ActiveTestDriveInfo,
  useActiveTestDriveForCar,
  useAllTestDrives,
  useCreateOrReplaceTestDrive,
} from '@/hooks/useAllTestDrives';
import { useAuth } from '@/hooks/useAuth';
import { useCustomers } from '@/hooks/useCustomers';
import {
  type TestDriveFormValues,
  TestDriveFormFields,
  testDriveFormSchema,
  checkOverlap,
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

function getActiveCustomerLabel(active: ActiveTestDriveInfo): string {
  if (active.customer_type === 'business') return active.customer_company_name || '—';
  return `${active.customer_first_name || ''} ${active.customer_last_name || ''}`.trim() || '—';
}

export function TestDriveAddDialog({
  open,
  onOpenChange,
  customerId,
  carId,
}: TestDriveAddDialogProps) {
  const createOrReplace = useCreateOrReplaceTestDrive();
  const { profile } = useAuth();
  const { data: allTestDrives = [] } = useAllTestDrives();

  const isCustomerFixed = !!customerId;
  const { customers } = useCustomers();

  // Watch car_id for pre-check
  const [watchedCarId, setWatchedCarId] = useState<string | undefined>(carId);
  const { data: activeTD } = useActiveTestDriveForCar(watchedCarId);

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
      setWatchedCarId(carId);
    }
  }, [open, form, profile?.id, carId, customerId]);

  // Watch car_id changes from the form
  const formCarId = form.watch('car_id');
  useEffect(() => {
    const resolvedCar = formCarId || carId;
    if (resolvedCar !== watchedCarId) {
      setWatchedCarId(resolvedCar || undefined);
    }
  }, [formCarId, carId, watchedCarId]);

  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const [showReplaceConfirm, setShowReplaceConfirm] = useState(false);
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

  const doCreate = async (values: DialogFormValues, forceReplace: boolean) => {
    const resolvedCarId = carId || values.car_id;
    const resolvedCustomerId = customerId || values.customer_id;

    if (!resolvedCarId || !resolvedCustomerId) {
      toast.error('Selectează mașina și clientul');
      return;
    }

    try {
      await createOrReplace.mutateAsync({
        customer_id: resolvedCustomerId,
        car_id: resolvedCarId,
        assigned_agent_id: values.assigned_agent_id || undefined,
        test_drive_date: values.test_drive_date || undefined,
        test_drive_route: values.test_drive_route || undefined,
        test_drive_duration: values.test_drive_duration ?? undefined,
        test_drive_km_start: values.test_drive_km_start ?? undefined,
        notes: values.notes || undefined,
        force_replace: forceReplace,
      });
      onOpenChange(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('TD_ACTIVE_CAR_CONFLICT')) {
        setPendingValues(values);
        setShowReplaceConfirm(true);
      }
      // Non-conflict errors are already toasted by the mutation's onError handler
    }
  };

  const onSubmit = async (values: DialogFormValues) => {
    const resolvedCarId = carId || values.car_id;

    // Hard block: time overlap (same car, same time slot)
    // Exclude the active TD that would be replaced from the overlap check
    if (resolvedCarId && values.test_drive_date && values.test_drive_duration) {
      const tdListForOverlap = activeTD
        ? allTestDrives.filter((td) => td.id !== activeTD.id)
        : allTestDrives;
      if (
        checkOverlap(
          tdListForOverlap,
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

    // If we know from pre-check there's an active TD, show confirm immediately
    if (activeTD && resolvedCarId) {
      setPendingValues(values);
      setShowReplaceConfirm(true);
      return;
    }

    // Otherwise, try creating — server will catch conflicts we missed
    await doCreate(values, false);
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

              {/* Active TD warning banner */}
              {activeTD && (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/50 p-3">
                  <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                  <div className="text-xs text-amber-800 dark:text-amber-300">
                    <p className="font-medium">Mașina are un test drive activ</p>
                    <p className="mt-0.5">
                      Client:{' '}
                      <span className="font-medium">{getActiveCustomerLabel(activeTD)}</span>
                      {activeTD.status === 'in_progress' && (
                        <>
                          {' '}
                          · <span className="text-amber-600 font-medium">În desfășurare</span>
                        </>
                      )}
                    </p>
                    <p className="mt-0.5 text-amber-600 dark:text-amber-400">
                      Programarea va înlocui test drive-ul existent.
                    </p>
                  </div>
                </div>
              )}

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
                  disabled={createOrReplace.isPending}
                >
                  {createOrReplace.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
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

      {/* Replace active TD confirmation */}
      <AlertDialog
        open={showReplaceConfirm}
        onOpenChange={(open) => {
          setShowReplaceConfirm(open);
          if (!open) setPendingValues(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center justify-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Înlocuiești test drive-ul activ?
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block">
                Mașina are deja un test drive{' '}
                {activeTD?.status === 'in_progress' ? 'în desfășurare' : 'programat'} pentru{' '}
                <span className="font-medium text-foreground">
                  {activeTD ? getActiveCustomerLabel(activeTD) : ''}
                </span>
                .
              </span>
              <span className="block">Test drive-ul existent va fi anulat automat.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 text-sm" onClick={() => setPendingValues(null)}>
              Renunță
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-8 text-sm bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={createOrReplace.isPending}
              onClick={async (e) => {
                e.preventDefault();
                if (pendingValues) {
                  await doCreate(pendingValues, true);
                  setPendingValues(null);
                }
                setShowReplaceConfirm(false);
              }}
            >
              {createOrReplace.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Înlocuiește
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
