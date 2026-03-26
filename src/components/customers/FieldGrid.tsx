import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export interface FieldDef {
  label: string;
  value: string | null | undefined;
  type?: 'text' | 'phone' | 'email' | 'mono';
  copyable?: boolean;
}

interface FieldGridProps {
  title: string;
  fields: FieldDef[];
  collapsible?: boolean;
  defaultExpanded?: boolean;
  storageKey?: string;
}

export const FieldGrid = ({
  title,
  fields,
  collapsible = false,
  defaultExpanded = false,
  storageKey,
}: FieldGridProps) => {
  const [expanded, setExpanded] = useState(() => {
    if (!collapsible || !storageKey) return true;
    try {
      const saved = localStorage.getItem(storageKey);
      return saved !== null ? saved === 'true' : defaultExpanded;
    } catch {
      return defaultExpanded;
    }
  });

  const toggleExpanded = () => {
    const next = !expanded;
    setExpanded(next);
    if (storageKey) {
      try { localStorage.setItem(storageKey, String(next)); } catch { /* ignore */ }
    }
  };

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copiat`);
    } catch {
      toast.error('Nu s-a putut copia');
    }
  };

  // Split fields into always-visible (first 2 for collapsible) and collapsible rest
  const visibleFields = collapsible ? fields.slice(0, 2) : fields;
  const collapsibleFields = collapsible ? fields.slice(2) : [];

  return (
    <div className="mt-4 first:mt-0">
      {/* Section header */}
      <button
        type="button"
        onClick={collapsible ? toggleExpanded : undefined}
        className={cn(
          'flex items-center justify-between w-full pb-1.5 mb-0.5 border-b border-border/40',
          collapsible ? 'cursor-pointer' : 'cursor-default'
        )}
      >
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </span>
        {collapsible && (
          <ChevronDown
            className={cn(
              'h-3 w-3 text-muted-foreground transition-transform duration-200',
              expanded && 'rotate-180'
            )}
          />
        )}
      </button>

      {/* Grid */}
      <div className="grid grid-cols-2">
        {visibleFields.map((field) => (
          <FieldCell key={field.label} field={field} onCopy={handleCopy} />
        ))}
        {collapsible && expanded && collapsibleFields.map((field) => (
          <FieldCell key={field.label} field={field} onCopy={handleCopy} />
        ))}
      </div>
    </div>
  );
};

const FieldCell = ({
  field,
  onCopy,
}: {
  field: FieldDef;
  onCopy: (label: string, value: string) => void;
}) => {
  const { label, value, type = 'text', copyable = false } = field;
  const isEmpty = value == null || value === '';
  const isActionable = !isEmpty && (type === 'phone' || type === 'email');
  const isClickable = !isEmpty && (copyable || isActionable);

  const handleClick = () => {
    if (isEmpty) return;
    if (copyable) {
      onCopy(label, value!);
    }
    // phone/email actions are handled by <a> tag, not onClick
  };

  const renderValue = () => {
    if (isEmpty) {
      return <span className="text-muted-foreground/50">—</span>;
    }

    const valueClasses = cn(
      'text-sm font-medium truncate',
      type === 'mono' && 'font-mono text-xs',
      (type === 'phone' || type === 'email') && 'text-primary'
    );

    if (type === 'phone') {
      return (
        <a href={`tel:${value}`} className={valueClasses} title={value!}>
          {value}
        </a>
      );
    }

    if (type === 'email') {
      return (
        <a href={`mailto:${value}`} className={valueClasses} title={value!}>
          {value}
        </a>
      );
    }

    return (
      <span className={valueClasses} title={value!}>
        {value}
      </span>
    );
  };

  return (
    <div
      className={cn(
        'flex items-center py-2.5 px-2 rounded-md transition-colors',
        !isEmpty && 'hover:bg-muted/50',
        isClickable && 'cursor-pointer'
      )}
      onClick={handleClick}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={isClickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(); } } : undefined}
    >
      <span className="text-sm text-muted-foreground w-[100px] shrink-0">{label}</span>
      {renderValue()}
    </div>
  );
};
