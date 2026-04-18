import { useMemo, useState } from 'react';
import carImagePlaceholder from '@/assets/placeholders/car-image-placeholder.svg';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useCarImages } from '@/hooks/useCarImages';
import type { Car } from '@/hooks/useCars';

interface CarImageCardProps {
  car: Car;
}

/**
 * Info-tab card: hero image + thumbnail row + lightbox preview.
 *
 * Uses `useCarImages` (carries the abortSignal + normalized queryKey from
 * Slice 1) instead of a second inline query — the old version duplicated
 * the `['car-images', carId]` cache by accident.
 */
export function CarImageCard({ car }: CarImageCardProps) {
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const { existingImages } = useCarImages({
    carId: car.id,
    dealershipId: car.dealership_id,
  });

  // Primary first, then by display_order. The hook sorts by display_order only,
  // so we re-order here to keep the legacy hero selection stable.
  const images = useMemo(
    () =>
      [...existingImages].sort((a, b) => {
        if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
        return (a.display_order ?? 0) - (b.display_order ?? 0);
      }),
    [existingImages]
  );

  const heroImage = images[0]?.image_url || car.primary_image_url;
  const thumbnailImages = images.slice(0, 5);
  const overflowCount = images.length > 5 ? images.length - 5 : 0;

  return (
    <>
      <div className="rounded-xl border border-border bg-card p-5">
        {heroImage ? (
          <>
            {/* biome-ignore lint/a11y/useKeyWithClickEvents: image click */}
            <img
              src={heroImage}
              alt={`${car.make} ${car.model}`}
              className="w-full max-w-[280px] aspect-square object-cover rounded-lg cursor-pointer hover:opacity-90 transition-opacity"
              onClick={() => setLightboxImage(heroImage)}
            />
            {images.length > 1 && (
              <div className="flex items-center gap-2 mt-3">
                {thumbnailImages.map((img) => (
                  // biome-ignore lint/a11y/useKeyWithClickEvents: thumbnail click
                  <img
                    key={img.id}
                    src={img.image_url}
                    alt=""
                    className="h-16 w-16 rounded-md object-cover border border-border cursor-pointer hover:opacity-80 transition-opacity"
                    onClick={() => setLightboxImage(img.image_url)}
                  />
                ))}
                {overflowCount > 0 && (
                  <div className="h-16 w-16 rounded-md border border-border bg-muted flex items-center justify-center">
                    <span className="text-sm font-medium text-muted-foreground">
                      +{overflowCount}
                    </span>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="w-full max-w-[280px] rounded-lg border border-border/60 bg-slate-50 overflow-hidden">
            <img
              src={carImagePlaceholder}
              alt="Placeholder imagine mașină"
              className="block w-full aspect-square object-cover"
            />
          </div>
        )}
      </div>

      {/* Lightbox */}
      <Dialog open={!!lightboxImage} onOpenChange={() => setLightboxImage(null)}>
        <DialogContent className="max-w-3xl p-0 bg-transparent border-none shadow-none [&>button]:text-white [&>button]:bg-black/50 [&>button]:rounded-full [&>button]:h-8 [&>button]:w-8">
          <DialogTitle className="sr-only">
            {car.make} {car.model}
          </DialogTitle>
          <DialogDescription className="sr-only">Imagine mașină mărită</DialogDescription>
          {lightboxImage && (
            <img
              src={lightboxImage}
              alt={`${car.make} ${car.model}`}
              className="w-full rounded-lg"
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
