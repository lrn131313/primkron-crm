import { AlertTriangle, CreditCard, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { SubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { LINK_PRETURI } from '@/lib/marketingLinks';

interface SubscriptionBannerProps {
  subscription: SubscriptionStatus;
  dealershipId: string;
}

export function SubscriptionBanner({ subscription, dealershipId }: SubscriptionBannerProps) {
  const [dismissed, setDismissed] = useState(() => {
    if (subscription.state === 'grace' || subscription.state === 'suspended') return false;
    const key = `dismissed_expiry_${dealershipId}_${subscription.daysRemaining}d`;
    return localStorage.getItem(key) === 'true';
  });

  // No banner for active/trial with >7 days remaining
  if (subscription.state === 'active' || subscription.state === 'trial') {
    if (subscription.daysRemaining === null || subscription.daysRemaining > 7) return null;
  }

  // Already dismissed (only for pre-expiry warnings)
  if (dismissed && subscription.state !== 'grace' && subscription.state !== 'suspended') {
    return null;
  }

  const handleDismiss = () => {
    const key = `dismissed_expiry_${dealershipId}_${subscription.daysRemaining}d`;
    localStorage.setItem(key, 'true');
    setDismissed(true);
  };

  /* A anulat, dar duce la capăt luna plătită. Nu mai spunem „a expirat" — nu
     e adevărat, mai are zile CUMPĂRATE. Iar când se termină, se termină în
     aceeaşi zi: nu mai există prelungire peste ce s-a plătit. */
  if (subscription.state === 'grace') {
    return (
      <div className="bg-red-600 text-white px-4 py-2.5 text-sm flex items-center justify-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>
          Abonamentul e anulat. Mai ai {subscription.daysRemaining}{' '}
          {subscription.daysRemaining === 1 ? 'zi plătită' : 'zile plătite'}; după aceea accesul se
          oprește.
        </span>
        <a
          href={LINK_PRETURI}
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-medium ml-1 whitespace-nowrap"
        >
          Reînnoiește acum
        </a>
      </div>
    );
  }

  // Suspended: orange, non-dismissable
  if (subscription.state === 'suspended') {
    return (
      <div className="bg-orange-500 text-white px-4 py-2.5 text-sm flex items-center justify-center gap-2">
        <CreditCard className="h-4 w-4 shrink-0" />
        <span>Plata nu a putut fi procesată. Actualizează metoda de plată.</span>
        <a
          href={LINK_PRETURI}
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-medium ml-1 whitespace-nowrap"
        >
          Actualizează
        </a>
      </div>
    );
  }

  // Pre-expiry warning: yellow, dismissable
  if (subscription.daysRemaining !== null && subscription.daysRemaining <= 7) {
    const expiryDate = subscription.expiresAt
      ? new Date(subscription.expiresAt).toLocaleDateString('ro-RO', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })
      : '';

    return (
      <div className="bg-yellow-500 text-yellow-950 px-4 py-2.5 text-sm flex items-center justify-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>
          Abonamentul expiră în {subscription.daysRemaining} zile ({expiryDate}).
        </span>
        <a
          href={LINK_PRETURI}
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-medium ml-1 whitespace-nowrap"
        >
          Reînnoiește acum
        </a>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 w-6 p-0 ml-2 text-yellow-950 hover:text-yellow-800 hover:bg-yellow-400"
          onClick={handleDismiss}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }

  return null;
}
