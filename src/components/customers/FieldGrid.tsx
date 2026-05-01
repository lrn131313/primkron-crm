import { Check, ChevronDown, Copy, ExternalLink, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export interface FieldDef {
  label: string;
  value: string | null | undefined;
  copyable?: boolean;
  /** Render value as a clickable link: 'email' for mailto, 'phone' for tel */
  linkType?: 'email' | 'phone';
  /** Render value as a clickable link to an internal or external URL. Overrides linkType. */
  href?: string;
  /** When href is set, whether to open in a new tab (default: false — internal nav) */
  hrefTarget?: '_blank' | '_self';
  /** Optional Tailwind classes appended to the value span (e.g. 'text-amber-600 font-semibold') */
  valueClassName?: string;
}

interface FieldGridProps {
  title: string;
  /** Optional icon rendered before the title (matches the tab's icon for visual consistency) */
  icon?: LucideIcon;
  fields: FieldDef[];
  collapsible?: boolean;
  defaultExpanded?: boolean;
  storageKey?: string;
  /** Number of fields always visible when collapsed (default: 0 = hide all) */
  alwaysVisibleCount?: number;
  /** Render without card wrapper (no bg, border, padding) — for embedding inside a shared card */
  bare?: boolean;
}

export const FieldGrid = ({
  title,
  icon: Icon,
  fields,
  collapsible = false,
  defaultExpanded = false,
  storageKey,
  alwaysVisibleCount = 0,
  bare = false,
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

  const contentRef = useRef<HTMLDivElement>(null);

  const toggleExpanded = () => {
    const next = !expanded;
    setExpanded(next);
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, String(next));
      } catch {
        /* ignore */
      }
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

  // Split fields: alwaysVisibleCount fields always shown, rest collapsible
  const visibleFields =
    collapsible && alwaysVisibleCount > 0 ? fields.slice(0, alwaysVisibleCount) : [];
  const collapsibleFields =
    collapsible && alwaysVisibleCount > 0 ? fields.slice(alwaysVisibleCount) : fields;

  return (
    <div
      className={cn(
        bare ? '' : 'mt-3 first:mt-0',
        bare
          ? 'py-5 px-3.5 last:pb-0 border-b border-border last:border-b-0'
          : 'bg-background rounded-md border border-border/60 p-3.5'
      )}
    >
      {/* Section header — Zoho-style: bold text + left accent border */}
      <button
        type="button"
        onClick={collapsible ? toggleExpanded : undefined}
        aria-expanded={collapsible ? expanded : undefined}
        className={cn(
          'flex items-center gap-1.5 py-1',
          collapsible ? 'cursor-pointer' : 'cursor-default'
        )}
      >
        {Icon && <Icon className="h-3.5 w-3.5 text-primary shrink-0" />}
        <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
          {title}
        </span>
        {collapsible && (
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 text-muted-foreground transition-transform duration-200',
              expanded && 'rotate-180'
            )}
          />
        )}
      </button>

      {/* Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 mt-1">
        {visibleFields.map((field) => (
          <FieldCell key={field.label} field={field} onCopy={handleCopy} />
        ))}
        {collapsible ? (
          <div
            ref={contentRef}
            className="col-span-full grid grid-cols-1 xl:grid-cols-2 overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
            style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
          >
            <div className="col-span-full grid grid-cols-1 xl:grid-cols-2 min-h-0">
              {collapsibleFields.map((field) => (
                <FieldCell key={field.label} field={field} onCopy={handleCopy} />
              ))}
            </div>
          </div>
        ) : (
          collapsibleFields.map((field) => (
            <FieldCell key={field.label} field={field} onCopy={handleCopy} />
          ))
        )}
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
  const { label, value, copyable = false, linkType, href, hrefTarget, valueClassName } = field;
  const isEmpty = value == null || value === '';
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout>>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isEmpty || !copyable) return;
    onCopy(label, value!);
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const renderValue = () => {
    if (isEmpty) {
      return <span className="text-muted-foreground/50">—</span>;
    }

    if (href) {
      const isExternal = hrefTarget === '_blank';
      return (
        <a
          href={href}
          target={hrefTarget}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="text-sm font-medium truncate text-primary hover:text-primary/80 hover:underline transition-colors inline-flex items-center gap-1"
          title={value!}
        >
          {value}
          {isExternal && <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />}
        </a>
      );
    }

    if (linkType) {
      const linkHref = linkType === 'email' ? `mailto:${value}` : `tel:${value}`;
      return (
        <a
          href={linkHref}
          className="text-sm font-medium truncate text-primary hover:text-primary/80 hover:underline transition-colors"
          title={value!}
        >
          {value}
        </a>
      );
    }

    return (
      <span className={cn('text-sm font-medium truncate', valueClassName)} title={value!}>
        {value}
      </span>
    );
  };

  return (
    <div
      className={cn(
        'group flex flex-col gap-0.5 py-2.5 px-2 rounded-md transition-colors',
        !isEmpty && 'hover:bg-muted/50'
      )}
    >
      <span className="text-xs text-muted-foreground uppercase tracking-wide">{label}</span>
      <div className="flex items-center gap-1.5">
        {renderValue()}
        {!isEmpty &&
          copyable &&
          (copied ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-green-600 dark:text-green-400 transition-colors" />
          ) : (
            <button
              type="button"
              onClick={handleCopy}
              aria-label={`Copiază ${label}`}
              className="shrink-0 text-muted-foreground/0 group-hover:text-muted-foreground transition-colors hover:text-foreground"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          ))}
      </div>
    </div>
  );
};
