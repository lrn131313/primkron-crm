import { Car as CarIcon, GitCompareArrows, Loader2, Mail, Phone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CompareTable } from '@/components/compare/CompareTable';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import type { Car } from '@/hooks/useCars';
import { supabase } from '@/integrations/supabase/client';

type SharedCar = Car & { images?: string[] };

interface SharedComparisonPayload {
  cars: SharedCar[];
  dealership: {
    name: string;
    phone: string | null;
    email: string | null;
  };
  agent: { full_name: string } | null;
  expires_at: string | null;
  label: string | null;
}

function CarGallery({ car }: { car: SharedCar }) {
  const images = car.images?.length
    ? car.images
    : car.primary_image_url
      ? [car.primary_image_url]
      : [];

  if (images.length === 0) {
    return (
      <div className="flex h-64 w-full items-center justify-center rounded-lg border border-gray-200 bg-gray-100">
        <CarIcon className="h-12 w-12 text-gray-300" />
      </div>
    );
  }

  if (images.length === 1) {
    return (
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-gray-100">
        <img
          src={images[0]}
          alt={`${car.make} ${car.model}`}
          className="h-64 w-full object-cover"
        />
      </div>
    );
  }

  return (
    <Carousel opts={{ loop: true }} className="w-full">
      <CarouselContent>
        {images.map((url, idx) => (
          <CarouselItem key={url}>
            <div className="overflow-hidden rounded-lg border border-gray-200 bg-gray-100">
              <img
                src={url}
                alt={`${car.make} ${car.model} — ${idx + 1}`}
                className="h-64 w-full object-cover"
              />
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious className="left-3" />
      <CarouselNext className="right-3" />
    </Carousel>
  );
}

export default function SharedComparePage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<SharedComparisonPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Public share route has no app shell — unlock the global body/html scroll lock
  // (index.css sets `overflow: hidden; height: 100%` on html/body/#root for the CRM layout).
  // html scrolls; body + #root must stay overflow:visible so wheel events chain
  // through to html. With overflow:auto on body + overscroll-behavior:none from
  // index.css, body becomes a "non-scrolling scroll container" and swallows wheel.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');
    const prev = {
      html: { overflow: html.style.overflow, height: html.style.height },
      body: {
        overflow: body.style.overflow,
        height: body.style.height,
        overscrollBehavior: body.style.overscrollBehavior,
      },
      root: { overflow: root?.style.overflow ?? '', height: root?.style.height ?? '' },
    };
    html.style.overflow = 'auto';
    html.style.height = 'auto';
    body.style.overflow = 'visible';
    body.style.height = 'auto';
    body.style.overscrollBehavior = 'auto';
    if (root) {
      root.style.overflow = 'visible';
      root.style.height = 'auto';
    }
    return () => {
      html.style.overflow = prev.html.overflow;
      html.style.height = prev.html.height;
      body.style.overflow = prev.body.overflow;
      body.style.height = prev.body.height;
      body.style.overscrollBehavior = prev.body.overscrollBehavior;
      if (root) {
        root.style.overflow = prev.root.overflow;
        root.style.height = prev.root.height;
      }
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    supabase.rpc('get_shared_comparison', { p_token: token }).then(({ data: result, error }) => {
      if (error || !result) {
        setNotFound(true);
      } else {
        setData(result as unknown as SharedComparisonPayload);
      }
      setLoading(false);
    });
  }, [token]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-[#FF4500]" />
          <p className="mt-3 text-gray-500">Se încarcă comparația...</p>
        </div>
      </div>
    );
  }

  if (notFound || !data || data.cars.length < 2) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="mx-4 max-w-md rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm">
          <GitCompareArrows className="mx-auto h-12 w-12 text-gray-300" />
          <h1 className="mt-4 text-xl font-bold text-gray-900">Link invalid sau expirat</h1>
          <p className="mt-2 text-sm text-gray-500">
            Acest link de comparație nu mai este disponibil. Contactează dealerul pentru un link
            actualizat.
          </p>
        </div>
      </div>
    );
  }

  const { cars, dealership, agent } = data;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:py-10">
        <header className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">{dealership.name}</h1>
              <p className="mt-1 text-sm text-gray-500">
                Comparație vehicule pregătită pentru tine
                {agent?.full_name ? ` de ${agent.full_name}` : ''}
              </p>
            </div>
            <div className="flex flex-col gap-1 text-sm sm:items-end">
              {dealership.phone && (
                <a
                  href={`tel:${dealership.phone}`}
                  className="inline-flex items-center gap-2 text-gray-700 hover:text-[#FF4500]"
                >
                  <Phone className="h-4 w-4" />
                  {dealership.phone}
                </a>
              )}
              {dealership.email && (
                <a
                  href={`mailto:${dealership.email}`}
                  className="inline-flex items-center gap-2 text-gray-700 hover:text-[#FF4500]"
                >
                  <Mail className="h-4 w-4" />
                  {dealership.email}
                </a>
              )}
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {cars.map((car) => (
            <div key={car.id} className="space-y-3">
              <div>
                <h2 className="text-base font-semibold text-gray-900 sm:text-lg">
                  {car.make} {car.model}
                </h2>
                <p className="text-sm text-gray-500">
                  {car.year} • {car.trim || 'Standard'}
                </p>
              </div>
              <CarGallery car={car} />
            </div>
          ))}
        </div>

        <CompareTable cars={cars} clientMode showOnlyDifferences={false} pageScroll />
      </div>
    </div>
  );
}
