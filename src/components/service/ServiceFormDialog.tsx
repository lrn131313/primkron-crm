import type { ServiceOrderInsert, ServiceOrderWithRelations } from '@/hooks/useServiceOrders';
import type { PendingPhoto } from '@/components/service/ServicePhotoUpload';
import { ServiceFormContent } from '@/components/service/ServiceFormContent';
import { ServiceFormShell } from '@/components/service/ServiceFormShell';
import { useServiceForm } from '@/hooks/useServiceForm';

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
    <ServiceFormShell
      order={order}
      activeTab={form.activeTab}
      isSubmitting={isSubmitting}
      canSubmit={form.canSubmit}
      mode={mode}
      open={open}
      onOpenChange={onOpenChange}
      onClose={form.handleCloseAttempt}
      onContinue={form.handleContinue}
      onBack={form.handleBack}
      onSubmit={form.onFormSubmit}
      showCloseConfirm={form.showCloseConfirm}
      setShowCloseConfirm={form.setShowCloseConfirm}
      onConfirmClose={form.confirmClose}
    >
      <ServiceFormContent form={form} />
    </ServiceFormShell>
  );
}
