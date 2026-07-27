import { Loader2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { SaleContractSyncDialog } from '@/components/sales/SaleContractSyncDialog';
import { SaleFormContent } from '@/components/sales/SaleFormContent';
import { SaleFormShell } from '@/components/sales/SaleFormShell';
import { ErrorCard } from '@/components/ui/error-card';
import { Form } from '@/components/ui/form';
import {
  type SaleFormContextValue,
  SaleFormProvider,
} from '@/features/sale-form/context/SaleFormContext';
import { formValuesToSalePayload } from '@/features/sale-form/mappers/formValuesToSalePayload';
import { useAuth } from '@/hooks/useAuth';
import { getSaleTabWithFirstError, type SaleFormTab, useSaleForm } from '@/hooks/useSaleForm';
import { useCreateSale, useSaleById, useUpdateSaleMutation } from '@/hooks/useSales';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { formatContractPriceEUR } from '@/lib/contractFieldFormat';

/**
 * D-U6 Slice 5 — Maps a Sale form's dirty fields to chip-binding keys
 * for the Sale → Contract sync popup.
 *
 * Only fields that map cleanly to a chip's `(sourceTable, sourceField)`
 * binding go in the result. The Tiptap chip resolver
 * (`documentVariablesContext.tsx`) is the source of truth for which
 * bindings exist.
 *
 * V1 surface: just `sale.sale_price`. As the chip resolver grows
 * (payment_method, discount_amount, etc.), extend this map.
 */
function buildSaleSyncFieldChanges(
  values: { sale_price?: number | string | null | undefined },
  saleSnapshot: { sale_price?: number | null } | null
): { changes: Record<string, string>; salePrice?: number } {
  const changes: Record<string, string> = {};
  let salePrice: number | undefined;
  const newPriceRaw = values.sale_price;
  const oldPriceRaw = saleSnapshot?.sale_price;
  const newPriceNum =
    typeof newPriceRaw === 'string' ? Number.parseFloat(newPriceRaw) : (newPriceRaw ?? null);
  const oldPriceNum = oldPriceRaw == null ? null : Number(oldPriceRaw);
  if (newPriceNum != null && newPriceNum !== oldPriceNum) {
    // Numărul, pe lângă text: chip-ul se schimbă din `changes`, coloana din
    // `salePrice`. Cât timp exista doar textul, PDF-ul arăta cifra nouă și
    // rapoartele pe cea veche, permanent.
    salePrice = newPriceNum;
    // Fără stil ⇒ cuvântul „euro", forma contractului cadru. De când moneda se
    // scrie diferit pe fiecare document („21.900€" pe ofertă și anexă), un
    // singur șir nu mai poate fi identic cu toate; îl aliniem la contractul de
    // vânzare, care e documentul pe care sincronizarea îl țintește.
    changes['sale.sale_price'] = formatContractPriceEUR(newPriceNum);
  }
  return { changes, salePrice };
}

export default function SaleFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isEditMode = !!id;
  const { role } = useAuth();
  const canCreate = role === 'owner' || role === 'saas_admin';

  const fixedCustomerId = !isEditMode ? searchParams.get('customerId') || undefined : undefined;
  const fixedCarId = !isEditMode ? searchParams.get('carId') || undefined : undefined;
  const defaultTab = searchParams.get('tab') || undefined;

  const { data: sale = null, isLoading, error } = useSaleById(isEditMode ? id : undefined);
  const { members: teamMembers } = useTeamMembers();
  const createSale = useCreateSale();
  const updateSale = useUpdateSaleMutation();

  const hook = useSaleForm({
    sale,
    defaultTab,
    fixedCustomerId,
    fixedCarId,
  });
  const {
    form,
    activeTab,
    setActiveTab,
    goToNextTab,
    goToPrevTab,
    showCloseConfirm,
    setShowCloseConfirm,
    handleOpenChange,
    confirmClose,
    isAgent,
  } = hook;

  const syncTabToUrl = useCallback(
    (tab: SaleFormTab) => {
      setSearchParams(
        (prev) => {
          prev.set('tab', tab);
          return prev;
        },
        { replace: true }
      );
      setActiveTab(tab);
    },
    [setActiveTab, setSearchParams]
  );

  const handleClose = useCallback(() => {
    if (isEditMode && id) {
      navigate(`/vanzari/${id}`);
      return;
    }
    navigate('/vanzari');
  }, [id, isEditMode, navigate]);

  // ── D-U6 Slice 5 — Sale → Contract sync popup state ───────────────────
  const [syncPopup, setSyncPopup] = useState<{
    fieldChanges: Record<string, string>;
    /**
     * Prețul ca NUMĂR, pe lângă textul formatat din `fieldChanges`. Serverul
     * are nevoie de el ca să scrie coloana `contracts.sale_price`, nu doar
     * textul înghețat al chip-urilor — până pe 2026-07-27 rapoartele financiare
     * rămâneau pe cifra veche după orice sincronizare.
     */
    salePrice?: number;
    pendingValues: Parameters<typeof formValuesToSalePayload>[0];
  } | null>(null);

  // Plain save fn — used both by the no-sync fast path AND the dialog's
  // "Doar salvează" / "Salvează și sincronizează" buttons. Returns the
  // updated sale row (or null on failure).
  const persistSale = useCallback(
    async (values: Parameters<typeof formValuesToSalePayload>[0]) => {
      const payload = formValuesToSalePayload(values);
      if (isEditMode && id) {
        const updated = await updateSale.mutateAsync({ id, ...payload });
        toast.success('Vânzare actualizată.');
        return updated;
      }
      return await createSale.mutateAsync(payload);
    },
    [createSale, id, isEditMode, updateSale]
  );

  const handleSubmit = useCallback(async () => {
    await form.handleSubmit(
      async (values) => {
        // CREATE flow — no contracts can exist yet, so no sync popup.
        if (!isEditMode || !id) {
          const created = await persistSale(values);
          navigate(created?.id ? `/vanzari/${created.id}` : '/vanzari');
          return;
        }

        // EDIT flow — check if any chip-bound field changed. If so, the
        // SaleContractSyncDialog owns the save flow (so it can run
        // `applyContractSync` after `updateSale` atomically). If no
        // chip-bound field changed, save directly.
        const { changes: fieldChanges, salePrice } = buildSaleSyncFieldChanges(values, sale);
        if (Object.keys(fieldChanges).length > 0) {
          setSyncPopup({ fieldChanges, salePrice, pendingValues: values });
          return;
        }

        const updated = await persistSale(values);
        navigate(updated?.id ? `/vanzari/${updated.id}` : `/vanzari/${id}`);
      },
      (errors) => {
        const tabWithError = getSaleTabWithFirstError(errors as Record<string, unknown>);
        if (tabWithError) {
          syncTabToUrl(tabWithError);
        }
      }
    )();
  }, [form, id, isEditMode, navigate, persistSale, sale, syncTabToUrl]);

  const contextValue = useMemo<SaleFormContextValue>(
    () => ({
      form,
      sale,
      teamMembers,
      fixedCustomerId,
      fixedCarId,
      disableAgentSelect: isAgent,
      isSubmitting: createSale.isPending || updateSale.isPending,
      handleSubmit,
      activeTab,
      setActiveTab,
      handleTabChange: syncTabToUrl,
      handleContinue: goToNextTab,
      handleBack: goToPrevTab,
      showCloseConfirm,
      setShowCloseConfirm,
      handleOpenChange: (open) => handleOpenChange(open, handleClose),
      confirmClose: () => confirmClose(handleClose),
    }),
    [
      form,
      activeTab,
      setActiveTab,
      goToNextTab,
      goToPrevTab,
      showCloseConfirm,
      setShowCloseConfirm,
      handleOpenChange,
      confirmClose,
      isAgent,
      sale,
      teamMembers,
      fixedCustomerId,
      fixedCarId,
      createSale.isPending,
      updateSale.isPending,
      handleSubmit,
      syncTabToUrl,
      handleClose,
    ]
  );

  if (!isEditMode && !canCreate) {
    return (
      <ErrorCard
        message="Doar owner/admin poate crea manual o vânzare."
        onRetry={() => navigate('/vanzari')}
      />
    );
  }

  if (isEditMode && isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isEditMode && (error || !sale)) {
    return (
      <ErrorCard message="Vânzarea nu a putut fi încărcată." onRetry={() => navigate('/vanzari')} />
    );
  }

  return (
    <>
      <SaleFormProvider value={contextValue}>
        <Form {...form}>
          <SaleFormShell>
            <SaleFormContent />
          </SaleFormShell>
        </Form>
      </SaleFormProvider>

      {syncPopup && id && (
        <SaleContractSyncDialog
          open={true}
          onOpenChange={(o) => {
            if (!o) setSyncPopup(null);
          }}
          saleId={id}
          fieldChanges={syncPopup.fieldChanges}
          salePrice={syncPopup.salePrice}
          saveSale={async () => persistSale(syncPopup.pendingValues)}
          onSuccess={(savedId) => {
            setSyncPopup(null);
            navigate(`/vanzari/${savedId}`);
          }}
          onNoImpact={async () => {
            // No contracts had matching frozen chips — proceed with a
            // plain save and navigate. This branch is a defensive
            // fallback; usually `buildSaleSyncFieldChanges` already
            // returned an empty object and we wouldn't have opened the
            // dialog in the first place.
            const updated = await persistSale(syncPopup.pendingValues);
            setSyncPopup(null);
            navigate(updated?.id ? `/vanzari/${updated.id}` : `/vanzari/${id}`);
          }}
        />
      )}
    </>
  );
}
