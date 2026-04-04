import { Camera } from 'lucide-react';

import type { PendingPhoto } from '@/components/service/ServicePhotoUpload';
import { ServicePhotoUpload } from '@/components/service/ServicePhotoUpload';
import { type ServiceOrderWithRelations } from '@/hooks/useServiceOrders';

interface ServiceFormPhotosTabProps {
  order: ServiceOrderWithRelations | null;
  pendingPhotos: PendingPhoto[];
  onPendingChange: (photos: PendingPhoto[]) => void;
}

export function ServiceFormPhotosTab({
  order,
  pendingPhotos,
  onPendingChange,
}: ServiceFormPhotosTabProps) {
  return (
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <Camera className="h-4 w-4 text-primary" />
        Fotografii
      </p>
      <ServicePhotoUpload
        serviceOrderId={order?.id || null}
        pendingPhotos={pendingPhotos}
        onPendingChange={onPendingChange}
      />
    </div>
  );
}
