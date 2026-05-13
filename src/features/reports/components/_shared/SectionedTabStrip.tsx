import { Fragment } from 'react';
import { Separator } from '@/components/ui/separator';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';

export interface SectionedTab {
  id: string;
  label: string;
}

export interface TabSection {
  group: string;
  tabs: SectionedTab[];
}

export interface SectionedTabStripProps {
  /**
   * Currently active tab id. Intentionally unused in the render tree —
   * Radix <Tabs> parent owns the active state via its own context.
   * Kept on the public API surface for future consumers (e.g. aria-current
   * overrides, programmatic scroll-to-active) without a breaking change.
   */
  activeTab: string;
  sections: TabSection[];
}

/**
 * Tab strip with visible group labels (e.g. Operațional / Comercial / Financiar)
 * and vertical separators between clusters. Wraps the Radix <TabsList> so
 * keyboard nav + aria semantics still work. Group labels are decorative
 * (aria-hidden) — accessible nav uses the underlying TabsTrigger roles.
 *
 * NOTE: <TabsTrigger> elements are direct children of <TabsList> to satisfy
 * Radix's keyboard navigation expectation. The group label rows are rendered
 * as aria-hidden siblings above their triggers, not as wrapper divs around them.
 */
export const SectionedTabStrip = ({ activeTab: _activeTab, sections }: SectionedTabStripProps) => (
  <TabsList className="h-auto w-full flex-wrap justify-start gap-0 bg-transparent p-0 mb-4">
    {sections.map((section, sectionIdx) => (
      <Fragment key={section.group}>
        {sectionIdx > 0 && <Separator orientation="vertical" className="mx-2 h-9 self-end" />}
        <div className="flex flex-col items-start mr-2">
          <p
            aria-hidden="true"
            className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1 px-1"
          >
            {section.group}
          </p>
          <div className="flex">
            {section.tabs.map((tab) => (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className="data-[state=active]:bg-card data-[state=active]:shadow-sm rounded-md px-3 py-1.5 text-sm font-medium"
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </div>
        </div>
      </Fragment>
    ))}
  </TabsList>
);
