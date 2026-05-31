import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';

/**
 * Total DB records ("intrări date") a dealer has created — its data footprint.
 * Single source of truth for both the ModulesTab "Înregistrări per modul" total
 * and the StorageTab data-records stat. Deliberately EXCLUDES
 * `module_stats.features_enabled` (a config count, not a data entry).
 */
export function sumDealerRecords(
  modules: AdminDealerDetail['module_stats'],
  counts: AdminDealerDetail['counts']
): number {
  return (
    counts.cars +
    counts.customers +
    counts.sales +
    modules.leads +
    modules.test_drives +
    modules.contracts +
    modules.invoices +
    modules.tasks +
    modules.service_orders +
    modules.notifications
  );
}
