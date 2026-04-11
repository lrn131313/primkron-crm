import { createContext, type ReactNode, useContext } from 'react';

/**
 * A customer-feature-scoped callback for "open the customer with this
 * id". Pages use router navigation; the dialog host uses window.open
 * into a new tab so the current form stays live. This lives in its
 * own context so the form-state context (`CustomerFormContext`) stays
 * focused on form state — navigation is a page concern.
 */
type NavigateToCustomer = (customerId: string) => void;

const NavigateToCustomerContext = createContext<NavigateToCustomer | null>(null);

export function NavigateToCustomerProvider({
  value,
  children,
}: {
  value: NavigateToCustomer;
  children: ReactNode;
}) {
  return (
    <NavigateToCustomerContext.Provider value={value}>
      {children}
    </NavigateToCustomerContext.Provider>
  );
}

export function useNavigateToCustomer(): NavigateToCustomer {
  const ctx = useContext(NavigateToCustomerContext);
  if (!ctx) {
    throw new Error(
      'useNavigateToCustomer must be used inside <NavigateToCustomerProvider>'
    );
  }
  return ctx;
}
