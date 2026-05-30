// src/components/detail-pages/DetailPageHeader.tsx

import { ArrowLeft, ChevronDown, Zap } from 'lucide-react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

// ── Types ──────────────────────────────────────────────────────────

export interface StatusOption {
  value: string;
  label: string;
  /** Tailwind color class for the trigger, e.g. 'bg-green-100 text-green-700 ...' */
  triggerClass: string;
  /** If true, the option is shown but not selectable */
  disabled?: boolean;
  /** Short explanation shown as sub-text inside the dropdown item when the
   * option is disabled. Helps users understand the gating instead of staring
   * at a grayed-out row with no feedback. */
  disabledReason?: string;
}

export interface HeaderAction {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
  /** Hide this action when status is NOT in this list. Undefined = always visible. */
  visibleStatuses?: string[];
}

export interface DetailPageHeaderProps {
  /** Route to navigate back to, e.g. '/clienti' */
  backTo: string;
  backLabel?: string;
  /** Content rendered between back arrow and actions. Typically title + badges. */
  identity: ReactNode;
  /** Current status value. Omit (together with statusOptions/onStatusChange) to
   *  hide the status Select entirely — e.g. admin dealer detail, which has no
   *  status state-machine (only binary is_active, surfaced as a badge in `identity`). */
  status?: string;
  statusOptions?: StatusOption[];
  /** Promise-returning so the success toast only fires after the mutation
   * settles. A sync handler that fires-and-forgets would let the toast
   * appear even when the server later rejects (e.g. Pipeline's DB-level
   * state-machine guard). Resolve to fire toast, reject to suppress it. */
  onStatusChange?: (value: string) => Promise<unknown> | unknown;
  isStatusDisabled?: boolean;
  /** Primary action button (e.g. "Editează", "Finalizează") */
  primaryAction?: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
    disabled?: boolean;
    /** Tooltip shown on hover; useful to explain why a disabled button is disabled. */
    tooltip?: string;
  };
  /** Actions shown in the "Acțiuni" dropdown */
  secondaryActions?: HeaderAction[];
  /** Optional extra elements between status and actions (e.g. phone/email buttons) */
  extraControls?: ReactNode;
  /** Optional alert banners rendered below the header row (overdue, linked sale, etc.) */
  alerts?: ReactNode;
}

// ── Component ──────────────────────────────────────────────────────

export function DetailPageHeader({
  backTo,
  backLabel = 'Înapoi',
  identity,
  status,
  statusOptions,
  onStatusChange,
  isStatusDisabled,
  primaryAction,
  secondaryActions = [],
  extraControls,
  alerts,
}: DetailPageHeaderProps) {
  const navigate = useNavigate();

  const currentOption = statusOptions?.find((s) => s.value === status) ?? statusOptions?.[0];

  // Deduped reasons from currently-disabled options. Same gating rule
  // tends to apply to multiple options at once (e.g. "from=livrat, any
  // forward move is blocked"), so we surface them ONCE in a banner at
  // the top of the dropdown instead of repeating the same text on each
  // row (user 2026-05-12: per-row sub-text "arată foarte urât").
  const disabledHints = Array.from(
    new Set(
      (statusOptions ?? [])
        .filter((s) => !!s.disabled && s.value !== status && !!s.disabledReason)
        .map((s) => s.disabledReason as string)
    )
  );

  // Split: non-destructive actions + destructive (always last)
  const visibleActions = secondaryActions.filter(
    (a) => !a.visibleStatuses || a.visibleStatuses.includes(status)
  );
  const normalActions = visibleActions.filter((a) => !a.destructive);
  const destructiveActions = visibleActions.filter((a) => a.destructive);

  return (
    <div className="sticky top-0 z-10 bg-background px-3 md:px-6 pt-3 md:pt-6 pb-3 md:pb-5 border-b border-border/40 flex flex-col gap-3">
      {/* ── Header row ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Identity */}
        <div className="flex items-center gap-2 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={() => navigate(backTo)}
            aria-label={backLabel}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          {identity}
        </div>

        {/* Actions — grouped right */}
        <div className="flex items-center gap-2 shrink-0">
          {extraControls}

          {extraControls && <Separator orientation="vertical" className="h-5 mx-1" />}

          {/* Status select — omitted when the entity has no status machine (e.g. admin dealer) */}
          {statusOptions && status !== undefined && (
            <Select
              value={status}
              onValueChange={(value) => {
                const opt = statusOptions.find((s) => s.value === value);
                // Await the mutation so the success toast only appears after
                // the server confirms. The mutation's onError handler owns
                // the error toast — we just swallow rejections here so the
                // unhandled-rejection warning doesn't fire.
                Promise.resolve(onStatusChange?.(value))
                  .then(() => {
                    if (opt) toast.success('Status actualizat', { description: opt.label });
                  })
                  .catch(() => {
                    // Mutation toasts its own error message. Don't double-toast.
                  });
              }}
              disabled={isStatusDisabled}
            >
              <SelectTrigger
                className={cn(
                  'w-auto min-w-[180px] h-8 text-sm px-3 gap-1.5 border rounded-md font-medium whitespace-nowrap [&>span]:line-clamp-none',
                  currentOption?.triggerClass
                )}
                aria-label="Status"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {disabledHints.length > 0 && (
                  <div className="px-2 py-1.5 mb-1 border-b border-border/40 text-[11px] text-muted-foreground leading-snug max-w-[300px] whitespace-normal">
                    {disabledHints.map((h) => (
                      <div key={h}>{h}</div>
                    ))}
                  </div>
                )}
                {statusOptions.map((s) => {
                  // Never disable the option matching the current status — it's
                  // the "checked" entry; showing it greyed out is confusing.
                  const isCurrent = s.value === status;
                  const disabled = !!s.disabled && !isCurrent;
                  return (
                    <SelectItem key={s.value} value={s.value} disabled={disabled}>
                      {s.label}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}

          {/* Acțiuni dropdown */}
          {visibleActions.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 text-sm gap-1.5">
                  <Zap className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">Acțiuni</span>
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {normalActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <DropdownMenuItem
                      key={action.label}
                      className="gap-2 text-sm"
                      disabled={action.disabled}
                      onSelect={action.onClick}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {action.label}
                    </DropdownMenuItem>
                  );
                })}
                {destructiveActions.length > 0 && normalActions.length > 0 && (
                  <DropdownMenuSeparator />
                )}
                {destructiveActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <DropdownMenuItem
                      key={action.label}
                      className="gap-2 text-sm text-destructive focus:text-destructive"
                      disabled={action.disabled}
                      onSelect={action.onClick}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {action.label}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Primary action */}
          {primaryAction &&
            (() => {
              const button = (
                <Button
                  variant="default"
                  size="sm"
                  className="h-8 text-sm gap-1.5"
                  onClick={primaryAction.onClick}
                  disabled={primaryAction.disabled}
                  aria-disabled={primaryAction.disabled || undefined}
                >
                  <primaryAction.icon className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">{primaryAction.label}</span>
                </Button>
              );
              if (!primaryAction.tooltip) return button;
              // Wrapping span gives the tooltip a hoverable target even when
              // the button itself is disabled (disabled buttons don't fire
              // pointer events).
              return (
                <TooltipProvider delayDuration={150}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="inline-flex">{button}</span>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="max-w-xs">
                      {primaryAction.tooltip}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              );
            })()}
        </div>
      </div>
      {alerts}
    </div>
  );
}
