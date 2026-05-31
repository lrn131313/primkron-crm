import {
  AlertTriangle,
  Camera,
  Car,
  FileSignature,
  FileText,
  HardDrive,
  Image as ImageIcon,
  type LucideIcon,
  Paperclip,
  PenLine,
  Receipt,
  Wrench,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';
import { sumDealerRecords } from './dealerRecords';

const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < KB) return `${bytes} B`;
  if (bytes < MB) return `${(bytes / KB).toFixed(1)} KB`;
  if (bytes < GB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${(bytes / GB).toFixed(2)} GB`;
}

/** RO label + icon per real storage bucket_id. Unknown buckets fall back to the
 *  raw id + a generic icon. */
const BUCKET_META: Record<string, { label: string; icon: LucideIcon }> = {
  car_images: { label: 'Imagini mașini', icon: ImageIcon },
  'customer-files': { label: 'Documente clienți', icon: FileText },
  'sale-files': { label: 'Documente vânzări', icon: Receipt },
  'service-files': { label: 'Documente service', icon: Wrench },
  'service-photos': { label: 'Poze service', icon: Camera },
  'incident-files': { label: 'Incidente service', icon: AlertTriangle },
  'contract-files': { label: 'Atașamente contracte', icon: FileSignature },
  contracts: { label: 'Contracte generate', icon: FileSignature },
  'task-attachments': { label: 'Atașamente sarcini', icon: Paperclip },
  'team-attachments': { label: 'Atașamente echipă', icon: Paperclip },
  'test-drive-documents': { label: 'Documente test drive', icon: Car },
  'efactura-xml': { label: 'e-Factura XML', icon: FileText },
  'email-attachments': { label: 'Atașamente email', icon: Paperclip },
  dealership_assets: { label: 'Branding / asset-uri', icon: ImageIcon },
  dealership_signatures: { label: 'Semnături', icon: PenLine },
  'template-uploads': { label: 'Template-uri documente', icon: FileText },
  'primkron-assets': { label: 'Asset-uri Primkron', icon: ImageIcon },
};

export function StorageTab({
  usage,
  modules,
  counts,
}: {
  usage: AdminDealerDetail['storage_usage'];
  modules: AdminDealerDetail['module_stats'];
  counts: AdminDealerDetail['counts'];
}) {
  const buckets = usage.buckets ?? [];
  const totalFiles = buckets.reduce((sum, b) => sum + b.count, 0);
  const totalRecords = sumDealerRecords(modules, counts);

  // 1 GB soft hint — pure visual, no plan-based hard limit yet.
  const softLimit = GB;
  const usedPct = Math.min(100, Math.round((usage.bytes_used / softLimit) * 100));

  return (
    <Card>
      <CardContent className="pt-5 space-y-4">
        <div className="flex items-start justify-between gap-3 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-primary" aria-hidden="true" />
            Storage utilizat
          </h3>
          <p className="text-xs text-muted-foreground">
            <strong>{formatBytes(usage.bytes_used)}</strong> · {totalFiles.toLocaleString('ro-RO')}{' '}
            fișiere · {totalRecords.toLocaleString('ro-RO')} înregistrări
          </p>
        </div>

        {/* Visual usage bar — soft 1GB reference, plan-based caps come later */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">vs. 1 GB referință vizuală</span>
            <span className="font-semibold tabular-nums">{usedPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-blue-500 transition-all" style={{ width: `${usedPct}%` }} />
          </div>
        </div>

        {buckets.length === 0 ? (
          <p className="border-t pt-4 text-sm text-muted-foreground">
            Niciun fișier stocat pentru acest dealer.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t pt-3">
            {buckets.map((b) => {
              const meta = BUCKET_META[b.bucket];
              const Icon = meta?.icon ?? HardDrive;
              return (
                <div
                  key={b.bucket}
                  className="flex items-center justify-between gap-2 rounded-md bg-muted/30 px-3 py-2 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{meta?.label ?? b.bucket}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="font-semibold tabular-nums">{formatBytes(b.bytes)}</span>
                    <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">
                      ({b.count.toLocaleString('ro-RO')})
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
