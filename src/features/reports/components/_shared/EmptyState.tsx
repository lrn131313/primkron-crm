import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

/**
 * Consistent "no data" cell for report charts/tables. Centered icon +
 * sentence. Optional action button (rare — most empty states in rapoarte
 * are just "no signed contracts in the selected window").
 */
export const EmptyState = ({ icon: Icon = Inbox, title, description, action }: EmptyStateProps) => (
  <Card>
    <CardContent className="flex flex-col items-center justify-center py-10 px-4 text-center">
      <Icon className="h-8 w-8 text-muted-foreground mb-3" aria-hidden="true" />
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="text-xs text-muted-foreground mt-1 max-w-sm">{description}</p>}
      {action && (
        <button
          type="button"
          className="mt-4 text-xs font-medium text-primary hover:underline"
          onClick={action.onClick}
        >
          {action.label}
        </button>
      )}
    </CardContent>
  </Card>
);
