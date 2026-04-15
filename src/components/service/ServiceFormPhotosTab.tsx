import { Camera } from 'lucide-react';

import { ServicePhotoUpload } from '@/components/service/ServicePhotoUpload';
import {
  useServiceFormInstance,
  useServiceFormUi,
} from '@/features/service-form/context/ServiceFormContext';

export function ServiceFormPhotosTab() {
  const { order } = useServiceFormInstance();
  const { pendingPhotos, setPendingPhotos } = useServiceFormUi();

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <Camera className="h-4 w-4 text-primary" />
          Fotografii
        </h3>
      </div>
      <ServicePhotoUpload
        serviceOrderId={order?.id || null}
        pendingPhotos={pendingPhotos}
        onPendingChange={setPendingPhotos}
      />
    </div>
  );
}
