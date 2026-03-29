import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';

const reservationEditSchema = z
  .object({
    reservation_type: z.enum(['temporary', 'deposit']),
    deposit_amount: z.number().min(0).optional().nullable(),
    notes: z.string().optional(),
  })
  .refine(
    (data) =>
      !(data.reservation_type === 'deposit' && (!data.deposit_amount || data.deposit_amount <= 0)),
    { message: 'Avansul este obligatoriu pentru rezervări cu avans', path: ['deposit_amount'] }
  );

type ReservationEditValues = z.infer<typeof reservationEditSchema>;

interface ReservationEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reservation: {
    id: string;
    car_id: string;
    reservation_type: string;
    deposit_amount: number | null;
    notes?: string | null;
    car?: { make: string; model: string; year: number; stock_number?: string; vin?: string } | null;
  } | null;
}

export function ReservationEditDialog({
  open,
  onOpenChange,
  reservation,
}: ReservationEditDialogProps) {
  const queryClient = useQueryClient();

  const form = useForm<ReservationEditValues>({
    resolver: zodResolver(reservationEditSchema),
    defaultValues: {
      reservation_type: 'temporary',
      deposit_amount: null,
      notes: '',
    },
  });

  const watchType = form.watch('reservation_type');

  useEffect(() => {
    if (reservation && open) {
      form.reset({
        reservation_type: reservation.reservation_type === 'deposit' ? 'deposit' : 'temporary',
        deposit_amount: reservation.deposit_amount ?? null,
        notes: reservation.notes ?? '',
      });
    }
  }, [reservation, open, form]);

  async function onSubmit(values: ReservationEditValues) {
    if (!reservation) return;

    const { error } = await supabase
      .from('car_reservations')
      .update({
        reservation_type: values.reservation_type,
        deposit_amount: values.reservation_type === 'deposit' ? values.deposit_amount : null,
        expires_at:
          values.reservation_type === 'temporary'
            ? new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
            : null,
        notes: values.notes || null,
      })
      .eq('id', reservation.id);

    if (error) {
      toast.error('Eroare la actualizarea rezervării');
      return;
    }

    toast.success('Rezervare actualizată');
    queryClient.invalidateQueries({ queryKey: ['car-reservations'] });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base">Editează rezervarea</DialogTitle>
          {reservation?.car ? (
            <DialogDescription className="flex flex-col">
              <span>
                {reservation.car.make} {reservation.car.model} ({reservation.car.year})
              </span>
              {reservation.car.vin && <span className="text-xs">{reservation.car.vin}</span>}
            </DialogDescription>
          ) : (
            <DialogDescription className="sr-only">
              Modifică tipul și avansul rezervării
            </DialogDescription>
          )}
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
            <FormField
              control={form.control}
              name="reservation_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm">Tip rezervare</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue placeholder="Selectează tipul" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="temporary">Temporară (48h)</SelectItem>
                      <SelectItem value="deposit">Cu avans</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {watchType === 'deposit' && (
              <FormField
                control={form.control}
                name="deposit_amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-sm">Sumă avans (RON)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        className="h-8 text-sm"
                        {...field}
                        value={field.value ?? ''}
                        onChange={(e) =>
                          field.onChange(e.target.value === '' ? null : Number(e.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-sm">Note interne</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder="Note despre rezervare (opțional)"
                      className="text-sm"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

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
              <Button
                type="submit"
                size="sm"
                className="h-8"
                disabled={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting ? 'Se salvează...' : 'Salvează'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
