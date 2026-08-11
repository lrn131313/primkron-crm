import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface AdminStateBlockProps {
  variant: 'loading' | 'empty' | 'error';
  title?: string;
  description?: string;
  message?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  onRetry?: () => void;
}

export function AdminStateBlock({
  variant,
  title,
  description,
  message,
  icon,
  action,
  onRetry,
}: AdminStateBlockProps) {
  if (variant === 'loading') {
    return (
      <div role="status" aria-live="polite" className="space-y-3">
        <Skeleton className="h-14 w-full rounded-md" />
        <Skeleton className="h-14 w-full rounded-md" />
        <Skeleton className="h-14 w-full rounded-md" />
        <span className="sr-only">Se încarcă...</span>
      </div>
    );
  }

  if (variant === 'error') {
    return (
      <div className="rounded-md border bg-destructive/10 p-4 flex items-center gap-3">
        <AlertTriangle className="h-5 w-5 text-destructive shrink-0" />
        <div className="flex-1">
          <p className="text-sm font-medium">{message ?? 'A apărut o eroare.'}</p>
        </div>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Reîncearcă
          </Button>
        )}
      </div>
    );
  }

  // empty
  /* 🟥 `message` era acceptat de tipuri dar IGNORAT aici — un ecran care îl
     folosea (facturile de abonament) arăta o casetă complet goală când nu era
     nimic de listat. Adică exact minciuna „lista goală nu spune nimic": omul
     nu ştia dacă n-are date sau dacă s-a rupt ceva. Îl citim ca descriere. */
  const explicatie = description || message;
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      {icon && <div className="mb-3 text-muted-foreground">{icon}</div>}
      {title && <h3 className="text-base font-semibold">{title}</h3>}
      {explicatie && <p className="text-sm text-muted-foreground mt-1 max-w-sm">{explicatie}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
