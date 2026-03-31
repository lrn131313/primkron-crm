import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, ImageIcon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
} from '@/components/ui/carousel';
import type { Car } from '@/hooks/useCars';
import { supabase } from '@/integrations/supabase/client';

interface CarGalleryTabProps {
  car: Car;
}

export function CarGalleryTab({ car }: CarGalleryTabProps) {
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const [currentSlide, setCurrentSlide] = useState(0);

  // Fetch all images
  const { data: carImages } = useQuery({
    queryKey: ['car-images', car.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('car_images')
        .select('*')
        .eq('car_id', car.id)
        .order('is_primary', { ascending: false })
        .order('display_order', { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!car.id,
  });

  const images = carImages || [];
  const hasMultipleImages = images.length > 1;

  const onCarouselSelect = useCallback(() => {
    if (!carouselApi) return;
    setCurrentSlide(carouselApi.selectedScrollSnap());
  }, [carouselApi]);

  useEffect(() => {
    if (!carouselApi) return;
    onCarouselSelect();
    carouselApi.on('select', onCarouselSelect);
    return () => {
      carouselApi.off('select', onCarouselSelect);
    };
  }, [carouselApi, onCarouselSelect]);

  useEffect(() => {
    if (carouselApi) carouselApi.scrollTo(0, true);
  }, [carouselApi]);

  return (
    <Card className="max-w-2xl">
      <CardContent className="p-4">
        {images.length > 0 ? (
          <div className="flex flex-col gap-3">
            {/* Carousel main image */}
            <div className="relative">
              <Carousel setApi={setCarouselApi} opts={{ loop: true }}>
                <CarouselContent className="ml-0">
                  {images.map((img, idx) => (
                    <CarouselItem key={img.id} className="pl-0">
                      <div className="aspect-[16/10] rounded-lg overflow-hidden bg-muted">
                        <img
                          src={img.image_url}
                          alt={`${car.make} ${car.model} - ${idx + 1}`}
                          className="w-full h-full object-cover object-center"
                          loading="lazy"
                        />
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
              </Carousel>
              {hasMultipleImages && (
                <>
                  <button
                    className="absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/80 hover:bg-white text-gray-800 shadow-sm backdrop-blur-sm transition-colors flex items-center justify-center"
                    onClick={() => carouselApi?.scrollPrev()}
                    aria-label="Slide anterior"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/80 hover:bg-white text-gray-800 shadow-sm backdrop-blur-sm transition-colors flex items-center justify-center"
                    onClick={() => carouselApi?.scrollNext()}
                    aria-label="Slide urmator"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <div className="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded-md">
                    {currentSlide + 1} / {images.length}
                  </div>
                </>
              )}
            </div>
            {/* Thumbnails */}
            {hasMultipleImages && (
              <div className="flex gap-2 overflow-x-auto scrollbar-none py-1 px-1">
                {images.map((img, idx) => (
                  <button
                    key={img.id}
                    onClick={() => carouselApi?.scrollTo(idx)}
                    className={`shrink-0 w-20 h-14 rounded-lg overflow-hidden transition-all ${
                      idx === currentSlide
                        ? 'ring-2 ring-primary ring-offset-2 opacity-100'
                        : 'opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img.image_url}
                      alt={`Thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : car.primary_image_url ? (
          <div className="max-w-2xl mx-auto aspect-[16/10] rounded-lg overflow-hidden bg-muted">
            <img
              src={car.primary_image_url}
              alt={`${car.make} ${car.model}`}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <ImageIcon className="h-12 w-12 mb-2" />
            <p className="text-sm">Nicio imagine disponibila.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
