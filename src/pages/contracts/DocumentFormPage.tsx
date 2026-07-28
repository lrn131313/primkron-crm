import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { DocumentPackageDialog } from '@/components/contracts/DocumentPackageDialog';
import { AnnexParentPickerDialog } from '@/components/contracts/linking/AnnexParentPickerDialog';
import { Form } from '@/components/ui/form';
import { DocumentFormContent } from '@/features/document-form/components/DocumentFormContent';
import { DocumentFormShell } from '@/features/document-form/components/DocumentFormShell';
import {
  type DocumentFormContextValue,
  DocumentFormProvider,
} from '@/features/document-form/context/DocumentFormContext';
import { packageInputFromPayload } from '@/features/document-form/mappers/packageInputFromPayload';
import type { DocumentFormData } from '@/features/document-form/schema';
import { useAdoptaOrfanii } from '@/hooks/useAnnexLinking';
import { useAuth } from '@/hooks/useAuth';
import {
  ContractPackageError,
  type PackageSelection,
  useCreateContractPackage,
} from '@/hooks/useContractMutations';
import {
  type ContractType,
  type CreateContractInput,
  fetchCandidatiParinte,
  findExistingAnnex,
  findUploadedTypedDoc,
  getContractTypeInfo,
  useCreateContract,
} from '@/hooks/useContracts';
import { useDocumentForm } from '@/hooks/useDocumentForm';
import { type CandidatEvaluat, potriveste } from '@/lib/contracts/annexMatching';
import { type AnnexType, isAnnexType, PARENT_CONTRACT_TYPE } from '@/lib/documentTypeGroups';

