import type { UseMutationResult } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type { PendingPhoto } from '@/components/service/ServicePhotoUpload';
import type { ServiceFormTabValue, ServiceFormValues } from '@/features/service-form/schema';
import type { ServiceNote } from '@/hooks/useServiceNotes';
import type { ServiceOrderWithRelations } from '@/hooks/useServiceOrders';

export interface ServiceCarOption {
  id: string;
  make: string;
  model: string;
  year: number | null;
  registration_number: string | null;
}

/**
 * "Instance" context — holds the RHF form instance plus immutable bits
 * tied to the form's lifecycle (order reference, submit handler, cars
 * list). These flip rarely so section/card components that only touch
 * form + order subscribe here and don't re-render when a popover or
 * pre-step flag changes.
 */
export interface ServiceFormInstanceValue {
  form: UseFormReturn<ServiceFormValues>;
  order: ServiceOrderWithRelations | null;
  isCarLocked: boolean;
  cars: ServiceCarOption[];
  currentUserId: string | null;
  laborSubtotal: number;
  partsSubtotal: number;
  itemFields: {
    fields: Array<ServiceFormValues['items'][number] & { _rhf_id: string }>;
    append: (value: ServiceFormValues['items'][number]) => void;
    remove: (index: number) => void;
  };
  partFields: {
    fields: Array<ServiceFormValues['parts'][number] & { _rhf_id: string }>;
    append: (value: ServiceFormValues['parts'][number]) => void;
    remove: (index: number) => void;
  };
  isSubmitting: boolean;
  canSubmit: boolean;
  onFormSubmit: (e?: React.BaseSyntheticEvent) => Promise<void>;
  // Notes (live mutations against service_notes)
  serviceNotes: ServiceNote[];
  notesLoading: boolean;
  addNote: UseMutationResult<unknown, Error, string, unknown>;
  updateNote: UseMutationResult<unknown, Error, { noteId: string; content: string }, unknown>;
  deleteNote: UseMutationResult<unknown, Error, string, unknown>;
}

/**
 * "UI" context — holds high-frequency UI state: active tab, pre-step,
 * popovers, note editor, pending-photo list, close confirm dialog.
 * Shell / Content and section components that touch these mix in the
 * instance context on top.
 */
export interface ServiceFormUiValue {
  // ── Pre-step (car select) ──
  preStep: 'select' | 'form';
  onCarSelectContinue: () => void;
  onRequestCarChange: () => void;

  // ── Tabs ──
  activeTab: ServiceFormTabValue;
  setActiveTab: (tab: ServiceFormTabValue) => void;
  handleTabChange: (tab: string) => void;
  handleContinue: () => void;
  handleBack: () => void;

  // ── Car search popover ──
  carSearchOpen: boolean;
  setCarSearchOpen: (open: boolean) => void;

  // ── Pending photos (optimistic, pre-save) ──
  pendingPhotos: PendingPhoto[];
  setPendingPhotos: (value: PendingPhoto[]) => void;

  // ── Note editor (form-scoped buffer) ──
  newNote: string;
  setNewNote: (value: string) => void;
  editingNoteId: string | null;
  setEditingNoteId: (value: string | null) => void;
  editingNoteContent: string;
  setEditingNoteContent: (value: string) => void;

  // ── Close confirmation ──
  showCloseConfirm: boolean;
  setShowCloseConfirm: (value: boolean) => void;
  handleCloseAttempt: () => void;
  confirmClose: () => void;
}

export type ServiceFormContextValue = ServiceFormInstanceValue & ServiceFormUiValue;

const ServiceFormInstanceContext = createContext<ServiceFormInstanceValue | null>(null);
const ServiceFormUiContext = createContext<ServiceFormUiValue | null>(null);

export function ServiceFormProvider({
  value,
  children,
}: {
  value: ServiceFormContextValue;
  children: ReactNode;
}) {
  const instanceValue = useMemo<ServiceFormInstanceValue>(
    () => ({
      form: value.form,
      order: value.order,
      isCarLocked: value.isCarLocked,
      cars: value.cars,
      currentUserId: value.currentUserId,
      laborSubtotal: value.laborSubtotal,
      partsSubtotal: value.partsSubtotal,
      itemFields: value.itemFields,
      partFields: value.partFields,
      isSubmitting: value.isSubmitting,
      canSubmit: value.canSubmit,
      onFormSubmit: value.onFormSubmit,
      serviceNotes: value.serviceNotes,
      notesLoading: value.notesLoading,
      addNote: value.addNote,
      updateNote: value.updateNote,
      deleteNote: value.deleteNote,
    }),
    [
      value.form,
      value.order,
      value.isCarLocked,
      value.cars,
      value.currentUserId,
      value.laborSubtotal,
      value.partsSubtotal,
      value.itemFields,
      value.partFields,
      value.isSubmitting,
      value.canSubmit,
      value.onFormSubmit,
      value.serviceNotes,
      value.notesLoading,
      value.addNote,
      value.updateNote,
      value.deleteNote,
    ]
  );

  const uiValue = useMemo<ServiceFormUiValue>(
    () => ({
      preStep: value.preStep,
      onCarSelectContinue: value.onCarSelectContinue,
      onRequestCarChange: value.onRequestCarChange,
      activeTab: value.activeTab,
      setActiveTab: value.setActiveTab,
      handleTabChange: value.handleTabChange,
      handleContinue: value.handleContinue,
      handleBack: value.handleBack,
      carSearchOpen: value.carSearchOpen,
      setCarSearchOpen: value.setCarSearchOpen,
      pendingPhotos: value.pendingPhotos,
      setPendingPhotos: value.setPendingPhotos,
      newNote: value.newNote,
      setNewNote: value.setNewNote,
      editingNoteId: value.editingNoteId,
      setEditingNoteId: value.setEditingNoteId,
      editingNoteContent: value.editingNoteContent,
      setEditingNoteContent: value.setEditingNoteContent,
      showCloseConfirm: value.showCloseConfirm,
      setShowCloseConfirm: value.setShowCloseConfirm,
      handleCloseAttempt: value.handleCloseAttempt,
      confirmClose: value.confirmClose,
    }),
    [
      value.preStep,
      value.onCarSelectContinue,
      value.onRequestCarChange,
      value.activeTab,
      value.setActiveTab,
      value.handleTabChange,
      value.handleContinue,
      value.handleBack,
      value.carSearchOpen,
      value.setCarSearchOpen,
      value.pendingPhotos,
      value.setPendingPhotos,
      value.newNote,
      value.setNewNote,
      value.editingNoteId,
      value.setEditingNoteId,
      value.editingNoteContent,
      value.setEditingNoteContent,
      value.showCloseConfirm,
      value.setShowCloseConfirm,
      value.handleCloseAttempt,
      value.confirmClose,
    ]
  );

  return (
    <ServiceFormInstanceContext.Provider value={instanceValue}>
      <ServiceFormUiContext.Provider value={uiValue}>{children}</ServiceFormUiContext.Provider>
    </ServiceFormInstanceContext.Provider>
  );
}

export function useServiceFormInstance(): ServiceFormInstanceValue {
  const ctx = useContext(ServiceFormInstanceContext);
  if (!ctx) {
    throw new Error('useServiceFormInstance must be used inside <ServiceFormProvider>');
  }
  return ctx;
}

export function useServiceFormUi(): ServiceFormUiValue {
  const ctx = useContext(ServiceFormUiContext);
  if (!ctx) {
    throw new Error('useServiceFormUi must be used inside <ServiceFormProvider>');
  }
  return ctx;
}
