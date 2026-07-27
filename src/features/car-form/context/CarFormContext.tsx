// Deliberate divergence from CustomerFormContext (which uses a single Ui
// context with ~30 coupled fields). Two reasons:
//
// 1. Data coupling. Car form UI state is orthogonal — Equipment edits
//    don't touch Pricing, Images don't touch TabNav — so we split into
//    5 micro-slices. Typing in one slice only re-renders tabs subscribed
//    to that slice. Customer's ~30 fields, by contrast, are all coupled
//    to the tab/dialog lifecycle (CUI lookup, close confirm, duplicate
//    detection fire together), so a single Ui slice is right there.
//
// 2. Provider positioning. CustomerFormShell renders INSIDE the provider
//    and reads handleContinue/handleBack from context. CarFormShell
//    renders OUTSIDE the provider (it wraps the Form + Provider) and
//    receives goToNextTab/goToPrevTab as props from the page hook
//    directly. That's why nav functions live in Customer's Ui context
//    but not in Car's TabNav context — the Shell can't see them here.
//
// Don't collapse these to match — the shape follows consumer coupling
// and tree position, not stylistic parity.
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type { CarFormValues, TabValue } from '@/hooks/useCarForm';
import type { CarImage, PendingImage } from '@/hooks/useCarImages';
import type { Car } from '@/hooks/useCars';

export interface CarFormImageProps {
  existingImages: CarImage[];
  pendingImages: PendingImage[];
  onAddFiles: (files: File[]) => void;
  onRemovePending: (id: string) => void;
  onSetPrimaryPending: (id: string) => void;
  onDeleteExisting: (image: CarImage) => Promise<void>;
  onSetPrimaryExisting: (imageId: string) => Promise<void>;
  isUploading: boolean;
  isDeleting: boolean;
  disabled: boolean;
}

// "Instance" — lifecycle-stable bits (form ref, car, flags). Tabs that only
// read from here don't re-render on tab switches or UI-state edits.
export interface CarFormInstanceValue {
  form: UseFormReturn<CarFormValues>;
  car: Car | null;
  isEditMode: boolean;
  isSubmitting: boolean;
}

// UI slices — each tab subscribes to the smallest slice it needs, so edits
// in one slice (e.g. typing in Equipment custom-features) don't force an
// Images re-render. The split mirrors the actual consumer shape.
export interface CarFormTabNavValue {
  activeTab: TabValue;
  handleTabChange: (tab: string) => void;
}

export interface CarFormStockValue {
  // ADD mode only — undefined in edit mode.
  generateStock?: { mutateAsync: () => Promise<string>; isPending: boolean };
}

export interface CarFormPricingValue {
  visibleOtherCosts: number;
  setVisibleOtherCosts: (n: number) => void;
}

/**
 * Fila „Dotări și acte" — două liste independente, aceeași formă (bife dintr-un
 * catalog + text liber separat prin virgulă). Stau în aceeași felie de context
 * fiindcă se randează în aceeași filă și se schimbă împreună; despărțite ar
 * însemna un al doilea provider fără niciun consumator în plus.
 */
export interface CarFormEquipmentValue {
  selectedEquipment: string[];
  setSelectedEquipment: (e: string[]) => void;
  customFeaturesText: string;
  setCustomFeaturesText: (t: string) => void;
  selectedDocuments: string[];
  setSelectedDocuments: (d: string[]) => void;
  customDocumentsText: string;
  setCustomDocumentsText: (t: string) => void;
}

export interface CarFormImagesValue {
  imageProps: CarFormImageProps;
}

export type CarFormContextValue = CarFormInstanceValue &
  CarFormTabNavValue &
  CarFormStockValue &
  CarFormPricingValue &
  CarFormEquipmentValue &
  CarFormImagesValue;

const CarFormInstanceContext = createContext<CarFormInstanceValue | null>(null);
const CarFormTabNavContext = createContext<CarFormTabNavValue | null>(null);
const CarFormStockContext = createContext<CarFormStockValue | null>(null);
const CarFormPricingContext = createContext<CarFormPricingValue | null>(null);
const CarFormEquipmentContext = createContext<CarFormEquipmentValue | null>(null);
const CarFormImagesContext = createContext<CarFormImagesValue | null>(null);

