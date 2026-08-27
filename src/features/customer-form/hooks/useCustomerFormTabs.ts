import { useEffect, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import { type CustomerFormData, TABS, type TabValue } from '@/features/customer-form/schema';
import type { Customer } from '@/hooks/useCustomers';

interface UseCustomerFormTabsParams {
  form: UseFormReturn<CustomerFormData>;
  customer: Customer | null;
  isEditMode?: boolean;
  defaultTab?: string;
  onTabChangeExternal?: (tab: string) => void;
}

/**
 * Tab FSM for the customer form. Owns the active-tab state, the
 * contact-tab validation gate, and URL-sync on mount. Exposes three
 * navigation handlers (change / continue / back) that the Shell wires
 * into its buttons.
 *
 * Initial-tab rule:
 * - No URL tab → 'contact'
 * - EDIT mode or customer already loaded → respect URL (DB drives data)
 * - ADD mode → force 'contact' to prevent validation bypass
 */
export function useCustomerFormTabs({
  form,
  customer,
  isEditMode,
  defaultTab,
  onTabChangeExternal,
}: UseCustomerFormTabsParams) {
  const getInitialTab = (): TabValue => {
    if (!defaultTab || !(TABS as readonly string[]).includes(defaultTab)) return 'contact';
    if (isEditMode || customer) return defaultTab as TabValue;
    return 'contact';
  };
  const [activeTab, setActiveTab] = useState<TabValue>(getInitialTab());

  // Sync URL tab on mount: set default tab if missing, or reset bypass on ADD
  useEffect(() => {
    if (!defaultTab) {
      onTabChangeExternal?.(activeTab);
    } else if (!isEditMode && !customer && defaultTab !== 'contact' && activeTab === 'contact') {
      onTabChangeExternal?.('contact');
    }
    /* Lista goală e dinadins: o singură potrivire a filei cu adresa, la
       deschidere. Repetată, ar muta omul de pe fila la care lucrează. */
  }, []);

  const validateContactTab = async (): Promise<boolean> => {
    const fields: (keyof CustomerFormData)[] = ['email', 'phone', 'city', 'county'];
    if (form.getValues('customer_type') === 'individual') {
      fields.push('first_name', 'last_name');
    } else {
      fields.push('company_name', 'cui');
    }
    return form.trigger(fields);
  };

  const handleTabChange = async (tab: string) => {
    const target = tab as TabValue;
    const targetIdx = TABS.indexOf(target);
    const currentIdx = TABS.indexOf(activeTab);

    if (targetIdx > currentIdx && currentIdx === 0) {
      if (!(await validateContactTab())) return;
    }
    setActiveTab(target);
    onTabChangeExternal?.(target);
  };

  const handleContinue = async () => {
    if (activeTab === 'contact') {
      if (await validateContactTab()) {
        setActiveTab('documente');
        onTabChangeExternal?.('documente');
      }
    } else if (activeTab === 'documente') {
      setActiveTab('marketing');
      onTabChangeExternal?.('marketing');
    }
  };

  const handleBack = () => {
    if (activeTab === 'documente') {
      setActiveTab('contact');
      onTabChangeExternal?.('contact');
    } else if (activeTab === 'marketing') {
      setActiveTab('documente');
      onTabChangeExternal?.('documente');
    }
  };

  return {
    activeTab,
    setActiveTab,
    validateContactTab,
    handleTabChange,
    handleContinue,
    handleBack,
  };
}
