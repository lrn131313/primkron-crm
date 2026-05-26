// src/components/detail-pages/DetailPageLayout.tsx
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FeatureLock } from '@/components/feature/FeatureLock';
import { ErrorCard } from '@/components/ui/error-card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import type { FeatureKey } from '@/lib/featurePlans';
import { DetailPageKPIs, type KPICardConfig } from './DetailPageKPIs';
import {
  DetailPageDesktopSidebar,
  DetailPageMobileNav,
  type SidebarSection,
} from './DetailPageSidebar';

// ── Types ──────────────────────────────────────────────────────────

export interface DetailPageTab {
  id: string;
  content: ReactNode;
  /** Override default tab panel classes. Default: 'px-4 pb-4'. Pass '' to remove padding. */
  className?: string;
  /** Plan tier gating — when set, content is wrapped in <FeatureLock> and
   *  renders the lock screen if the dealership's plan doesn't include it.
   *  The sidebar item should also carry `locked: true` so the user sees a
   *  padlock in the tab strip. */
  feature?: FeatureKey;
}

interface DetailPageLayoutProps {
  /** Loading state — shows skeleton */
  isLoading: boolean;
  /** Whether the entity was found. If false after loading, shows 404. */
  entityExists: boolean;
  /** Route to redirect to on 404, e.g. '/clienti' */
  notFoundRedirect: string;
  /** Message shown on 404 */
  notFoundMessage: string;

  /** The sticky header (DetailPageHeader or custom) */
  header: ReactNode;

  /** Sidebar config */
  sidebarSections: SidebarSection[];
  sidebarStorageKey: string;

  /** Tab state from useDetailPageTabs */
  activeTab: string;
  onTabChange: (tab: string) => void;

  /** KPI configs keyed by tab. Pass empty object to hide KPIs. */
  kpiConfigs: Record<string, KPICardConfig[]>;

  /** Optional className override forwarded to DetailPageKPIs (merged via cn/twMerge). */
  kpiClassName?: string;

  /** Alternative: render a custom KPI component instead of config-driven KPIs.
   *  When provided, `kpiConfigs` is ignored. */
  kpiSlot?: ReactNode;

  /** Tab content panels */
  tabs: DetailPageTab[];
}

// ── Component ──────────────────────────────────────────────────────

export function DetailPageLayout({
  isLoading,
  entityExists,
  notFoundRedirect,
  notFoundMessage,
  header,
  sidebarSections,
  sidebarStorageKey,
  activeTab,
  onTabChange,
  kpiConfigs,
  kpiClassName,
  kpiSlot,
  tabs,
}: DetailPageLayoutProps) {
  const navigate = useNavigate();

  // Remove main padding for edge-to-edge L-frame
  const mainStyleRef = useRef<{
    top: string;
    right: string;
    bottom: string;
    left: string;
    scrollbarGutter: string;
  } | null>(null);

  useEffect(() => {
    const mainEl = document.querySelector('main') as HTMLElement | null;
    if (!mainEl) return;
    mainStyleRef.current = {
      top: mainEl.style.paddingTop,
      right: mainEl.style.paddingRight,
      bottom: mainEl.style.paddingBottom,
      left: mainEl.style.paddingLeft,
      scrollbarGutter: mainEl.style.scrollbarGutter,
    };
    mainEl.style.paddingTop = '0';
    mainEl.style.paddingRight = '0';
    mainEl.style.paddingBottom = '0';
    mainEl.style.paddingLeft = '0';
    mainEl.style.scrollbarGutter = 'auto';
    return () => {
      if (!mainStyleRef.current) return;
      mainEl.style.paddingTop = mainStyleRef.current.top;
      mainEl.style.paddingRight = mainStyleRef.current.right;
      mainEl.style.paddingBottom = mainStyleRef.current.bottom;
      mainEl.style.paddingLeft = mainStyleRef.current.left;
      mainEl.style.scrollbarGutter = mainStyleRef.current.scrollbarGutter;
    };
  }, []);

  // ── Loading ──
  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // ── 404 ──
  if (!entityExists) {
    return <ErrorCard message={notFoundMessage} onRetry={() => navigate(notFoundRedirect)} />;
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* ── Sticky Header ── */}
      {header}

      {/* ── Body: sidebar + main content ── */}
      <div className="flex flex-1 min-h-0 overflow-x-clip">
        {/* Desktop sidebar */}
        <DetailPageDesktopSidebar
          sections={sidebarSections}
          activeTab={activeTab}
          onTabChange={onTabChange}
          storageKey={sidebarStorageKey}
        />

        {/* Main content */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Mobile nav trigger */}
          <DetailPageMobileNav
            sections={sidebarSections}
            activeTab={activeTab}
            onTabChange={onTabChange}
          />

          {/* Scrollable content */}
          <div
            className="flex-1 min-h-0 overflow-y-auto flex flex-col"
            style={{ scrollbarGutter: 'stable' }}
          >
            {/* KPI cards */}
            {kpiSlot
              ? kpiSlot
              : Object.keys(kpiConfigs).length > 0 && (
                  <DetailPageKPIs
                    activeTab={activeTab}
                    configs={kpiConfigs}
                    className={kpiClassName}
                  />
                )}

            {/* Tab content */}
            <Tabs
              value={activeTab}
              onValueChange={onTabChange}
              className="flex-1 min-h-0 flex flex-col"
            >
              {tabs.map((tab) => (
                <TabsContent
                  key={tab.id}
                  value={tab.id}
                  className={`flex-1 min-h-0 data-[state=inactive]:hidden mt-0 ${tab.className ?? 'px-4 pb-4'}`}
                >
                  {tab.feature ? (
                    <FeatureLock feature={tab.feature} variant="tab">
                      {tab.content}
                    </FeatureLock>
                  ) : (
                    tab.content
                  )}
                </TabsContent>
              ))}
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
}
