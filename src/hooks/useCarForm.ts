import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import {
  DEFAULT_CAR_DOCUMENTS,
  mergeCarDocuments,
  parseCarDocuments,
} from '@/constants/carDocuments';
import { mergeFeatures, parseFeatures } from '@/constants/carEquipment';
import { carToFormValues } from '@/features/car-form/mappers/carToFormValues';
import { EMPTY_CAR_FORM_VALUES } from '@/features/car-form/mappers/emptyValues';
import {
  type CarFormValues,
  carFormSchema,
  getTabWithFirstError,
  TABS,
  type TabValue,
} from '@/features/car-form/schema';
import { useAuth } from '@/hooks/useAuth';
import { useCarNotes } from '@/hooks/useCarNotes';
import type { Car } from '@/hooks/useCars';
import { useGenerateStockNumber } from '@/hooks/useDocumentSeries';

// ─── Re-exports (backwards compat for existing consumers) ──────────────────
export {
  BODY_TYPES,
  type CarFormValues,
  COLOR_TYPES,
  CONDITIONS,
  carFormSchema,
  DOORS,
  DRIVETRAINS,
  FUEL_TYPES,
  getTabWithFirstError,
  STATUSES,
  STEPS,
  TAB_FIELDS,
  TABS,
  type TabValue,
  TRANSMISSIONS,
} from '@/features/car-form/schema';

// ─── Hook ────────────────────────────────────────────────────────────────────

interface UseCarFormParams {
  car: Car | null;
  // CARS-F2: explicit submit payload type — used to be `any`, which silently
  // hid a lot of dynamic field manipulation in `handleFormSubmit` (date
  // nullification, feature merging, total_cost stripping). The shape is a
  // post-normalization CarFormValues with `features` swapped from a free-text
  // textarea to the merged `string[]` the DB expects.
  onSubmit: (
    data: Omit<CarFormValues, 'features' | 'total_cost'> & {
      features: string[] | null;
      documents: string[];
    }
  ) => Promise<string | null>;
  onClose: () => void;
  defaultTab?: string;
  isEditMode?: boolean;
  onTabChangeExternal?: (tab: string) => void;
}

