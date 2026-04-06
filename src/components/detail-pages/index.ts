// src/components/detail-pages/index.ts
export { DetailPageLayout, type DetailPageTab } from './DetailPageLayout';
export {
  DetailPageHeader,
  type DetailPageHeaderProps,
  type StatusOption,
  type HeaderAction,
} from './DetailPageHeader';
export {
  DetailPageSidebar,
  DetailPageDesktopSidebar,
  DetailPageMobileNav,
  type DetailPageSidebarProps,
  type SidebarSection,
  type SidebarItem,
} from './DetailPageSidebar';
export { DetailPageKPIs, kpiColors, type KPICardConfig } from './DetailPageKPIs';
export { useDetailPageTabs } from './useDetailPageTabs';
export { ActivityFeed, type ActivityFeedEntry } from './ActivityFeed';
