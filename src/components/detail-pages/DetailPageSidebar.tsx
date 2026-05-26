// src/components/detail-pages/DetailPageSidebar.tsx

import { ChevronDown, LayoutDashboard, X } from 'lucide-react';
import { useState } from 'react';
import { LockedBadge } from '@/components/feature/LockedBadge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

// ── Types ──────────────────────────────────────────────────────────

export interface SidebarItem {
  id: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  count?: number;
  alertCount?: number;
  /** Plan tier gating — show padlock + opacity when the dealership's plan
   *  doesn't include this tab's feature. Computed by the parent detail page
   *  via useAllowedFeatures. */
  locked?: boolean;
}

export interface SidebarSection {
  key: string;
  label: string;
  items: SidebarItem[];
}

export interface DetailPageSidebarProps {
  sections: SidebarSection[];
  activeTab: string;
  onTabChange: (tab: string) => void;
  /** localStorage key for collapsed state. Each module uses its own key. */
  storageKey: string;
}

// ── Helpers ────────────────────────────────────────────────────────

function loadCollapsed(key: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCollapsed(key: string, state: Record<string, boolean>) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // ignore
  }
}

// ── Shared badge rendering ─────────────────────────────────────────

function CountBadges({ count, alertCount }: { count?: number; alertCount?: number }) {
  return (
    <span className="flex items-center gap-1">
      {count != null && count > 0 && (
        <span className="text-[10px] font-medium min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground">
          {count}
        </span>
      )}
      {alertCount != null && alertCount > 0 && (
        <span className="text-[10px] font-medium min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-destructive text-destructive-foreground">
          {alertCount}
        </span>
      )}
    </span>
  );
}

// ── Shared tab button ──────────────────────────────────────────────

function TabButton({
  id,
  label,
  Icon,
  count,
  alertCount,
  locked,
  activeTab,
  onClick,
}: SidebarItem & { activeTab: string; onClick: () => void }) {
  const isActive = activeTab === id;
  return (
    <button
      key={id}
      type="button"
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'w-full flex items-center justify-between gap-2 py-2 px-2 text-sm transition-colors rounded-md',
        isActive
          ? 'bg-primary/[0.07] text-primary font-medium'
          : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
        locked && 'opacity-60'
      )}
    >
      <span className="flex items-center gap-2">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        {label}
      </span>
      {locked ? <LockedBadge size="sm" /> : <CountBadges count={count} alertCount={alertCount} />}
    </button>
  );
}

// ── Desktop Sidebar ────────────────────────────────────────────────

function DesktopSidebar({ sections, activeTab, onTabChange, storageKey }: DetailPageSidebarProps) {
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() =>
    loadCollapsed(storageKey)
  );

  function toggleSection(key: string) {
    setCollapsedSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveCollapsed(storageKey, next);
      return next;
    });
  }

  return (
    <div className="hidden lg:flex flex-col w-44 shrink-0 border-r bg-background">
      <nav className="sticky top-[77px] flex flex-col pb-3 pt-5 px-3 max-h-[calc(100vh-77px-56px)] overflow-y-auto">
        {sections.map((section, sIdx) => (
          <div key={section.key}>
            {sIdx > 0 && <hr className="border-border" />}
            <button
              type="button"
              onClick={() => toggleSection(section.key)}
              className={cn(
                'w-full flex items-center justify-between px-0 py-4 text-xs font-semibold uppercase tracking-wider transition-colors',
                collapsedSections[section.key]
                  ? 'text-muted-foreground hover:text-foreground'
                  : 'text-foreground'
              )}
            >
              {section.label}
              <ChevronDown
                className={cn(
                  'h-3 w-3 transition-transform duration-200',
                  collapsedSections[section.key] && '-rotate-90'
                )}
              />
            </button>
            <div
              className={cn(
                'overflow-hidden transition-all duration-200 ease-in-out',
                collapsedSections[section.key] ? 'max-h-0 opacity-0' : 'max-h-60 opacity-100'
              )}
            >
              <div className="space-y-1 px-2 pb-3">
                {section.items.map((item) => (
                  <TabButton
                    key={item.id}
                    {...item}
                    activeTab={activeTab}
                    onClick={() => onTabChange(item.id)}
                  />
                ))}
              </div>
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}

// ── Mobile Nav (drawer trigger + Sheet) ────────────────────────────

function MobileNav({
  sections,
  activeTab,
  onTabChange,
}: Omit<DetailPageSidebarProps, 'storageKey'>) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeItem = sections.flatMap((s) => s.items).find((i) => i.id === activeTab);
  const ActiveIcon = activeItem?.Icon || LayoutDashboard;

  return (
    <div className="lg:hidden shrink-0 border-b bg-background px-3 py-2">
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-2 w-full h-9 px-3 rounded-md border border-border/60 bg-muted/30 hover:bg-muted/50 transition-colors"
          >
            <ActiveIcon className="h-4 w-4 text-primary shrink-0" />
            <span className="text-sm font-medium">{activeItem?.label || 'Info'}</span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground ml-auto" />
          </button>
        </SheetTrigger>
        <SheetContent
          side="left"
          className="w-64 p-0 [&>button:last-child]:hidden"
          aria-describedby={undefined}
        >
          <SheetHeader className="flex flex-row items-center justify-between px-4 pt-4 pb-2 border-b space-y-0">
            <SheetTitle className="text-sm font-semibold">Navigare</SheetTitle>
            <SheetClose asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full">
                <X className="h-4 w-4" />
                <span className="sr-only">Închide</span>
              </Button>
            </SheetClose>
          </SheetHeader>
          <nav className="flex flex-col py-2 px-3 overflow-y-auto">
            {sections.map((section, sIdx) => (
              <div key={section.key}>
                {sIdx > 0 && <hr className="border-border my-1" />}
                <div className="px-1 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {section.label}
                </div>
                <div className="space-y-0.5">
                  {section.items.map((item) => (
                    <TabButton
                      key={item.id}
                      {...item}
                      activeTab={activeTab}
                      onClick={() => {
                        onTabChange(item.id);
                        setMobileNavOpen(false);
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  );
}

// ── Public exports ─────────────────────────────────────────────────

export { DesktopSidebar as DetailPageDesktopSidebar, MobileNav as DetailPageMobileNav };

/** Convenience wrapper that renders both. Use the individual exports when they
 *  must live in different DOM positions (e.g. inside DetailPageLayout). */
export function DetailPageSidebar(props: DetailPageSidebarProps) {
  return (
    <>
      <DesktopSidebar {...props} />
      <MobileNav {...props} />
    </>
  );
}
