import { ImageGalleryUploader } from '@/components/cars/ImageGalleryUploader';
import { TabsContent } from '@/components/ui/tabs';
import { useCarFormImages } from '@/features/car-form/context/CarFormContext';

export function ImagesTab() {
  const { imageProps } = useCarFormImages();

  return (
    <TabsContent value="imagini" className="flex flex-col gap-5 mt-0 data-[state=inactive]:hidden">
      <ImageGalleryUploader
        existingImages={imageProps.existingImages}
        pendingImages={imageProps.pendingImages}
        onAddFiles={imageProps.onAddFiles}
        onRemovePending={imageProps.onRemovePending}
        onSetPrimaryPending={imageProps.onSetPrimaryPending}
        onDeleteExisting={imageProps.onDeleteExisting}
        onSetPrimaryExisting={imageProps.onSetPrimaryExisting}
        isUploading={imageProps.isUploading}
        isDeleting={imageProps.isDeleting}
        disabled={imageProps.disabled}
      />
    </TabsContent>
  );
}
