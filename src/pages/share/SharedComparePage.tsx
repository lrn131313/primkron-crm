import { GitCompareArrows, Loader2, Mail, Phone } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CompareTable } from '@/components/compare/CompareTable';
import type { Car } from '@/hooks/useCars';
import { supabase } from '@/integrations/supabase/client';

interface SharedComparisonPayload {
  cars: Car[];
  dealership: {
    name: string;
    phone: string | null;
    email: string | null;
  };
  expires_at: string | null;
  label: string | null;
}

export default function SharedComparePage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<SharedComparisonPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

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

  const { cars, dealership } = data;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10">
        <header className="mb-6 rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">{dealership.name}</h1>
              <p className="mt-1 text-sm text-gray-500">
                Comparație vehicule pregătită pentru tine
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

        <CompareTable cars={cars} clientMode showOnlyDifferences={false} />
      </div>
    </div>
  );
}
