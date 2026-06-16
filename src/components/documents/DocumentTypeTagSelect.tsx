import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CONTRACT_TYPES } from '@/hooks/useContracts';
import { cn } from '@/lib/utils';

// shadcn/Radix `<Select>` forbids an empty-string item value, so the
// "generic" (untagged) option is represented internally by this sentinel and
// converted to/from `null` at the component boundary.
const GENERIC_VALUE = '__generic__';

interface DocumentTypeTagSelectProps {
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Optional CRM-document-type tag for an uploaded file. Reuses the canonical
 * `CONTRACT_TYPES` (slug + Romanian label) as the single source for the 7
 * type labels — no hardcoded strings. `null` means an untagged generic upload
 * ("Alt tip").
 */
export function DocumentTypeTagSelect({
  value,
  onChange,
  disabled,
  className,
}: DocumentTypeTagSelectProps) {
  return (
    <Select
      value={value ?? GENERIC_VALUE}
      onValueChange={(next) => onChange(next === GENERIC_VALUE ? null : next)}
      disabled={disabled}
    >
      <SelectTrigger className={cn('h-8 text-sm', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={GENERIC_VALUE}>Alt tip (document generic)</SelectItem>
        {CONTRACT_TYPES.map((type) => (
          <SelectItem key={type.value} value={type.value}>
            {type.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