export default function DocumentFormPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || undefined;
  const defaultDocumentType = (searchParams.get('type') as ContractType) || undefined;
  const defaultCustomerId = searchParams.get('customerId') || undefined;
  const defaultCarId = searchParams.get('carId') || undefined;
  const defaultSalePriceParam = searchParams.get('salePrice');
  const defaultSalePrice = defaultSalePriceParam ? Number(defaultSalePriceParam) : undefined;

  const createContract = useCreateContract();
  const createPackage = useCreateContractPackage();
  // Contractul nou își ia singur anexele care așteptau. Vezi `useAdoptaOrfanii`.
  const adoptaOrfanii = useAdoptaOrfanii();

  // Task 17 — annex submitted with NO active cvc_cadru parent: the payload
  // is parked here while DocumentPackageDialog asks about the full package.
  const [packageDialog, setPackageDialog] = useState<{
    triggeringAnnex: AnnexType;
    payload: CreateContractInput;
  } | null>(null);

  // Clientul are MAI MULTE contracte cadru potrivite (sau unul singur, cu locul
  // deja ocupat): plicul cu datele formularului așteaptă aici cât timp agentul
  // alege. Nu s-a inserat încă nimic — vezi comentariul din ramura (b).
  const [parentPicker, setParentPicker] = useState<{
    payload: CreateContractInput;
    candidati: CandidatEvaluat[];
  } | null>(null);

  // NOTE: no PDF generation at creation time. A draft's body_html still has
  // unresolved chips (values freeze at „Marchează generat"), so a draft PDF
  // would print bare chip labels — the meaningful PDF is rendered on demand
  // from the detail page after the freeze.

  /** Creates cvc_cadru + selected annexes, then lands on the PARENT page. */
  const runPackage = useCallback(
    async (payload: CreateContractInput, selection: PackageSelection) => {
      const result = await createPackage.mutateAsync(packageInputFromPayload(payload, selection));
      // După pachet, contractul mai poate avea anexe VECHI care așteptau —
      // pachetul creează doar tipurile bifate acum. Rulat după ce anexele
      // pachetului există deja, ca locurile ocupate de ele să se vadă.
      await adoptaOrfanii
        .mutateAsync({ id: result.parent.id, customer_id: payload.customer_id ?? null })
        .catch(() => undefined);
      navigate(`/documente/${result.parent.id}`);
    },
    [adoptaOrfanii, createPackage, navigate]
  );

  /**
   * Partial package failure: the parent (+ some annexes) EXIST — re-submitting
   * would duplicate the parent, so navigate to what was created. The hook's
   * onError toast already lists every failed annex with its reason.
   */
  const handlePartialPackage = useCallback(
    (error: ContractPackageError) => {
      navigate(`/documente/${error.parent.id}`);
    },
    [navigate]
  );

  const handleSubmit = useCallback(
    async (data: CreateContractInput, formData: DocumentFormData) => {
      try {
        // (0) Flexible-document gate (#2): a file tagged as this document type
        // was already UPLOADED for the customer/car (e.g. the dealer signed it
        // on paper and uploaded a scan). Block a duplicate in-app generation —
        // the dealer deletes or re-tags the upload to unblock. Workflow guard,
        // not a DB invariant.
        if (profile?.dealership_id && data.customer_id) {
          const existingUpload = await findUploadedTypedDoc({
            dealershipId: profile.dealership_id,
            customerId: data.customer_id,
            carId: data.car_id ?? null,
            documentType: data.document_type,
          });
          if (existingUpload) {
            const label = getContractTypeInfo(data.document_type).label;
            const where = existingUpload.source === 'car' ? 'această mașină' : 'acest client';
            toast.error(
              `Există deja un document „${label}" încărcat pentru ${where} (${existingUpload.fileName}). Șterge-l sau schimbă-i tipul din secțiunea Documente ca să generezi unul nou.`
            );
            return;
          }
        }

        // (a) Contract cadru with „Generează și:" checkboxes → full package.
        if (
          data.document_type === PARENT_CONTRACT_TYPE &&
          (formData.generate_anexa_spec || formData.generate_gdpr || formData.generate_pvr)
        ) {
          await runPackage(data, {
            anexa_spec: !!formData.generate_anexa_spec,
            gdpr: !!formData.generate_gdpr,
            pvr: !!formData.generate_pvr,
          });
          return;
        }

        // (b) Anexă → se leagă de contractul cadru al clientului.
        //
        // Regula e în `potriveste` (`@/lib/contracts/annexMatching`), o funcție
        // pură folosită și de adopția retroactivă, și de selectorul manual —
        // ca să nu existe trei versiuni ale ei. Patru răspunsuri, patru drumuri:
        //   unic          → se leagă singură
        //   mai_multi     → selector; NU ghicim (măsurat: un client are 37 de
        //                   contracte cadru pe aceeași mașină, două în aceeași zi)
        //   toate_ocupate → contractul există, dar are deja anexa asta
        //   niciunul      → dialogul de pachet, ca înainte
        if (isAnnexType(data.document_type) && profile?.dealership_id && data.customer_id) {
          const candidati = await fetchCandidatiParinte({
            dealershipId: profile.dealership_id,
            customerId: data.customer_id,
          });
          const potrivire = potriveste(
            {
              document_type: data.document_type,
              customer_id: data.customer_id,
              car_id: data.car_id ?? null,
              cereMasina: getContractTypeInfo(data.document_type).requiresCar,
            },
            candidati
          );

          if (potrivire.fel === 'niciunul') {
            setPackageDialog({ triggeringAnnex: data.document_type, payload: data });
            return;
          }
          if (potrivire.fel === 'mai_multi' || potrivire.fel === 'toate_ocupate') {
            // Selectorul se deschide ÎNAINTE de inserare — dacă agentul
            // renunță, nu s-a ars niciun număr de document (numerotarea se
            // face la INSERT, cu lacăt, deci un rând anulat lasă o gaură).
            setParentPicker({ payload: data, candidati: potrivire.toti });
            return;
          }
          const parent = potrivire.ales;
          try {
            const created = await createContract.mutateAsync({
              ...data,
              parent_contract_id: parent.id,
            });
            toast.info(`Anexa a fost legată de contractul ${parent.contract_number}`);
            navigate(`/documente/${created.id}`);
          } catch (error) {
            // `contracts_parent_annex_uniq` rejects a second annex of this type.
            // The translated message („Există deja o anexă…") is true but a dead
            // end — resolve the document it collided with so the agent can open
            // it instead of hunting through the list.
            const existing = await findExistingAnnex({
              dealershipId: profile.dealership_id,
              parentContractId: parent.id,
              documentType: data.document_type,
            }).catch(() => null);
            if (!existing) throw error;
            toast.error(
              `Contractul ${parent.contract_number} are deja anexa „${getContractTypeInfo(data.document_type).label}" (${existing.contract_number}).`,
              {
                duration: 10000,
                action: {
                  label: 'Deschide',
                  onClick: () => navigate(`/documente/${existing.id}`),
                },
              }
            );
          }
          return;
        }

        const created = await createContract.mutateAsync(data);
        if (created.document_type === PARENT_CONTRACT_TYPE) {
          // Contract cadru creat fără bife: dacă clientul are anexe care
          // așteptau, le ia acum. `.catch` fiindcă legarea e un plus — un
          // eșec aici n-are voie să pară că n-a mers crearea.
          await adoptaOrfanii
            .mutateAsync({ id: created.id, customer_id: created.customer_id })
            .catch(() => undefined);
        }
        navigate(`/documente/${created.id}`);
      } catch (error) {
        if (error instanceof ContractPackageError) {
          handlePartialPackage(error);
          return;
        }
        toast.error(error instanceof Error ? error.message : 'Eroare la salvare');
        throw error;
      }
    },
    [
      adoptaOrfanii,
      createContract,
      handlePartialPackage,
      navigate,
      profile?.dealership_id,
      runPackage,
    ]
  );

  const handlePackageConfirm = useCallback(
    async (selection: PackageSelection, withParent: boolean) => {
      if (!packageDialog) return;
      try {
        if (withParent) {
          await runPackage(packageDialog.payload, selection);
          setPackageDialog(null);
          return;
        }
        // Standalone annex: explicit null parent (the dealer signed the
        // contract on paper and only needs the annex). Mirrors the linked
        // branch above that sets parent_contract_id: parent.id, so the
        // no-parent intent is unmistakable at the call site (createContractRow
        // also coerces `?? null`, but explicitness keeps the two branches symmetric).
        const created = await createContract.mutateAsync({
          ...packageDialog.payload,
          parent_contract_id: null,
        });
        // toast.info (not success): useCreateContract already fires the success
        // toast — this only adds the „fără contract cadru" context, matching the
        // auto-link branch's toast.info pattern above (no double success toast).
        toast.info('Anexă generată fără contract cadru');
        setPackageDialog(null);
        navigate(`/documente/${created.id}`);
      } catch (error) {
        if (error instanceof ContractPackageError) {
          setPackageDialog(null);
          handlePartialPackage(error);
          return;
        }
        // Full failure (nothing created — e.g. parent insert rejected):
        // keep the dialog open; the mutation's onError already toasted.
      }
    },
    [createContract, handlePartialPackage, navigate, packageDialog, runPackage]
  );

  /**
   * Agentul a ales contractul din selector — sau a spus „fără contract cadru".
   *
   * `parentId === null` e drumul explicit al anexei de sine stătătoare: se
   * scrie `parent_contract_id: null`, ca intenția să se vadă la locul apelului,
   * exact ca în ramura dialogului de pachet.
   */
  const handleParentPicked = useCallback(
    async (parentId: string | null) => {
      if (!parentPicker) return;
      try {
        const created = await createContract.mutateAsync({
          ...parentPicker.payload,
          parent_contract_id: parentId,
        });
        const ales = parentPicker.candidati.find((c) => c.parinte.id === parentId);
        toast.info(
          ales
            ? `Anexa a fost legată de contractul ${ales.parinte.contract_number}`
            : 'Anexă generată fără contract cadru'
        );
        setParentPicker(null);
        navigate(`/documente/${created.id}`);
      } catch {
        // Mutația și-a spus deja eroarea; dialogul rămâne deschis ca agentul să
        // poată alege altul (de ex. dacă între timp cineva i-a ocupat locul).
      }
    },
    [createContract, navigate, parentPicker]
  );

  const handleClose = useCallback(() => {
    navigate('/documente');
  }, [navigate]);

  const syncTabToUrl = useCallback(
    (tab: string) => {
      setSearchParams(
        (prev) => {
          if (tab) prev.set('tab', tab);
          else prev.delete('tab');
          return prev;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const hook = useDocumentForm({
    contract: null,
    onSubmit: handleSubmit,
    onClose: handleClose,
    defaultTab,
    defaultDocumentType,
    defaultCustomerId,
    defaultCarId,
    defaultSalePrice,
    onTabChangeExternal: syncTabToUrl,
  });

  const contextValue = useMemo<DocumentFormContextValue>(() => hook, [hook]);

  return (
    <DocumentFormProvider value={contextValue}>
      <DocumentFormShell>
        <Form {...hook.form}>
          <DocumentFormContent />
        </Form>
      </DocumentFormShell>
      {parentPicker && (
        <AnnexParentPickerDialog
          open
          documentType={parentPicker.payload.document_type}
          candidati={parentPicker.candidati}
          isPending={createContract.isPending}
          onConfirm={(id) => void handleParentPicked(id)}
          onFaraParinte={() => void handleParentPicked(null)}
          onCancel={() => setParentPicker(null)}
        />
      )}
      {packageDialog && (
        <DocumentPackageDialog
          open
          triggeringAnnex={packageDialog.triggeringAnnex}
          hasCar={!!packageDialog.payload.car_id}
          isPending={createPackage.isPending || createContract.isPending}
          onConfirm={handlePackageConfirm}
          onCancel={() => setPackageDialog(null)}
        />
      )}
    </DocumentFormProvider>
  );
}