export function CarFormProvider({
  value,
  children,
}: {
  value: CarFormContextValue;
  children: ReactNode;
}) {
  const instanceValue = useMemo<CarFormInstanceValue>(
    () => ({
      form: value.form,
      car: value.car,
      isEditMode: value.isEditMode,
      isSubmitting: value.isSubmitting,
    }),
    [value.form, value.car, value.isEditMode, value.isSubmitting]
  );

  const tabNavValue = useMemo<CarFormTabNavValue>(
    () => ({
      activeTab: value.activeTab,
      handleTabChange: value.handleTabChange,
    }),
    [value.activeTab, value.handleTabChange]
  );

  const stockValue = useMemo<CarFormStockValue>(
    () => ({ generateStock: value.generateStock }),
    [value.generateStock]
  );

  const pricingValue = useMemo<CarFormPricingValue>(
    () => ({
      visibleOtherCosts: value.visibleOtherCosts,
      setVisibleOtherCosts: value.setVisibleOtherCosts,
    }),
    [value.visibleOtherCosts, value.setVisibleOtherCosts]
  );

  const equipmentValue = useMemo<CarFormEquipmentValue>(
    () => ({
      selectedEquipment: value.selectedEquipment,
      setSelectedEquipment: value.setSelectedEquipment,
      customFeaturesText: value.customFeaturesText,
      setCustomFeaturesText: value.setCustomFeaturesText,
      selectedDocuments: value.selectedDocuments,
      setSelectedDocuments: value.setSelectedDocuments,
      customDocumentsText: value.customDocumentsText,
      setCustomDocumentsText: value.setCustomDocumentsText,
    }),
    [
      value.selectedEquipment,
      value.setSelectedEquipment,
      value.customFeaturesText,
      value.setCustomFeaturesText,
      value.selectedDocuments,
      value.setSelectedDocuments,
      value.customDocumentsText,
      value.setCustomDocumentsText,
    ]
  );

  const imagesValue = useMemo<CarFormImagesValue>(
    () => ({ imageProps: value.imageProps }),
    [value.imageProps]
  );

  return (
    <CarFormInstanceContext.Provider value={instanceValue}>
      <CarFormTabNavContext.Provider value={tabNavValue}>
        <CarFormStockContext.Provider value={stockValue}>
          <CarFormPricingContext.Provider value={pricingValue}>
            <CarFormEquipmentContext.Provider value={equipmentValue}>
              <CarFormImagesContext.Provider value={imagesValue}>
                {children}
              </CarFormImagesContext.Provider>
            </CarFormEquipmentContext.Provider>
          </CarFormPricingContext.Provider>
        </CarFormStockContext.Provider>
      </CarFormTabNavContext.Provider>
    </CarFormInstanceContext.Provider>
  );
}

export function useCarFormInstance(): CarFormInstanceValue {
  const ctx = useContext(CarFormInstanceContext);
  if (!ctx) {
    throw new Error('useCarFormInstance must be used inside <CarFormProvider>');
  }
  return ctx;
}

export function useCarFormTabNav(): CarFormTabNavValue {
  const ctx = useContext(CarFormTabNavContext);
  if (!ctx) {
    throw new Error('useCarFormTabNav must be used inside <CarFormProvider>');
  }
  return ctx;
}

export function useCarFormStock(): CarFormStockValue {
  const ctx = useContext(CarFormStockContext);
  if (!ctx) {
    throw new Error('useCarFormStock must be used inside <CarFormProvider>');
  }
  return ctx;
}

export function useCarFormPricing(): CarFormPricingValue {
  const ctx = useContext(CarFormPricingContext);
  if (!ctx) {
    throw new Error('useCarFormPricing must be used inside <CarFormProvider>');
  }
  return ctx;
}

export function useCarFormEquipment(): CarFormEquipmentValue {
  const ctx = useContext(CarFormEquipmentContext);
  if (!ctx) {
    throw new Error('useCarFormEquipment must be used inside <CarFormProvider>');
  }
  return ctx;
}

export function useCarFormImages(): CarFormImagesValue {
  const ctx = useContext(CarFormImagesContext);
  if (!ctx) {
    throw new Error('useCarFormImages must be used inside <CarFormProvider>');
  }
  return ctx;
}
