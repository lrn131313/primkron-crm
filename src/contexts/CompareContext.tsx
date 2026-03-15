import type React from 'react';
import { createContext, useCallback, useContext, useState } from 'react';

interface CompareContextType {
  selectedCarIds: string[];
  addCar: (carId: string) => boolean;
  removeCar: (carId: string) => void;
  clearAll: () => void;
  isSelected: (carId: string) => boolean;
  canAddMore: boolean;
}

const CompareContext = createContext<CompareContextType | undefined>(undefined);

const MAX_COMPARE_CARS = 4;

export function CompareProvider({ children }: { children: React.ReactNode }) {
  const [selectedCarIds, setSelectedCarIds] = useState<string[]>([]);

  const addCar = useCallback(
    (carId: string): boolean => {
      if (selectedCarIds.length >= MAX_COMPARE_CARS) return false;
      if (selectedCarIds.includes(carId)) return false;

      setSelectedCarIds((prev) => [...prev, carId]);
      return true;
    },
    [selectedCarIds]
  );

  const removeCar = useCallback((carId: string) => {
    setSelectedCarIds((prev) => prev.filter((id) => id !== carId));
  }, []);

  const clearAll = useCallback(() => {
    setSelectedCarIds([]);
  }, []);

  const isSelected = useCallback(
    (carId: string) => selectedCarIds.includes(carId),
    [selectedCarIds]
  );

  const canAddMore = selectedCarIds.length < MAX_COMPARE_CARS;

  return (
    <CompareContext.Provider
      value={{
        selectedCarIds,
        addCar,
        removeCar,
        clearAll,
        isSelected,
        canAddMore,
      }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare() {
  const context = useContext(CompareContext);
  if (context === undefined) {
    throw new Error('useCompare must be used within a CompareProvider');
  }
  return context;
}
