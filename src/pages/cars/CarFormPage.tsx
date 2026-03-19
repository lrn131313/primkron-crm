import { useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { CarFormDialog } from '@/components/cars/CarFormDialog';
import type { Car } from '@/hooks/useCars';
import { useCars } from '@/hooks/useCars';

const CarFormPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || 'basic';
  const handleTabChange = (tab: string) => {
    setSearchParams(
      (prev) => {
        prev.set('tab', tab);
        return prev;
      },
      { replace: true }
    );
  };
  useEffect(() => {
    if (!searchParams.get('tab')) {
      setSearchParams(
        (prev) => {
          prev.set('tab', 'basic');
          return prev;
        },
        { replace: true }
      );
    }
    // Only on mount — setSearchParams is stable, searchParams check is intentional
  }, [searchParams, setSearchParams]);
  const isEditMode = !!id;

  const { cars, addCar, updateCar, isAdding, isUpdating } = useCars({});
  const existingCar: Car | null = isEditMode ? cars.find((c) => c.id === id) || null : null;

  const handleFormSubmit = async (data: any): Promise<string | null> => {
    try {
      const featuresArray = Array.isArray(data.features)
        ? data.features
        : data.features
          ? data.features
              .split(',')
              .map((f: string) => f.trim())
              .filter(Boolean)
          : null;

      const carData = {
        ...data,
        features: featuresArray,
        horsepower: data.horsepower ?? null,
        mileage: data.mileage ?? null,
        seats: data.seats ?? null,
        price_eur: data.price_eur ?? null,
        exchange_rate: data.exchange_rate ?? null,
        price_ron: data.price_ron ?? null,
        msrp: data.msrp ?? null,
        invoice_date: data.invoice_date || null,
        trim: data.trim || null,
        body_type: data.body_type || null,
        engine: data.engine || null,
        transmission: data.transmission || null,
        drivetrain: data.drivetrain || null,
        fuel_type: data.fuel_type || null,
        fuel_economy: data.fuel_economy || null,
        color_exterior: data.color_exterior || null,
        color_interior: data.color_interior || null,
        country_of_origin: data.country_of_origin || null,
        supplier: data.supplier || null,
        invoice_number: data.invoice_number || null,
        location_spot: data.location_spot || null,
        itp_expiry_date: data.itp_expiry_date || null,
        rca_expiry_date: data.rca_expiry_date || null,
        notes: data.notes || null,
        purchaser: data.purchaser || null,
        certificat_autenticitate_seria: data.certificat_autenticitate_seria || null,
        certificat_autenticitate_numar: data.certificat_autenticitate_numar || null,
        inspection_date: data.inspection_date || null,
        inspection_notes: data.inspection_notes || null,
        accident_details: data.accident_details || null,
        trade_in_value: data.trade_in_value ?? null,
        market_value_estimated: data.market_value_estimated ?? null,
        featured_until: data.featured_until || null,
      };

      const { total_cost: _omit, ...carDataClean } = carData;

      if (isEditMode) {
        if (!existingCar) {
          toast.error('Mașina nu a fost găsită. Reîncarcă pagina.');
          return null;
        }
        await updateCar({ id: existingCar.id, ...carDataClean });
        toast.success('Mașină actualizată cu succes!');
        // NOTE: navigation is handled by CarFormDialog after image upload completes
        return existingCar.id;
      } else {
        const newCar = await addCar(carDataClean);
        toast.success('Mașină adăugată cu succes!');
        // NOTE: navigation is handled by CarFormDialog after image upload completes
        return newCar?.id ?? null;
      }
    } catch (error: any) {
      let errorMessage = isEditMode
        ? 'Nu s-a putut actualiza mașina.'
        : 'Nu s-a putut adăuga mașina.';

      if (error?.code === '23505' || error?.message?.includes('duplicate key')) {
        if (error?.message?.includes('idx_cars_unique_vin') || error?.message?.includes('vin')) {
          errorMessage = 'Acest VIN există deja în inventar. Te rugăm să verifici.';
        } else if (
          error?.message?.includes('idx_cars_unique_stock') ||
          error?.message?.includes('stock_number')
        ) {
          errorMessage = 'Acest număr de stoc există deja. Te rugăm să folosești un alt număr.';
        } else {
          errorMessage = 'Această mașină există deja în inventar.';
        }
      }

      toast.error(errorMessage);
      return null;
    }
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <CarFormDialog
        open={true}
        onOpenChange={(open) => {
          if (!open) navigate(isEditMode && id ? `/cars/${id}` : '/cars');
        }}
        car={existingCar}
        onSubmit={handleFormSubmit}
        isSubmitting={isAdding || isUpdating}
        mode="page"
        defaultTab={defaultTab}
        onTabChange={handleTabChange}
      />
    </div>
  );
};

export default CarFormPage;
