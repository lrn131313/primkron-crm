import { createContext, type ReactNode, useContext } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import type { DocumentFormData, TabValue } from '@/features/document-form/schema';
import type { Contract } from '@/hooks/useContracts';

// ── Stable across UI state changes (form instance + submit) ──
export interface DocumentFormInstanceValue {
  form: UseFormReturn<DocumentFormData>;
  contract: Contract | null;
  isSubmitting: boolean;
  handleFormSubmit: (data: DocumentFormData) => Promise<void>;
}

const DocumentFormInstanceContext = createContext<DocumentFormInstanceValue | null>(null);

// ── High-frequency UI state (tabs, dialogs) ──
export interface DocumentFormUiValue {
  activeTab: TabValue;
  setActiveTab: (tab: TabValue) => void;
  handleTabChange: (tab: string) => Promise<void>;
  handleContinue: () => Promise<void>;
  handleBack: () => void;
  handleClose: () => void;
  showCloseConfirm: boolean;
  setShowCloseConfirm: (open: boolean) => void;
  confirmClose: () => void;
}

const DocumentFormUiContext = createContext<DocumentFormUiValue | null>(null);

// ── Provider value (combined, split inside the provider) ──
export type DocumentFormContextValue = DocumentFormInstanceValue & DocumentFormUiValue;

interface DocumentFormProviderProps {
  value: DocumentFormContextValue;
  children: ReactNode;
}

export function DocumentFormProvider({ value, children }: DocumentFormProviderProps) {
  const instanceValue: DocumentFormInstanceValue = {
    form: value.form,
    contract: value.contract,
    isSubmitting: value.isSubmitting,
    handleFormSubmit: value.handleFormSubmit,
  };
  const uiValue: DocumentFormUiValue = {
    activeTab: value.activeTab,
    setActiveTab: value.setActiveTab,
    handleTabChange: value.handleTabChange,
    handleContinue: value.handleContinue,
    handleBack: value.handleBack,
    handleClose: value.handleClose,
    showCloseConfirm: value.showCloseConfirm,
    setShowCloseConfirm: value.setShowCloseConfirm,
    confirmClose: value.confirmClose,
  };

  return (
    <DocumentFormInstanceContext.Provider value={instanceValue}>
      <DocumentFormUiContext.Provider value={uiValue}>{children}</DocumentFormUiContext.Provider>
    </DocumentFormInstanceContext.Provider>
  );
}

export function useDocumentFormInstance(): DocumentFormInstanceValue {
  const ctx = useContext(DocumentFormInstanceContext);
  if (!ctx) throw new Error('useDocumentFormInstance must be used inside <DocumentFormProvider>');
  return ctx;
}

export function useDocumentFormUi(): DocumentFormUiValue {
  const ctx = useContext(DocumentFormUiContext);
  if (!ctx) throw new Error('useDocumentFormUi must be used inside <DocumentFormProvider>');
  return ctx;
}
