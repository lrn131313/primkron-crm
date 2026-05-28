import {
  Camera,
  FileImage,
  FileSignature,
  FileText,
  HardDrive,
  Image as ImageIcon,
  type LucideIcon,
  Paperclip,
  Receipt,
  Wrench,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';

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

interface BucketRow {
  key: string;
  label: string;
  count: number;
  icon: LucideIcon;
  bucket: string;
}

export function StorageTab({ usage }: { usage: AdminDealerDetail['storage_usage'] }) {
  const rows: BucketRow[] = [
    {
      key: 'car_images',
      label: 'Imagini mașini',
      count: usage.car_images,
      icon: ImageIcon,
      bucket: 'car_images',
    },
    {
      key: 'car_documents',
      label: 'Documente mașini',
      count: usage.car_documents,
      icon: FileImage,
      bucket: 'car_documents',
    },
    {
      key: 'customer_documents',
      label: 'Documente clienți',
      count: usage.customer_documents,
      icon: FileText,
      bucket: 'customer-files',
    },
    {
      key: 'sale_documents',
      label: 'Documente vânzări',
      count: usage.sale_documents,
      icon: Receipt,
      bucket: 'sale-files',
    },
    {
      key: 'service_documents',
      label: 'Documente service',
      count: usage.service_documents,
      icon: Wrench,
      bucket: 'service-files',
    },
    {
      key: 'contract_attachments',
      label: 'Atașamente contracte',
      count: usage.contract_attachments,
      icon: FileSignature,
      bucket: 'contract-files',
    },
    {
      key: 'task_attachments',
      label: 'Atașamente sarcini',
      count: usage.task_attachments,
      icon: Paperclip,
      bucket: 'task-attachments',
    },
  ];

  const totalDocs = rows.reduce((sum, r) => sum + r.count, 0);

  // 1 GB soft hint — pure visual, no plan-based hard limit yet.
  const softLimit = GB;
  const usedPct = Math.min(100, Math.round((usage.bytes_used / softLimit) * 100));

  return (
    <Card>
      <CardContent className="pt-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <HardDrive className="h-4 w-4" aria-hidden="true" />
              Storage utilizat
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              <strong>{formatBytes(usage.bytes_used)}</strong> · {totalDocs.toLocaleString('ro-RO')}{' '}
              documente / imagini.
            </p>
          </div>
        </div>

        {/* Visual usage bar — soft 1GB reference, plan-based caps come later */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">vs. 1 GB referință vizuală</span>
            <span className="font-mono">{usedPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div className="h-full bg-blue-500 transition-all" style={{ width: `${usedPct}%` }} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t pt-3">
          {rows.map((r) => {
            const Icon = r.icon;
            const isEmpty = r.count === 0;
            return (
              <div
                key={r.key}
                className={`flex items-center justify-between rounded-md px-3 py-2 text-sm ${
                  isEmpty ? 'opacity-50' : 'bg-muted/30'
                }`}
              >
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {r.label}
                  <span className="text-[10px] font-mono text-muted-foreground/70">
                    ({r.bucket})
                  </span>
                </span>
                <span className="font-semibold tabular-nums">
                  {r.count.toLocaleString('ro-RO')}
                </span>
              </div>
            );
          })}
        </div>

        <div className="border-t pt-3 text-xs text-muted-foreground flex items-start gap-2">
          <Camera className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
          <p>
            Bytes calculat prin scanare <code>storage.objects</code> filtrate după prefix-ul
            dealership-ului ({'<dealership_id>/'}). Plafonul concret per plan vine în Slice
            sub-proiectul #2 (Stripe self-serve).
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
