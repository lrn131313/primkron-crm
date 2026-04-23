import type { UseMutationResult } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type { CarFormValues, TabValue } from '@/hooks/useCarForm';
import type { CarImage, PendingImage } from '@/hooks/useCarImages';
import type { CarNote } from '@/hooks/useCarNotes';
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

export interface CarFormNotesState {
  carNotes: CarNote[];
  notesLoading: boolean;
  newNote: string;
  setNewNote: (s: string) => void;
  editingNoteId: string | null;
  setEditingNoteId: (id: string | null) => void;
  editingNoteContent: string;
  setEditingNoteContent: (s: string) => void;
  addNote: UseMutationResult<CarNote, Error, string, unknown>;
  updateNote: UseMutationResult<void, Error, { noteId: string; content: string }, unknown>;
  deleteNote: UseMutationResult<void, Error, string, unknown>;
}

/**
 * "Instance" context — lifecycle-stable bits (form ref, car, flags).
 * Section components that only touch these don't re-render when the
 * user flips tabs, opens a popover, or types into another field.
 */
export interface CarFormInstanceValue {
  form: UseFormReturn<CarFormValues>;
  car: Car | null;
  isEditMode: boolean;
  isSubmitting: boolean;
}

/**
 * "UI" context — high-frequency UI + transient state: tab nav,
 * price/equipment visibility, stock-generator, images, notes.
 */
export interface CarFormUiValue {
  // Tab nav
  activeTab: TabValue;
  handleTabChange: (tab: string) => void;
  goToNextTab: () => void;
  goToPrevTab: () => void;
  // Price
  visibleOtherCosts: number;
  setVisibleOtherCosts: (n: number) => void;
  // Equipment
  selectedEquipment: string[];
  setSelectedEquipment: (e: string[]) => void;
  customFeaturesText: string;
  setCustomFeaturesText: (t: string) => void;
  // Stock generation (ADD only)
  generateStock?: { mutateAsync: () => Promise<string>; isPending: boolean };
  // Images
  imageProps: CarFormImageProps;
  // Notes (edit mode only)
  notesState: CarFormNotesState | null;
}

export type CarFormContextValue = CarFormInstanceValue & CarFormUiValue;

const CarFormInstanceContext = createContext<CarFormInstanceValue | null>(null);
const CarFormUiContext = createContext<CarFormUiValue | null>(null);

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

  const uiValue = useMemo<CarFormUiValue>(
    () => ({
      activeTab: value.activeTab,
      handleTabChange: value.handleTabChange,
      goToNextTab: value.goToNextTab,
      goToPrevTab: value.goToPrevTab,
      visibleOtherCosts: value.visibleOtherCosts,
      setVisibleOtherCosts: value.setVisibleOtherCosts,
      selectedEquipment: value.selectedEquipment,
      setSelectedEquipment: value.setSelectedEquipment,
      customFeaturesText: value.customFeaturesText,
      setCustomFeaturesText: value.setCustomFeaturesText,
      generateStock: value.generateStock,
      imageProps: value.imageProps,
      notesState: value.notesState,
    }),
    [
      value.activeTab,
      value.handleTabChange,
      value.goToNextTab,
      value.goToPrevTab,
      value.visibleOtherCosts,
      value.setVisibleOtherCosts,
      value.selectedEquipment,
      value.setSelectedEquipment,
      value.customFeaturesText,
      value.setCustomFeaturesText,
      value.generateStock,
      value.imageProps,
      value.notesState,
    ]
  );

  return (
    <CarFormInstanceContext.Provider value={instanceValue}>
      <CarFormUiContext.Provider value={uiValue}>{children}</CarFormUiContext.Provider>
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

export function useCarFormUi(): CarFormUiValue {
  const ctx = useContext(CarFormUiContext);
  if (!ctx) {
    throw new Error('useCarFormUi must be used inside <CarFormProvider>');
  }
  return ctx;
}
