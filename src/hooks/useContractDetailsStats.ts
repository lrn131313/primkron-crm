import { useMemo } from 'react';
import { type Contract, type ContractType, getContractTypeInfo } from '@/hooks/useContracts';

const SALES_DOC_TYPES: ContractType[] = ['cvcs', 'cvc_cadru', 'oferta'];
const PDF_DOC_TYPES: ContractType[] = ['cvcs', 'cvc_cadru', 'oferta', 'pvr'];

const NEXT_DOCUMENT_MAP: Partial<Record<ContractType, { type: ContractType; label: string }>> = {
  oferta: { type: 'cvcs', label: 'Contract Vânzare-Cumpărare' },
  cvcs: { type: 'pvr', label: 'Proces Verbal Predare-Primire' },
  cvc_cadru: { type: 'pvr', label: 'Proces Verbal Predare-Primire' },
  pvr: { type: 'ditl_inreg', label: 'Luare în Evidență DITL' },
  ditl_inreg: { type: 'ditl_scot', label: 'Scoatere din Evidență Fiscală' },
  test_drive: { type: 'oferta', label: 'Ofertă Auto Rulat' },
};

export interface ContractDetailsStats {
  typeInfo: ReturnType<typeof getContractTypeInfo> | null;
  showFinancial: boolean;
  canGeneratePdf: boolean;
  hasPdf: boolean;
  nextDoc: { type: ContractType; label: string } | undefined;
  daysSinceCreation: number;
}

/**
 * Pure computation hook for document detail page stats.
 * Drives banner display, financial section visibility, and PDF action availability.
 */
export function useContractDetailsStats(contract: Contract | null | undefined): ContractDetailsStats {
  return useMemo(() => {
    if (!contract) {
      return {
        typeInfo: null,
        showFinancial: false,
        canGeneratePdf: false,
        hasPdf: false,
        nextDoc: undefined,
        daysSinceCreation: 0,
      };
    }

    const typeInfo = getContractTypeInfo(contract.document_type);
    const showFinancial = SALES_DOC_TYPES.includes(contract.document_type);
    const canGeneratePdf = PDF_DOC_TYPES.includes(contract.document_type);
    const hasPdf = !!contract.pdf_url;
    const nextDoc = NEXT_DOCUMENT_MAP[contract.document_type];
    const daysSinceCreation = contract.created_at
      ? Math.floor(
          (Date.now() - new Date(contract.created_at).getTime()) / (1000 * 60 * 60 * 24)
        )
      : 0;

    return {
      typeInfo,
      showFinancial,
      canGeneratePdf,
      hasPdf,
      nextDoc,
      daysSinceCreation,
    };
  }, [contract]);
}
