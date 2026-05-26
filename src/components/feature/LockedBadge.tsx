import { Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

// Visual padlock primitive for plan tier gating.
// Used inline (sidebar / tab labels) or as a card icon (lock screens).

interface LockedBadgeProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_PX = { sm: 12, md: 20, lg: 48 } as const;

export function LockedBadge({ size = 'sm', className }: LockedBadgeProps) {
  return (
    <Lock
      aria-label="Funcție blocată"
      className={cn('text-amber-600 shrink-0', className)}
      size={SIZE_PX[size]}
      strokeWidth={2}
    />
  );
}
