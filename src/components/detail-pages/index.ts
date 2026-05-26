// src/components/detail-pages/index.ts

export { ActivityFeed, type ActivityFeedEntry } from './ActivityFeed';
export {
  DetailPageHeader,
  type DetailPageHeaderProps,
  type HeaderAction,
  type StatusOption,
} from './DetailPageHeader';
export { DetailPageKPIs, type KPICardConfig, kpiColors } from './DetailPageKPIs';
export { DetailPageLayout, type DetailPageTab } from './DetailPageLayout';
export {
  DetailPageDesktopSidebar,
  DetailPageMobileNav,
  DetailPageSidebar,
  type DetailPageSidebarProps,
  type SidebarItem,
  type SidebarSection,
} from './DetailPageSidebar';
export { useDetailPageTabs } from './useDetailPageTabs';
