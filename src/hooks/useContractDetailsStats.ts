import { useMemo } from 'react';
import { type Contract, type ContractType, getContractTypeInfo } from '@/hooks/useContracts';
import { FINANCIAL_DOC_TYPES } from '@/lib/documentTypeGroups';

// Happy-path "next document" suggestion per the 7-type world:
// test_drive → oferta → cvc_cadru → pvr (handover PV closes the chain).
// cvc_national is the standalone official form (terminal); anexa_spec and
// gdpr are annexes generated alongside their cvc_cadru parent — no "next".
// Retired fiscal forms (ditl_inreg/ditl_scot/atestare) dropped with their
// slugs.
const NEXT_DOCUMENT_MAP: Partial<Record<ContractType, { type: ContractType; label: string }>> = {
  test_drive: { type: 'oferta', label: 'Ofertă Autorulat' },
  oferta: { type: 'cvc_cadru', label: 'Contract Vânzare-Cumpărare cadru' },
  cvc_cadru: { type: 'pvr', label: 'Proces Verbal Predare-Primire' },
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
export function useContractDetailsStats(
  contract: Contract | null | undefined
): ContractDetailsStats {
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
    const showFinancial = FINANCIAL_DOC_TYPES.includes(contract.document_type);
    const canGeneratePdf = true;
    const hasPdf = !!contract.pdf_url;
    const nextDoc = NEXT_DOCUMENT_MAP[contract.document_type];
    const daysSinceCreation = contract.created_at
      ? Math.floor((Date.now() - new Date(contract.created_at).getTime()) / (1000 * 60 * 60 * 24))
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
