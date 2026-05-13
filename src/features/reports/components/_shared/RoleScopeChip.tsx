import { Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export interface RoleScopeChipProps {
  label: string;
}

/**
 * Disabled badge rendered in place of the agent multiselect when the
 * authenticated user has role 'agent' — communicates that the report is
 * scoped to the user's own data and that toggling isn't available.
 */
export const RoleScopeChip = ({ label }: RoleScopeChipProps) => (
  <Badge variant="secondary" className="gap-1 h-8 px-3 cursor-default opacity-80">
    <Lock className="h-3 w-3" aria-hidden="true" />
    <span className="text-xs font-medium">{label}</span>
  </Badge>
);
