import { ServiceFormContent } from '@/components/service/ServiceFormContent';
import { ServiceFormShell } from '@/components/service/ServiceFormShell';
import type { PendingPhoto } from '@/components/service/ServicePhotoUpload';
import { ServiceFormProvider } from '@/features/service-form/context/ServiceFormContext';
import { useServiceForm } from '@/hooks/useServiceForm';
import type { ServiceOrderInsert, ServiceOrderWithRelations } from '@/hooks/useServiceOrders';

interface ServiceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: ServiceOrderWithRelations | null;
  onSubmit: (data: ServiceOrderInsert & { pendingPhotos: PendingPhoto[] }) => Promise<void> | void;
  isSubmitting: boolean;
  mode?: 'dialog' | 'page';
  fixedCarId?: string;
  defaultTab?: string;
  onTabChangeExternal?: (tab: string) => void;
}

export function ServiceFormDialog({
  open,
  onOpenChange,
  order,
  onSubmit,
  isSubmitting,
  mode = 'dialog',
  fixedCarId,
  defaultTab,
  onTabChangeExternal,
}: ServiceFormDialogProps) {
  const form = useServiceForm({
    open,
    order,
    defaultTab,
    fixedCarId,
    onSubmit,
    onClose: () => onOpenChange(false),
    onTabChangeExternal,
  });

  return (
    <ServiceFormProvider value={{ ...form, isSubmitting }}>
      <ServiceFormShell mode={mode} open={open} onOpenChange={onOpenChange}>
        <ServiceFormContent />
      </ServiceFormShell>
    </ServiceFormProvider>
  );
}
