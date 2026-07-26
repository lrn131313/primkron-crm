import { useQuery } from '@tanstack/react-query';
import type { Contract } from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';

/**
 * T1.4 — Side-data fetcher for the document editor's chip resolver.
 *
 * The contract row + its joined customer/car already cover `customer.*`,
 * `car.*`, `sale.*`, `contract.*`. To resolve `dealership.*` and
 * `agent.*` we need:
 *   - `dealerships(...)` for company_name, cui, reg_commerce, address,
 *     iban, bank_name, etc.
 *   - `dealership_settings(logo_url, signature_url)` for logo/signature
 *     references (text-only chips for v1; image chips deferred).
 *   - `profiles(full_name, email, phone)` for the contract's
 *     `assigned_agent_id` — falls back to "—" if no agent assigned.
 *
 * One query, joined server-side. Cached aggressively (5 min) — these
 * fields rarely change while the editor is open.
 */

export interface DealershipChipData {
  company_name: string;
  cui: string;
  reg_commerce: string | null;
  address: string | null;
  city: string | null;
  county: string | null;
  postal_code: string | null;
  country: string | null;
  phone: string | null;
  email: string;
  /**
   * Conturile bancare, în ordinea de tipărire; [0] e principalul. Subsolul le
   * listează pe toate (`buildDealershipFooterLines`), iar preambulul
   * contractului cadru îl folosește pe principal. Tipat `unknown` fiindcă baza
   * întoarce `Json` — citirea trece NUMAI prin `resolveBankAccounts`.
   */
  bank_accounts: unknown;
  // Succedate de `bank_accounts`, dispar la faza 3 a migrării 20260726080912.
  iban: string | null;
  bank_name: string | null;
  bank_branch: string | null;
  vat_payer: boolean | null;
  representative_name: string | null;
  representative_title: string | null;
  website: string | null;
  logo_url: string | null;
  signature_url: string | null;
}

export interface AgentChipData {
  full_name: string | null;
  email: string | null;
  phone: string | null;
}

/** Parent (cvc_cadru) contract referenced by annex documents. */
export interface ParentContractChipData {
  contract_number: string;
  created_at: string | null;
  signed_date: string | null;
}

export interface DocumentVariablesSideData {
  dealership: DealershipChipData | null;
  agent: AgentChipData | null;
  parentContract: ParentContractChipData | null;
}

export const useDocumentVariablesData = (contract: Contract | null | undefined) => {
  const dealershipId = contract?.dealership_id ?? null;
  const agentId = contract?.assigned_agent_id ?? null;
  const parentContractId = contract?.parent_contract_id ?? null;
  return useQuery({
    queryKey: ['document-variables-data', dealershipId, agentId, parentContractId],
    enabled: !!dealershipId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<DocumentVariablesSideData> => {
      if (!dealershipId) return { dealership: null, agent: null, parentContract: null };

      const [dealershipQ, settingsQ, agentQ, parentQ] = await Promise.all([
        supabase
          .from('dealerships')
          .select(
            'company_name, cui, reg_commerce, address, city, county, postal_code, country, phone, email, bank_accounts, iban, bank_name, bank_branch, vat_payer, representative_name, representative_title, website'
          )
          .eq('id', dealershipId)
          .maybeSingle(),
        supabase
          .from('dealership_settings')
          .select('logo_url, signature_url')
          .eq('dealership_id', dealershipId)
          .maybeSingle(),
        agentId
          ? supabase
              .from('profiles')
              .select('full_name, email, phone')
              .eq('id', agentId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null } as const),
        parentContractId
          ? supabase
              .from('contracts')
              .select('contract_number, created_at, signed_date')
              .eq('id', parentContractId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null } as const),
      ]);

      if (dealershipQ.error) throw dealershipQ.error;
      // settings + agent + parent are optional — don't fail if missing
      const dealershipRow = dealershipQ.data;
      const settingsRow = settingsQ.data ?? null;
      const agentRow = agentQ.data ?? null;
      const parentRow = parentQ.data ?? null;

      const dealership: DealershipChipData | null = dealershipRow
        ? {
            company_name: dealershipRow.company_name,
            cui: dealershipRow.cui,
            reg_commerce: dealershipRow.reg_commerce,
            address: dealershipRow.address,
            city: dealershipRow.city,
            county: dealershipRow.county,
            postal_code: dealershipRow.postal_code,
            country: dealershipRow.country,
            phone: dealershipRow.phone,
            email: dealershipRow.email,
            bank_accounts: dealershipRow.bank_accounts,
            iban: dealershipRow.iban,
            bank_name: dealershipRow.bank_name,
            bank_branch: dealershipRow.bank_branch,
            vat_payer: dealershipRow.vat_payer,
            representative_name: dealershipRow.representative_name,
            representative_title: dealershipRow.representative_title,
            website: dealershipRow.website,
            logo_url: settingsRow?.logo_url ?? null,
            signature_url: settingsRow?.signature_url ?? null,
          }
        : null;

      const agent: AgentChipData | null = agentRow
        ? {
            full_name: agentRow.full_name,
            email: agentRow.email,
            phone: agentRow.phone,
          }
        : null;

      const parentContract: ParentContractChipData | null = parentRow
        ? {
            contract_number: parentRow.contract_number,
            created_at: parentRow.created_at,
            signed_date: parentRow.signed_date,
          }
        : null;

      return { dealership, agent, parentContract };
    },
  });
};
