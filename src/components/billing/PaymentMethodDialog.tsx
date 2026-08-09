import {
  AddressElement,
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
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
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { promoveazaCardul } from '@/lib/billing/promoveazaCardul';

// `loadStripe` resolves the same Promise across calls — module-level cache.
const stripePromise: Promise<Stripe | null> = loadStripe(
  import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ?? ''
);

interface PaymentMethodDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

// ---------- Inner form (rendered inside <Elements>) ----------

interface PaymentMethodFormProps {
  onSuccess: () => void;
  onCancel: () => void;
}

function PaymentMethodForm({ onSuccess, onCancel }: PaymentMethodFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setSubmitting(true);
    setError(null);

    // `confirmSetup` attaches the payment method to the Customer behind
    // the SetupIntent. Stripe handles 3DS challenge via redirect or modal.
    // `redirect: 'if_required'` keeps us on-page when no challenge is needed.
    const { error: confirmError, setupIntent } = await stripe.confirmSetup({
      elements,
      redirect: 'if_required',
      confirmParams: {
        return_url: `${window.location.origin}/setari/plan`,
      },
    });

    if (confirmError) {
      setError(confirmError.message ?? 'Eroare la salvarea cardului.');
      setSubmitting(false);
      return;
    }

    /* Cardul e atașat, dar încă nu e cardul de pe care se iau banii — Stripe
       nu face asta singur. Îl promovăm ACUM, cât știm sigur ce s-a întâmplat.
       Vezi `supabase/functions/create-setup-intent/promovare.ts`.

       Dacă banca a cerut confirmare pe telefon, browserul a plecat deja de pe
       pagină și n-ajungem aici — de partea aia se ocupă ecranul „Plan și
       facturare" la întoarcere. */
    if (!setupIntent?.id) {
      setError('Confirmarea nu a venit înapoi de la Stripe. Încearcă din nou.');
      setSubmitting(false);
      return;
    }

    const promovare = await promoveazaCardul(setupIntent.id);
    if (promovare.fel === 'refuzat') {
      /* 🟥 NU spunem „salvat cu succes". Cardul e la Stripe, dar următoarea
         factură s-ar duce tot pe cel vechi — iar omul ar afla abia când i se
         suspendă contul. */
      setError(promovare.motiv);
      setSubmitting(false);
      return;
    }

    onSuccess();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-3">
        <PaymentElement options={{ layout: 'tabs' }} />
        <AddressElement
          options={{
            mode: 'billing',
            allowedCountries: ['RO', 'MD', 'BG', 'HU', 'DE', 'AT', 'IT', 'FR', 'GB', 'US'],
            defaultValues: { address: { country: 'RO' } },
          }}
        />
      </div>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      <DialogFooter className="pt-5 !mt-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          onClick={onCancel}
          disabled={submitting}
        >
          Anulează
        </Button>
        <Button
          type="submit"
          size="sm"
          className="h-8"
          disabled={!stripe || !elements || submitting}
        >
          {submitting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
          Salvează
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------- Outer dialog (creates SetupIntent on open) ----------

export default function PaymentMethodDialog({
  open,
  onOpenChange,
  onSuccess,
}: PaymentMethodDialogProps) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      // Drop the SetupIntent reference on close so we don't reuse a stale
      // intent on next open. Stripe lets the unused intent expire on its side.
      setClientSecret(null);
      setError(null);
      return;
    }

    let cancelled = false;
    const init = async () => {
      setLoading(true);
      setError(null);
      const { data, error: fnError } = await supabase.functions.invoke<{
        client_secret: string;
        customer_id: string;
      }>('create-setup-intent', { body: {} });

      if (cancelled) return;

      if (fnError || !data?.client_secret) {
        setError(fnError?.message ?? 'Nu s-a putut inițializa formularul de plată.');
        setLoading(false);
        return;
      }

      setClientSecret(data.client_secret);
      setLoading(false);
    };

    init();

    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleSuccess = () => {
    toast.success('Cardul a fost salvat cu succes.');
    // Invalidate the Plan & Facturare query so Mastercard •••• 4242 shows up.
    queryClient.invalidateQueries({
      queryKey: ['billing-overview', profile?.dealership_id],
    });
    onOpenChange(false);
    onSuccess?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Metodă de plată</DialogTitle>
          <DialogDescription>
            Cardul și adresa de facturare sunt salvate pe contul tău Stripe și folosite la
            următoarea facturare automată.
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="space-y-3 py-2">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        )}

        {error && (
          <div className="py-4">
            <p className="text-sm text-destructive">{error}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3 h-8"
              onClick={() => onOpenChange(false)}
            >
              Închide
            </Button>
          </div>
        )}

        {!loading && !error && clientSecret && (
          <Elements
            stripe={stripePromise}
            options={{
              clientSecret,
              appearance: {
                theme: 'stripe',
                variables: {
                  colorPrimary: 'hsl(222.2 47.4% 11.2%)',
                  colorText: 'hsl(222.2 47.4% 11.2%)',
                  borderRadius: '6px',
                  fontFamily: 'system-ui, -apple-system, sans-serif',
                  fontSizeBase: '14px',
                  spacingUnit: '4px',
                },
                // Match the rest of the app: 32px-high inputs (INV-59).
                // 14px font + 20px line-height + 6px×2 padding = 32px.
                rules: {
                  '.Input': {
                    padding: '6px 8px',
                    fontSize: '14px',
                    lineHeight: '20px',
                  },
                  '.Label': {
                    fontSize: '13px',
                    fontWeight: '500',
                    marginBottom: '4px',
                  },
                  '.Tab': {
                    padding: '6px 12px',
                    fontSize: '13px',
                  },
                  '.Block': {
                    padding: '12px',
                  },
                },
              },
            }}
          >
            <PaymentMethodForm onSuccess={handleSuccess} onCancel={() => onOpenChange(false)} />
          </Elements>
        )}
      </DialogContent>
    </Dialog>
  );
}