export function useCarForm({
  car,
  onSubmit,
  onClose,
  defaultTab,
  isEditMode,
  onTabChangeExternal,
}: UseCarFormParams) {
  const { profile } = useAuth();

  // ── Tab state ──
  const getInitialTab = (): TabValue => {
    if (!defaultTab || !(TABS as readonly string[]).includes(defaultTab)) return 'general';
    if (isEditMode || car) return defaultTab as TabValue;
    return 'general';
  };
  const [activeTab, setActiveTab] = useState<TabValue>(getInitialTab());

  // Sync URL tab on mount
  useEffect(() => {
    if (!defaultTab) {
      onTabChangeExternal?.(activeTab);
    } else if (!isEditMode && !car && defaultTab !== 'general' && activeTab === 'general') {
      onTabChangeExternal?.('general');
    }
    /* Lista de dependențe e goală DINADINS: fila se potrivește cu adresa o
       singură dată, la deschiderea formularului. Dacă ar rula din nou, ar sări
       omul înapoi pe fila „general" în timp ce completează. */
  }, []);

  // ── Cost / Equipment state ──
  const [visibleOtherCosts, setVisibleOtherCosts] = useState(0);
  const [selectedEquipment, setSelectedEquipment] = useState<string[]>([]);
  const [customFeaturesText, setCustomFeaturesText] = useState('');

  // ── Actele mașinii ──
  // Aceeași pereche bife + text liber ca la dotări, dar mașina NOUĂ pornește cu
  // cele patru acte pe care șablonul cadru le scria hardcodat până acum (art.
  // 3.3), nu goală: altfel fiecare mașină adăugată ar tipări „—" acolo unde azi
  // tipărește o listă.
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>(DEFAULT_CAR_DOCUMENTS);
  const [customDocumentsText, setCustomDocumentsText] = useState('');

  // ── Close confirmation ──
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);

  // ── Notes state (used in edit mode) ──
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  // ── Stock number generation ──
  const generateStock = useGenerateStockNumber();

  // ── Car notes (only meaningful in edit mode) ──
  const {
    notes: carNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useCarNotes(car?.id || null);

  // ── Form ──
  const form = useForm<CarFormValues>({
    resolver: zodResolver(carFormSchema),
    defaultValues: { ...EMPTY_CAR_FORM_VALUES },
  });

  // ── Populate form when car changes (EDIT) ──
  // Guard: hydrate once per car.id. Without this, any background refetch or
  // queryClient.setQueryData on `cars` re-fires this effect with a new `car`
  // object reference and clobbers the user's dirty edits (INV-22). Mirrors
  // useServiceForm's hydratedRef pattern adapted to the page lifecycle.
  const carIdRef = useRef<string | undefined>(undefined);
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (car) {
      if (hydratedRef.current && carIdRef.current === car.id) return;
      hydratedRef.current = true;
      carIdRef.current = car.id;

      const parsed = car.features?.length
        ? parseFeatures(car.features)
        : { selectedEquipment: [], customFeatures: [] };
      setSelectedEquipment(parsed.selectedEquipment);
      setCustomFeaturesText(parsed.customFeatures.join(', '));

      // La EDIT ia ce e pe mașină, inclusiv lista goală — o mașină la care
      // dealerul a debifat tot nu are voie să reapară cu cele patru implicite.
      const parsedDocs = parseCarDocuments(car.documents ?? []);
      setSelectedDocuments(parsedDocs.selected);
      setCustomDocumentsText(parsedDocs.custom.join(', '));

      form.reset(carToFormValues(car));

      const otherCount =
        car.cost_other_3 && car.cost_other_3 > 0
          ? 3
          : car.cost_other_2 && car.cost_other_2 > 0
            ? 2
            : car.cost_other && car.cost_other > 0
              ? 1
              : 0;
      setVisibleOtherCosts(otherCount);
    } else {
      // In edit mode, car is null while loading — don't reset to empty
      if (isEditMode) return;
      if (hydratedRef.current) return;
      hydratedRef.current = true;
      form.reset({ ...EMPTY_CAR_FORM_VALUES });
      setSelectedEquipment([]);
      setCustomFeaturesText('');
      setVisibleOtherCosts(0);
    }
  }, [car, form, isEditMode]);

  // ── Price watchers ──
  const priceRon = form.watch('price_ron');
  const costTransport = form.watch('cost_transport');
  const costReconditioning = form.watch('cost_reconditioning');
  const costDetailing = form.watch('cost_detailing');
  const costTires = form.watch('cost_tires');
  const costMaintenance = form.watch('cost_maintenance');
  const costOther = form.watch('cost_other');
  const costBuyerCommission = form.watch('cost_buyer_commission');
  const costAdPlatform = form.watch('cost_ad_platform');
  const costTv = form.watch('cost_tv');
  const costRar = form.watch('cost_rar');
  const costTempPlates = form.watch('cost_temp_plates');
  const costRca = form.watch('cost_rca');
  const costWarranty = form.watch('cost_warranty');
  const costSaleCommission = form.watch('cost_sale_commission');
  const costOther2 = form.watch('cost_other_2');
  const costOther3 = form.watch('cost_other_3');

  // Auto-calculate total_cost (always in RON)
  useEffect(() => {
    const priceRonVal = Number(priceRon) || 0;
    const transport = Number(costTransport) || 0;
    const reconditioning = Number(costReconditioning) || 0;
    const detailing = Number(costDetailing) || 0;
    const tires = Number(costTires) || 0;
    const maintenance = Number(costMaintenance) || 0;
    const other = Number(costOther) || 0;
    const buyerComm = Number(costBuyerCommission) || 0;
    const adPlatform = Number(costAdPlatform) || 0;
    const tv = Number(costTv) || 0;
    const rar = Number(costRar) || 0;
    const tempPlates = Number(costTempPlates) || 0;
    const rca = Number(costRca) || 0;
    const warranty = Number(costWarranty) || 0;
    const saleComm = Number(costSaleCommission) || 0;
    const other2 = Number(costOther2) || 0;
    const other3 = Number(costOther3) || 0;

    const totalCost =
      priceRonVal +
      transport +
      reconditioning +
      detailing +
      tires +
      maintenance +
      other +
      buyerComm +
      adPlatform +
      tv +
      rar +
      tempPlates +
      rca +
      warranty +
      saleComm +
      other2 +
      other3;
    form.setValue('total_cost', totalCost > 0 ? totalCost : null);
  }, [
    priceRon,
    costTransport,
    costReconditioning,
    costDetailing,
    costTires,
    costMaintenance,
    costOther,
    costBuyerCommission,
    costAdPlatform,
    costTv,
    costRar,
    costTempPlates,
    costRca,
    costWarranty,
    costSaleCommission,
    costOther2,
    costOther3,
    form,
  ]);

  // ── Tab navigation ──
  const handleTabChange = useCallback(
    (tab: string) => {
      const target = tab as TabValue;
      setActiveTab(target);
      onTabChangeExternal?.(target);
    },
    [onTabChangeExternal]
  );

  const goToNextTab = useCallback(() => {
    const currentIndex = TABS.indexOf(activeTab);
    if (currentIndex < TABS.length - 1) {
      const next = TABS[currentIndex + 1];
      setActiveTab(next);
      onTabChangeExternal?.(next);
    }
  }, [activeTab, onTabChangeExternal]);

  const goToPrevTab = useCallback(() => {
    const currentIndex = TABS.indexOf(activeTab);
    if (currentIndex > 0) {
      const prev = TABS[currentIndex - 1];
      setActiveTab(prev);
      onTabChangeExternal?.(prev);
    }
  }, [activeTab, onTabChangeExternal]);

  // ── Browser back/refresh protection ──
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (form.formState.isDirty) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [form.formState.isDirty]);

  // ── Close handling ──
  const handleCloseAttempt = useCallback(() => {
    if (form.formState.isDirty) {
      setShowCloseConfirm(true);
    } else {
      onClose();
    }
  }, [form.formState.isDirty, onClose]);

  const confirmClose = useCallback(() => {
    setShowCloseConfirm(false);
    form.reset();
    onClose();
  }, [form, onClose]);

  // ── Submit ──
  const handleFormSubmit = useCallback(
    async (data: CarFormValues): Promise<string | null> => {
      // 1. Normalize VIN to uppercase
      data.vin = data.vin.toUpperCase();

      // 2. Delete total_cost (DB generated column)
      delete (data as Record<string, unknown>).total_cost;

      // 4. Nullify empty date strings
      if (!data.itp_expiry_date) data.itp_expiry_date = null;
      if (!data.rca_expiry_date) data.rca_expiry_date = null;
      if (!data.invoice_date) data.invoice_date = null;
      if (!data.warranty_date) data.warranty_date = null;
      if (!data.fabrication_date) data.fabrication_date = null;
      if (!data.first_registration_date) data.first_registration_date = null;

      // 5. Merge equipment
      const featuresArray = mergeFeatures(selectedEquipment, customFeaturesText);

      // 5b. Merge acte. Lista goală se salvează ca `[]`, NU `null`: „dealerul a
      // debifat tot" și „mașina n-a fost niciodată completată" sunt lucruri
      // diferite, iar la reîncărcare doar `[]` se hidratează gol.
      const documentsArray = mergeCarDocuments(selectedDocuments, customDocumentsText);

      // 6. Prepare and submit
      const submitData = {
        ...data,
        features: featuresArray.length > 0 ? featuresArray : null,
        documents: documentsArray,
      };

      const carId = await onSubmit(submitData);
      return carId;
    },
    [selectedEquipment, customFeaturesText, selectedDocuments, customDocumentsText, onSubmit]
  );

  // ── Return ──
  return {
    form,
    activeTab,
    setActiveTab,
    // Price / cost
    visibleOtherCosts,
    setVisibleOtherCosts,
    // Equipment
    selectedEquipment,
    setSelectedEquipment,
    customFeaturesText,
    setCustomFeaturesText,
    // Acte mașină
    selectedDocuments,
    setSelectedDocuments,
    customDocumentsText,
    setCustomDocumentsText,
    // Stock generation
    generateStock: {
      mutateAsync: generateStock.mutateAsync,
      isPending: generateStock.isPending,
    },
    // Notes (edit mode)
    notesState: car
      ? {
          carNotes,
          notesLoading,
          newNote,
          setNewNote,
          editingNoteId,
          setEditingNoteId,
          editingNoteContent,
          setEditingNoteContent,
          addNote,
          updateNote,
          deleteNote,
        }
      : null,
    // Tab navigation
    handleTabChange,
    goToNextTab,
    goToPrevTab,
    getTabWithFirstError,
    // Close
    showCloseConfirm,
    setShowCloseConfirm,
    confirmClose,
    handleCloseAttempt,
    // Submit
    handleFormSubmit,
    // Flags
    isEditMode: !!car,
    // Auth
    profile,
    car,
  };
}
