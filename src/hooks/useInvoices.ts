import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { useCurrency } from '@/contexts/CurrencyContext';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { parseBankAccounts, primaryBankAccount } from '@/lib/bankAccounts';
import {
  cotaFacturii,
  descompuneDinTotal,
  esteCotaTvaValida,
  linieNoua,
  recalculeazaLinieLaCotaNoua,
  totaluriDinLinii,
} from '@/lib/fiscal/cotaTva';
import { queryKeys } from '@/lib/queryKeys';
import { scoateFisiereleDinDepozit } from '@/lib/stergere/fisiereDeScos';
import { useAuth } from './useAuth';

// ============================================================================
// TYPES
// ============================================================================

export type InvoiceType = 'standard' | 'advance' | 'storno' | 'proforma';
export type AnafStatus =
  | 'draft'
  | 'xml_generated'
  | 'sent'
  | 'accepted'
  | 'rejected'
  | 'error'
  | 'cancelled';

export interface Invoice {
  id: string;
  dealership_id: string;
  sale_id: string | null;
  customer_id: string | null;
  invoice_number: string;
  invoice_type: InvoiceType;
  issue_date: string;
  due_date: string | null;
  currency: string;
  supplier_name: string;
  supplier_cui: string;
  supplier_reg_com: string | null;
  supplier_address: string | null;
  supplier_city: string | null;
  supplier_county: string | null;
  supplier_iban: string | null;
  supplier_bank: string | null;
  supplier_capital_social: number | null;
  supplier_logo_url: string | null;
  supplier_phone: string | null;
  supplier_email: string | null;
  customer_name: string;
  customer_cui: string | null;
  customer_cnp: string | null;
  customer_address: string | null;
  customer_city: string | null;
  customer_county: string | null;
  customer_phone: string | null;
  customer_email: string | null;
  total_without_vat: number;
  vat_total: number;
  total_with_vat: number;
  /** Cursul EUR→RON folosit la creare. NULL când nu s-a convertit nimic. */
  exchange_rate_used: number | null;
  /**
   * Factura e emisă sub regimul special al marjei (art. 312): TVA-ul nu se
   * înscrie separat, iar documentul poartă mențiunea obligatorie. Înghețat pe
   * factură — regimul unui act emis nu se schimbă.
   */
  regim_marja: boolean;
  payment_method: string | null;
  payment_terms: string | null;
  anaf_status: AnafStatus;
  anaf_upload_time: string | null;
  anaf_index_incarcare: string | null;
  anaf_error_message: string | null;
  xml_storage_path: string | null;
  notes: string | null;
  storno_reason: string | null;
  original_invoice_id: string | null;
  series_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceLine {
  id: string;
  invoice_id: string;
  line_no: number;
  description: string;
  quantity: number;
  unit_code: string;
  unit_price: number;
  discount_amount: number;
  line_total: number;
  vat_rate: number;
  vat_amount: number;
  vin: string | null;
  created_at: string;
}

export interface InvoiceWithLines extends Invoice {
  invoice_lines: InvoiceLine[];
}

/**
 * Invoice row enriched with the derived `has_storno` flag (true if a
 * non-cancelled storno already references it). Only `useInvoices()` enriches
 * eagerly today; paginated + single-invoice queries leave the field absent,
 * hence the optional shape. Use this alias instead of inline ad-hoc casts.
 */
export type InvoiceMaybeStorno = Invoice & { has_storno?: boolean };

export interface InvoiceInsert {
  dealership_id: string;
  sale_id?: string | null;
  customer_id?: string | null;
  invoice_number: string;
  invoice_type?: InvoiceType;
  issue_date?: string;
  due_date?: string | null;
  currency?: string;
  supplier_name: string;
  supplier_cui: string;
  supplier_reg_com?: string | null;
  supplier_address?: string | null;
  supplier_city?: string | null;
  supplier_county?: string | null;
  supplier_iban?: string | null;
  supplier_bank?: string | null;
  supplier_capital_social?: number | null;
  supplier_logo_url?: string | null;
  supplier_phone?: string | null;
  supplier_email?: string | null;
  customer_name: string;
  customer_cui?: string | null;
  customer_cnp?: string | null;
  customer_address?: string | null;
  customer_city?: string | null;
  customer_county?: string | null;
  customer_phone?: string | null;
  customer_email?: string | null;
  total_without_vat?: number;
  vat_total?: number;
  total_with_vat?: number;
  exchange_rate_used?: number | null;
  regim_marja?: boolean;
  payment_method?: string | null;
  payment_terms?: string | null;
  notes?: string | null;
  created_by?: string | null;
}

export interface InvoiceLineInsert {
  invoice_id: string;
  line_no: number;
  description: string;
  quantity?: number;
  unit_code?: string;
  unit_price: number;
  discount_amount?: number;
  line_total: number;
  vat_rate?: number;
  vat_amount?: number;
  vin?: string | null;
}

// ============================================================================
// CONSTANTS
// ============================================================================

export const INVOICE_TYPES = [
  { value: 'standard', label: 'Factură' },
  { value: 'advance', label: 'Factură avans' },
  { value: 'storno', label: 'Storno' },
  { value: 'proforma', label: 'Proformă' },
] as const;

export const ANAF_STATUSES = [
  {
    value: 'draft',
    label: 'Ciornă',
    color:
      'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-900 dark:text-gray-300 dark:border-gray-700',
  },
  {
    value: 'xml_generated',
    label: 'XML generat',
    color:
      'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800',
  },
  {
    value: 'sent',
    label: 'Trimis ANAF',
    color:
      'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800',
  },
  {
    value: 'accepted',
    label: 'Acceptat',
    color:
      'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800',
  },
  {
    value: 'rejected',
    label: 'Respins',
    color:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
  {
    value: 'error',
    label: 'Eroare',
    color:
      'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800',
  },
  {
    value: 'cancelled',
    label: 'Anulată',
    color:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:border-slate-700',
  },
] as const;

export function getAnafStatusLabel(status: string) {
  return ANAF_STATUSES.find((s) => s.value === status)?.label || status;
}

export function getAnafStatusColor(status: string) {
  return (
    ANAF_STATUSES.find((s) => s.value === status)?.color ||
    'bg-gray-100 text-gray-700 border-gray-200'
  );
}

export function getInvoiceTypeLabel(type: string) {
  return INVOICE_TYPES.find((t) => t.value === type)?.label || type;
}

// ============================================================================
// DELETE BLOCK-RULES (mirror customer/sale pattern — see DeleteBlockersList)
// ============================================================================

export interface InvoiceDeleteImpact {
  lines: number;
  notes: number;
}

export function useInvoiceDeleteBlockers(invoiceId: string | null) {
  return useQuery({
    queryKey: ['invoice-delete-blockers', invoiceId],
    enabled: !!invoiceId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      if (!invoiceId) throw new Error('invoiceId required');
      const { data, error } = await supabase.rpc('get_invoice_delete_blockers', {
        p_invoice_id: invoiceId,
      });
      if (error) throw error;
      return (data ?? []) as unknown as Array<{
        entity_type: string;
        id: string;
        label: string;
        route: string;
        hint: string | null;
      }>;
    },
  });
}

export function useInvoiceDeleteImpact(invoiceId: string | null) {
  return useQuery({
    queryKey: ['invoice-delete-impact', invoiceId],
    enabled: !!invoiceId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async (): Promise<InvoiceDeleteImpact> => {
      if (!invoiceId) throw new Error('invoiceId required');
      const { data, error } = await supabase.rpc('get_invoice_delete_impact', {
        p_invoice_id: invoiceId,
      });
      if (error) throw error;
      return data as unknown as InvoiceDeleteImpact;
    },
  });
}

// ============================================================================
// HOOKS
// ============================================================================

export function useInvoices() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: invoices = [],
    isLoading,
    error,
  } = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['invoices', profile?.dealership_id],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .is('deleted_at', null)
        .order('issue_date', { ascending: false });

      if (error) throw error;

      // Enrich with has_storno flag
      const invoiceIds = (data || []).map((i: any) => i.id);
      let stornoedIds = new Set<string>();
      if (invoiceIds.length > 0) {
        const { data: stornoRefs } = await supabase
          .from('invoices')
          .select('original_invoice_id')
          .in('original_invoice_id', invoiceIds)
          .eq('invoice_type', 'storno');
        stornoedIds = new Set((stornoRefs || []).map((r: any) => r.original_invoice_id));
      }

      return (data || []).map((invoice: any) => ({
        ...invoice,
        has_storno: stornoedIds.has(invoice.id),
      })) as InvoiceMaybeStorno[];
    },
    enabled: !!profile?.dealership_id,
  });

  const createInvoice = useMutation({
    mutationFn: async ({
      invoice,
      lines,
    }: {
      invoice: InvoiceInsert;
      lines: Omit<InvoiceLineInsert, 'invoice_id'>[];
    }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

      // Insert invoice
      const { data: invoiceData, error: invoiceError } = await supabase
        .from('invoices')
        .insert({
          ...invoice,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
        })
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Insert lines if any
      if (lines.length > 0) {
        const linesWithInvoiceId = lines.map((line) => ({
          ...line,
          invoice_id: invoiceData.id,
        }));
        const { error: linesError } = await supabase
          .from('invoice_lines')
          .insert(linesWithInvoiceId);
        if (linesError) throw linesError;
      }

      return invoiceData as Invoice;
    },
    onSuccess: () => {
      toast.success('Factura a fost creată.');
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: ['invoices', 'storno-refs'] });
      // KPI strip on /facturi reads from invoices + sale_payments via the
      // get_invoice_kpis RPC — refresh it on any mutation.
      queryClient.invalidateQueries({ queryKey: ['invoice-kpis'] });
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut crea factura.');
    },
  });

  const updateInvoice = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<Invoice> & { id: string }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      const { data, error } = await supabase
        .from('invoices')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .select()
        .single();
      if (error) throw error;
      return data as Invoice;
    },
    onSuccess: (data) => {
      toast.success('Factura a fost actualizată.');
      // Cheia SINGULARĂ e cea citită de pagina de detaliu (`useInvoice`).
      // Lipsea, deci orice actualizare — status ANAF, scadență, termen de plată
      // — arăta un mesaj de succes deasupra unor cifre nemodificate. Exact
      // bug-ul prins la schimbarea cotei de TVA, în aceeași familie de mutații.
      queryClient.invalidateQueries({ queryKey: ['invoice', data.id] });
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: ['invoices-by-customer'] });
      // anaf_status change to/from "cancelled" on a storno row flips the gate.
      queryClient.invalidateQueries({ queryKey: ['invoices', 'storno-refs'] });
      queryClient.invalidateQueries({ queryKey: ['invoice-kpis'] });
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut actualiza factura.');
    },
  });

  const deleteInvoice = useMutation({
    mutationFn: async (id: string) => {
      // Funcția adună calea XML-ului de e-Factura ÎNAINTE să șteargă rândul și
      // ne-o dă aici: baza n-are voie să șteargă din depozit, paznicul Supabase
      // îi refuză orice ștergere de fișier. Fără pasul ăsta, XML-ul unei facturi
      // respinse de ANAF ar rămâne pe disc pentru totdeauna.
      const { data, error } = await supabase.rpc('delete_invoice_cascade', {
        p_invoice_id: id,
      });
      if (error) throw error;

      await scoateFisiereleDinDepozit(
        (data as { fisiere?: unknown } | null)?.fisiere,
        'delete_invoice.storage_remove',
        { invoiceId: id }
      );
      return id;
    },
    onSuccess: () => {
      toast.success('Factura a fost ștearsă.');
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      // Deleting a storno row flips the original's has_storno back to false.
      queryClient.invalidateQueries({ queryKey: ['invoices', 'storno-refs'] });
      queryClient.invalidateQueries({ queryKey: ['invoice-kpis'] });
      queryClient.invalidateQueries({ queryKey: ['customer-delete-blockers'] });
      queryClient.invalidateQueries({ queryKey: ['sale-delete-blockers'] });
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut șterge factura.');
    },
  });

  return { invoices, isLoading, error, createInvoice, updateInvoice, deleteInvoice };
}

export function useInvoice(id: string | undefined) {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['invoice', id],
    queryFn: async () => {
      if (!id) return null;

      const { data, error } = await supabase
        .from('invoices')
        .select('*, invoice_lines(*)')
        .eq('id', id)
        .is('deleted_at', null)
        .single();

      if (error) throw error;

      // Enrich with has_storno — true if a non-cancelled storno exists for
      // this invoice. Used by the storno action gate (canStorno) in the
      // detail page to prevent a second storno.
      const { data: stornoRef } = await supabase
        .from('invoices')
        .select('id')
        .eq('original_invoice_id', id)
        .eq('invoice_type', 'storno')
        .is('deleted_at', null)
        .neq('anaf_status', 'cancelled')
        .limit(1)
        .maybeSingle();

      return { ...data, has_storno: !!stornoRef } as InvoiceWithLines & {
        has_storno: boolean;
      };
    },
    enabled: !!id && id !== 'new' && !!profile?.dealership_id,
  });
}

// ============================================================================
// SERVER-PAGINATED HOOK (keyset pagination, server-side filters)
// ============================================================================

export interface InvoicesFilters {
  search?: string;
  invoiceType?: InvoiceType[];
  anafStatus?: AnafStatus[];
  /** ISO date (yyyy-mm-dd) — inclusive lower bound on `issue_date`. */
  dateFrom?: string;
  /** ISO date (yyyy-mm-dd) — inclusive upper bound on `issue_date`. */
  dateTo?: string;
  /** Inclusive lower bound on `total_with_vat`. */
  amountMin?: number;
  /** Inclusive upper bound on `total_with_vat`. */
  amountMax?: number;
  /**
   * Cine a emis factura (`created_by`). Patronul trebuie să poată tăia orice
   * listă pe agent, iar Facturi era unul dintre modulele fără filtrul ăsta.
   *
   * Se filtrează pe SERVER, ca restul: dacă s-ar tăia doar pagina adusă,
   * numărătoarea de sus ar spune 21 iar lista ar arăta 3, și omul ar crede
   * că a terminat când mai are patru pagini.
   */
  agentIds?: string[];
}

/**
 * „E vreun filtru pus?" — întrebat o singură dată, pentru toată lumea.
 *
 * ## De ce nu se mai scrie de mână
 *
 * Răspunsul se calcula în DOUĂ locuri, fiecare cu lista lui de câmpuri scrisă
 * de mână: bara de filtre (pentru butonul „Resetează") și pagina (pentru
 * mesajul de listă goală). La adăugarea filtrului pe agent, al doilea n-a fost
 * actualizat — și pagina a scris **„Nu există facturi încă. Creează prima
 * factură"** unui dealer care are 21, doar fiindcă filtrase pe un coleg fără
 * facturi.
 *
 * Comparație: un raft plin, dar cineva a pus în față o placă pe care scrie
 * „magazin nou, n-avem marfă".
 *
 * Aici răspunsul se citește din OBIECT, nu dintr-o listă ținută minte. Un
 * filtru nou se numără singur, fără să-și amintească nimeni de el.
 * Vezi [[feedback-hand-written-field-lists-drift]].
 */
export const areFiltreActive = (filters: InvoicesFilters): boolean =>
  Object.values(filters).some((valoare) =>
    Array.isArray(valoare) ? valoare.length > 0 : valoare !== undefined && valoare !== ''
  );

export interface UseInvoicesPaginatedResult extends ServerPaginatedResult<InvoiceMaybeStorno> {
  deleteInvoice: ReturnType<typeof useInvoices>['deleteInvoice'];
}

export function useInvoicesPaginated(filters: InvoicesFilters = {}): UseInvoicesPaginatedResult {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  const serverFilters = useMemo<ServerFilter[]>(() => {
    const result: ServerFilter[] = [];

    if (filters.invoiceType && filters.invoiceType.length > 0) {
      result.push({ column: 'invoice_type', op: 'in', value: filters.invoiceType });
    }
    if (filters.anafStatus && filters.anafStatus.length > 0) {
      result.push({ column: 'anaf_status', op: 'in', value: filters.anafStatus });
    }
    if (filters.dateFrom) {
      result.push({ column: 'issue_date', op: 'gte', value: filters.dateFrom });
    }
    if (filters.dateTo) {
      result.push({ column: 'issue_date', op: 'lte', value: filters.dateTo });
    }
    if (typeof filters.amountMin === 'number') {
      result.push({ column: 'total_with_vat', op: 'gte', value: filters.amountMin });
    }
    if (typeof filters.amountMax === 'number') {
      result.push({ column: 'total_with_vat', op: 'lte', value: filters.amountMax });
    }
    if (filters.agentIds && filters.agentIds.length > 0) {
      result.push({ column: 'created_by', op: 'in', value: filters.agentIds });
    }

    return result;
  }, [
    filters.invoiceType,
    filters.anafStatus,
    filters.dateFrom,
    filters.dateTo,
    filters.amountMin,
    filters.amountMax,
    filters.agentIds,
  ]);

  const paginated = useServerPaginatedQuery<Invoice>({
    table: 'invoices',
    select: '*',
    dealershipId,
    filters: serverFilters,
    search: filters.search,
    searchColumns: ['invoice_number', 'customer_name'],
    sortColumn: 'issue_date',
    sortDirection: 'desc',
    pageSize: 25,
    softDelete: true,
    queryKeyPrefix: ['invoices'],
  });

  // Storno cardinality per dealership is small (rare event), so a single
  // dealership-wide fetch + Set lookup is cheaper than per-page joins.
  // Used to enrich paginated rows with `has_storno` so the row-actions
  // dropdown can correctly gate "Emite Storno" against a double-storno.
  const { data: stornoRefIds = [] } = useQuery({
    queryKey: ['invoices', 'storno-refs', dealershipId],
    enabled: !!dealershipId,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('invoices')
        .select('original_invoice_id')
        .eq('dealership_id', dealershipId!)
        .eq('invoice_type', 'storno')
        .is('deleted_at', null)
        .neq('anaf_status', 'cancelled');
      if (error) throw error;
      return (data || []).map((r) => r.original_invoice_id).filter(Boolean) as string[];
    },
  });

  const stornoSet = useMemo(() => new Set(stornoRefIds), [stornoRefIds]);

  const enrichedData = useMemo<InvoiceMaybeStorno[]>(
    () => paginated.data.map((inv) => ({ ...inv, has_storno: stornoSet.has(inv.id) })),
    [paginated.data, stornoSet]
  );

  const deleteInvoice = useMutation({
    mutationFn: async (id: string) => {
      // Funcția adună calea XML-ului de e-Factura ÎNAINTE să șteargă rândul și
      // ne-o dă aici: baza n-are voie să șteargă din depozit, paznicul Supabase
      // îi refuză orice ștergere de fișier. Fără pasul ăsta, XML-ul unei facturi
      // respinse de ANAF ar rămâne pe disc pentru totdeauna.
      const { data, error } = await supabase.rpc('delete_invoice_cascade', {
        p_invoice_id: id,
      });
      if (error) throw error;

      await scoateFisiereleDinDepozit(
        (data as { fisiere?: unknown } | null)?.fisiere,
        'delete_invoice.storage_remove',
        { invoiceId: id }
      );
      return id;
    },
    onSuccess: () => {
      toast.success('Factura a fost ștearsă.');
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: ['invoices', 'storno-refs'] });
      queryClient.invalidateQueries({ queryKey: ['invoice-kpis'] });
      queryClient.invalidateQueries({ queryKey: ['customer-delete-blockers'] });
      queryClient.invalidateQueries({ queryKey: ['sale-delete-blockers'] });
    },
    onError: (error) => {
      aratEroarea(error, 'Nu s-a putut șterge factura.');
    },
  });

  return {
    ...paginated,
    data: enrichedData,
    deleteInvoice,
  };
}

/**
 * Pre-fill invoice data from a sale record.
 * Fetches dealership info (supplier) and customer info, plus car as line item.
 *
 * ## Moneda ciornei
 *
 * `sales.sale_price` e în EURO (copiat din `cars.list_price`, câmpul etichetat
 * „Preț Vânzare (EUR)"). Ciorna se creează **în euro**, cu suma ca atare și
 * FĂRĂ curs — exact ca cea făcută automat de `auto_generate_deal_drafts` la
 * livrare. Două căi spre același tabel, un singur model.
 *
 * Până acum funcția converta în lei cu cursul de AZI și îl îngheța pe ciornă.
 * Momentul era greșit: o ciornă făcută vineri și emisă miercuri purta cursul de
 * vineri pe un document datat miercuri. Cursul se îngheață la EMITERE, în RPC-ul
 * `emite_factura`, la cursul BNR din data facturii — art. 290 alin. (2) leagă
 * cursul de data la care taxa devine exigibilă, nu de ziua în care cineva a
 * apăsat „creează ciorna".
 *
 * O ciornă fără curs nu e o lipsă: nu e document fiscal, n-are număr, se poate
 * șterge. Baza refuză să-i dea număr cât timp e în valută și n-are curs.
 */
export async function createInvoiceDataFromSale(saleId: string, dealershipId: string) {
  // Fetch sale with relations
  const { data: sale, error: saleError } = await supabase
    .from('sales')
    .select(
      `
      *,
      customer:customers!customer_id(
        id, first_name, last_name, company_name, customer_type,
        phone, email, cnp, cui, street, street_number, city, county
      ),
      car:cars!car_id(
        id, make, model, year, vin, list_price, stock_number
      )
    `
    )
    .eq('id', saleId)
    .single();

  if (saleError || !sale) throw saleError || new Error('Vânzarea nu a fost găsită');

  // Fetch dealership (supplier)
  const { data: dealership, error: dealershipError } = await supabase
    .from('dealerships')
    .select(
      'id, company_name, cui, reg_commerce, address, city, county, phone, email, bank_accounts, capital_social'
    )
    .eq('id', dealershipId)
    .single();

  if (dealershipError || !dealership)
    throw dealershipError || new Error('Dealership-ul nu a fost găsit');

  const supplierAccount = primaryBankAccount(parseBankAccounts(dealership.bank_accounts));

  // Sigla stă în `dealership_settings`, nu pe firmă. Aceeași sursă pe care o
  // citește și declanșatorul din bază — cele două căi trebuie să pună aceeași
  // poză pe factură.
  const { data: setari } = await supabase
    .from('dealership_settings')
    .select('logo_url')
    .eq('dealership_id', dealershipId)
    .maybeSingle();
  const siglaFirmei = setari?.logo_url ?? null;

  const customer = sale.customer as Record<string, string | null> | null;
  // `tva_la_marja` nu se mai aduce: bifa singură nu hotăra corect regimul
  // (lipsea `dealerships.vat_payer`), iar acum hotărăște baza. Ce se ia de pe
  // mașină e doar ce se TIPĂREȘTE pe factură.
  const car = sale.car as Record<string, string | number | null> | null;

  // Build customer name
  const customerName = customer
    ? customer.customer_type === 'business'
      ? (customer.company_name as string) || ''
      : [customer.first_name, customer.last_name].filter(Boolean).join(' ')
    : '';

  // Prețul vânzării e în EURO și rămâne așa pe ciornă. Baza și taxa se scot DIN
  // total, ca `bază + taxă = total` exact — regula BR-CO-15 a ANAF verifică fix
  // egalitatea asta, iar o conversie intermediară ar putea s-o rupă prin
  // rotunjire.
  const salePrice = (sale.sale_price as number) || (car?.list_price as number) || 0;

  // 🟥 Regimul de TVA se cere BAZEI, nu se deduce aici.
  //
  // Aici se uita DOAR la bifa mașinii (`tva_la_marja`). Măsurat pe 18 aug 2026:
  // Test Dealership SRL are `vat_payer = false` — e NEPLĂTITOR de TVA — și
  // totuși 22 din 23 de facturi purtau TVA, două dintre ele deja emise, cu
  // numere fiscale reale. Coloana `vat_payer` nu era citită nicăieri în
  // facturare. Art. 310 alin. (10) lit. b) interzice înscrierea TVA pe factură
  // în regimul special de scutire.
  //
  // Aceeași hotărâre e nevoie în două locuri: aici și în declanșatorul
  // `auto_generate_deal_drafts`. Un declanșator nu poate chema o funcție
  // TypeScript, deci singurul loc din care pot bea amândoi e baza — același
  // tipar ca la `descrierea_masinii_pe_factura`.
  const { data: regimuri, error: eroareRegim } = await supabase.rpc('regimul_de_tva_al_facturii', {
    p_dealership_id: dealershipId,
    p_car_id: (car?.id as string) ?? undefined,
  });
  if (eroareRegim) throw eroareRegim;
  const regim = regimuri?.[0];
  if (!regim) throw new Error('Regimul de TVA nu a putut fi determinat pentru această firmă.');

  const regimMarja = regim.regim_marja === true;
  const vatRate = Number(regim.cota);
  const { baza: totalWithoutVat, tva: vatTotal } =
    vatRate === 0 ? { baza: salePrice, tva: 0 } : descompuneDinTotal(salePrice, vatRate);

  const invoiceData: InvoiceInsert = {
    dealership_id: dealershipId,
    sale_id: saleId,
    customer_id: customer?.id as string,
    invoice_number: '', // Will be set by user or auto-generated
    invoice_type: 'standard',
    supplier_name: dealership.company_name,
    supplier_cui: dealership.cui,
    supplier_reg_com: dealership.reg_commerce,
    supplier_address: dealership.address,
    supplier_city: dealership.city,
    supplier_county: dealership.county,
    // Factura FOTOGRAFIAZĂ contul principal — [0] din listă. E un snapshot
    // fiscal: rămâne cum a fost la emitere, chiar dacă dealerul își schimbă
    // ulterior conturile. Selecția per factură nu există (și nu e cerută).
    supplier_iban: supplierAccount?.iban ?? null,
    supplier_bank: supplierAccount?.bank_name || null,
    // 🟥 Capitalul social și sigla se citeau din firma VIE la fiecare deschidere
    // a facturii, deci o factură din iunie se retipărea în decembrie cu cifra și
    // sigla de ACUM. Intră și ele în POZĂ, ca restul antetului.
    supplier_capital_social: dealership.capital_social ?? null,
    supplier_logo_url: siglaFirmei,
    supplier_phone: dealership.phone,
    supplier_email: dealership.email,
    customer_name: customerName,
    customer_cui: customer?.customer_type === 'business' ? (customer?.cui as string | null) : null,
    customer_cnp:
      customer?.customer_type === 'individual' ? (customer?.cnp as string | null) : null,
    customer_address: customer
      ? [customer.street, customer.street_number].filter(Boolean).join(' ') || null
      : null,
    customer_city: customer?.city as string | null,
    customer_county: customer?.county as string | null,
    customer_phone: customer?.phone as string | null,
    customer_email: customer?.email as string | null,
    total_without_vat: totalWithoutVat,
    vat_total: vatTotal,
    total_with_vat: salePrice,
    // Sumele de mai sus sunt în EURO, deci moneda se declară explicit: coloana
    // are implicitul `'RON'`, iar o ciornă în euro etichetată „lei" ar fi de
    // ~5,2 ori sub valoare pe un document care pleacă la ANAF.
    currency: 'EUR',
    // Fără curs, intenționat. Se îngheață la EMITERE (`emite_factura`), la
    // cursul BNR din data facturii. O ciornă nu e document fiscal.
    exchange_rate_used: null,
    regim_marja: regimMarja,
    notes: regim.mentiune,
  };

  // 🟥 Descrierea mașinii se compune ÎNTR-UN SINGUR LOC, în bază.
  //
  // Aici scria `${make} ${model} ${year} (VIN: …)`, iar declanșatorul
  // `auto_generate_deal_drafts` scria „Autoturism ${make} ${model} an ${year}".
  // Aceeași mașină, două hârtii diferite, după ușa pe care intra factura.
  // Comentariul de mai sus promitea deja că „cele două căi trebuie să producă
  // același document" — promitea, dar nimic nu-l ținea.
  //
  // Acum amândouă cheamă `descrierea_masinii_pe_factura`, care scrie și blocul
  // de specificații de pe factura reală a dealerului (serie motor, capacitate,
  // normă de poluare, CO2, tracțiune, caroserie, MMA, culoare, rulaj, garanție).
  // Rândurile fără date se sar.
  const { data: descriereMasina } = await supabase.rpc('descrierea_masinii_pe_factura', {
    p_car_id: (car?.id as string) ?? '',
  });

  const line: Omit<InvoiceLineInsert, 'invoice_id'> = {
    line_no: 1,
    description: descriereMasina || 'Autovehicul',
    quantity: 1,
    unit_code: 'BUC',
    unit_price: totalWithoutVat,
    line_total: totalWithoutVat,
    vat_rate: vatRate,
    vat_amount: vatTotal,
    vin: (car?.vin as string) || null,
  };

  return { invoiceData, lines: [line] };
}

// ============================================================================
// COTA TVA PE LINIE — editabilă cât factura e ciornă
// ============================================================================

/**
 * Schimbă cota de TVA a unei linii și readuce totalurile facturii în acord cu
 * liniile ei.
 *
 * Antetul facturii NU e o valoare independentă: regulile BR-CO-10 și BR-CO-15
 * ale ANAF cer ca `total_without_vat` să fie suma liniilor și ca
 * `total_with_vat` să fie suma dintre bază și taxă. Dacă s-ar schimba doar
 * linia, factura ar deveni nevalidă tăcut — arată bine pe ecran și e respinsă
 * la trimitere.
 *
 * Totalul CU TVA al liniei rămâne neatins; se mișcă doar împărțirea între bază
 * și taxă. Vezi `recalculeazaLinieLaCotaNoua` pentru de ce.
 *
 * Facturile deja trimise sunt refuzate de un trigger din bază
 * (`_invoice_lines_block_after_send`), nu doar de interfață.
 */
export function useUpdateInvoiceLineVatRate() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoiceId,
      lineId,
      cotaNoua,
    }: {
      invoiceId: string;
      lineId: string;
      cotaNoua: number;
    }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      if (!esteCotaTvaValida(cotaNoua)) {
        throw new Error(`Cota ${cotaNoua}% nu este o cotă de TVA validă în România.`);
      }

      const { data: linii, error: eroareLinii } = await supabase
        .from('invoice_lines')
        .select('*')
        .eq('invoice_id', invoiceId);
      if (eroareLinii) throw eroareLinii;

      const linia = linii?.find((l) => l.id === lineId);
      if (!linia) throw new Error('Linia nu a fost găsită.');

      const recalculata = recalculeazaLinieLaCotaNoua(linia, cotaNoua);

      const { error: eroareUpdate } = await supabase
        .from('invoice_lines')
        .update({ ...recalculata, vat_rate: cotaNoua })
        .eq('id', lineId)
        .eq('invoice_id', invoiceId);
      if (eroareUpdate) throw eroareUpdate;

      const dupaSchimbare = linii.map((l) =>
        l.id === lineId ? { ...l, ...recalculata, vat_rate: cotaNoua } : l
      );

      const { error: eroareTotaluri } = await supabase
        .from('invoices')
        .update(totaluriDinLinii(dupaSchimbare))
        .eq('id', invoiceId)
        .eq('dealership_id', profile.dealership_id);
      if (eroareTotaluri) throw eroareTotaluri;
    },
    onSuccess: (_data, { invoiceId }) => {
      toast.success('Cota de TVA a fost actualizată, iar totalurile recalculate.');
      // `useInvoice` citește pe cheia SINGULARĂ `['invoice', id]`, care e alta
      // decât lista `['invoices', dealershipId]`. Fără invalidarea ei, scrierea
      // reușea în bază iar ecranul rămânea pe cifrele vechi — cu un mesaj de
      // succes deasupra, ceea ce e mai rău decât o eroare.
      queryClient.invalidateQueries({ queryKey: ['invoice', invoiceId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: ['invoice-kpis'] });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Nu s-a putut schimba cota de TVA.');
    },
  });
}

/**
 * Adaugă o linie pe factură și recalculează totalurile.
 *
 * # De ce e nevoie
 *
 * Fila „Linii factură" era doar de citit: se putea schimba DOAR cota de TVA a
 * unei linii existente. Pe o factură reală mai apar însă transport, un set de
 * chei, un covoraș — lucruri care există în viață și n-aveau unde să intre.
 *
 * # Cota nu se alege
 *
 * Vine de pe factură (`cotaFacturii`). O linie cu 21% pe o factură în regim de
 * marjă sau de la o firmă neplătitoare de TVA ar contrazice documentul, iar
 * cifra ar pleca așa la ANAF.
 *
 * # Antetul e suma liniilor
 *
 * `total_without_vat` / `vat_total` / `total_with_vat` nu sunt valori
 * independente: ANAF verifică exact egalitatea asta (`BR-CO-10`, `BR-CO-15`).
 * De aceea se rescriu din linii la fiecare schimbare, cu `totaluriDinLinii` —
 * aceeași funcție folosită de schimbarea cotei.
 *
 * # Paza nu e aici
 *
 * O factură cu număr fiscal nu-și mai schimbă liniile — asta o refuză BAZA
 * (`_invoice_lines_block_after_send`), fiindcă un avertisment pe ecran se
 * ocolește reîncărcând pagina. Măsurat pe 18 aug 2026: până la reparația aia se
 * putea STRECURA o linie pe un act deja emis.
 */
export function useAddInvoiceLine() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoiceId,
      descriere,
      unitCode,
      cantitate,
      pretUnitar,
    }: {
      invoiceId: string;
      descriere: string;
      unitCode: string;
      cantitate: number;
      pretUnitar: number;
    }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');
      if (!descriere.trim()) throw new Error('Denumirea liniei este obligatorie.');
      if (!(cantitate > 0)) throw new Error('Cantitatea trebuie să fie mai mare decât zero.');

      const { data: factura, error: eroareFactura } = await supabase
        .from('invoices')
        .select(
          'vat_total, total_with_vat, invoice_lines(id, line_no, vat_rate, line_total, vat_amount)'
        )
        .eq('id', invoiceId)
        .eq('dealership_id', profile.dealership_id)
        .single();
      if (eroareFactura) throw eroareFactura;

      const existente = factura.invoice_lines ?? [];
      const linie = linieNoua({
        cantitate,
        pretUnitar,
        cota: cotaFacturii(factura),
      });
      // Numărul urmează CEL MAI MARE, nu numărul de linii: dacă s-a șters linia
      // 2 din trei, `length + 1` ar da 3 — un număr deja folosit pe hârtie.
      const urmatorul = existente.reduce((max, l) => Math.max(max, l.line_no), 0) + 1;

      const { data: adaugata, error: eroareLinie } = await supabase
        .from('invoice_lines')
        .insert({
          invoice_id: invoiceId,
          line_no: urmatorul,
          description: descriere.trim(),
          unit_code: unitCode,
          ...linie,
        })
        .select('line_total, vat_amount')
        .single();
      if (eroareLinie) throw eroareLinie;

      const { error: eroareTotaluri } = await supabase
        .from('invoices')
        .update(totaluriDinLinii([...existente, adaugata]))
        .eq('id', invoiceId)
        .eq('dealership_id', profile.dealership_id);
      if (eroareTotaluri) throw eroareTotaluri;
    },
    onSuccess: (_data, { invoiceId }) => {
      toast.success('Linia a fost adăugată, iar totalurile recalculate.');
      invalideazaFactura(queryClient, invoiceId);
    },
    onError: (error: Error) => aratEroarea(error, 'Nu s-a putut adăuga linia.'),
  });
}

/**
 * Șterge o linie de pe factură și recalculează totalurile.
 *
 * Numerele celorlalte linii NU se renumerotează. Pe hârtia deja tipărită linia 3
 * rămâne linia 3; o renumerotare ar face ca două tipăriri ale aceleiași facturi
 * să arate diferit. Golul se vede, și e mai onest decât o rearanjare tăcută.
 *
 * Paza pentru actele emise stă în BAZĂ, ca la adăugare.
 */
export function useDeleteInvoiceLine() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ invoiceId, lineId }: { invoiceId: string; lineId: string }) => {
      if (!profile?.dealership_id) throw new Error('Dealership invalid');

      const { data: linii, error: eroareLinii } = await supabase
        .from('invoice_lines')
        .select('id, line_total, vat_amount')
        .eq('invoice_id', invoiceId);
      if (eroareLinii) throw eroareLinii;

      const { error: eroareStergere } = await supabase
        .from('invoice_lines')
        .delete()
        .eq('id', lineId)
        .eq('invoice_id', invoiceId);
      if (eroareStergere) throw eroareStergere;

      const { error: eroareTotaluri } = await supabase
        .from('invoices')
        .update(totaluriDinLinii((linii ?? []).filter((l) => l.id !== lineId)))
        .eq('id', invoiceId)
        .eq('dealership_id', profile.dealership_id);
      if (eroareTotaluri) throw eroareTotaluri;
    },
    onSuccess: (_data, { invoiceId }) => {
      toast.success('Linia a fost ștearsă, iar totalurile recalculate.');
      invalideazaFactura(queryClient, invoiceId);
    },
    onError: (error: Error) => aratEroarea(error, 'Nu s-a putut șterge linia.'),
  });
}

/**
 * Cheile care trebuie reîmprospătate după orice schimbare de linii.
 *
 * 🟥 Cheia SINGULARĂ `['invoice', id]` e cea citită de pagina de detaliu, și e
 * ALTA decât lista `['invoices', dealershipId]`. Fără ea, scrierea reușea în
 * bază iar ecranul rămânea pe cifrele vechi — cu un mesaj de succes deasupra,
 * ceea ce e mai rău decât o eroare. (Bug prins la schimbarea cotei de TVA.)
 */
function invalideazaFactura(queryClient: ReturnType<typeof useQueryClient>, invoiceId: string) {
  queryClient.invalidateQueries({ queryKey: ['invoice', invoiceId] });
  queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
  queryClient.invalidateQueries({ queryKey: ['invoice-kpis'] });
}

// ============================================================================
// KPI HOOK — drives the /facturi card strip via get_invoice_kpis RPC
// ============================================================================

export interface InvoiceKpis {
  /**
   * LEI — Σ invoices.total_with_vat, cu rândurile `currency='EUR'` convertite
   * în RPC. Facturile create de trigger din vânzări sunt în euro.
   */
  total_invoiced: number;
  /**
   * Facturi excluse din total fiindcă n-au avut niciun curs disponibil.
   * Zero e cazul normal; altceva înseamnă că „Total facturat" e incomplet.
   */
  facturi_fara_curs: number;
  /** LEI — Σ sale_payments.amount (euro), convertite în RPC. */
  total_collected: number;
  /** LEI — facturat minus încasat, ambele în aceeași unitate. */
  total_outstanding: number;
  /**
   * Plăți excluse din total fiindcă n-au avut niciun curs disponibil. Zero e
   * cazul normal; altceva înseamnă că „De încasat" e mai mare decât realitatea.
   */
  plati_fara_curs: number;
  sent_to_anaf: number;
  period_start: string;
  period_end: string;
}

/**
 * Fetches the four-card KPI bundle for /facturi. Defaults to current month
 * (UTC-safe via date_trunc on the server). Caller can override the window
 * later when we add a period selector.
 */
export function useInvoiceKpis(period?: { start: string; end: string }) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  // Facturile sunt în lei, încasările în euro. RPC-ul convertea nimic și scădea
  // direct; acum primește cursul, folosit doar unde factura n-are unul înghețat.
  const { exchangeRate } = useCurrency();

  // Default period: current month → today (yyyy-mm-dd, local clock).
  const now = new Date();
  const defaultStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const defaultEnd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const periodStart = period?.start ?? defaultStart;
  const periodEnd = period?.end ?? defaultEnd;

  return useQuery({
    queryKey: ['invoice-kpis', dealershipId, periodStart, periodEnd, exchangeRate],
    enabled: !!dealershipId,
    staleTime: 60_000,
    queryFn: async (): Promise<InvoiceKpis> => {
      if (!dealershipId) throw new Error('Dealership invalid');
      const { data, error } = await supabase.rpc('get_invoice_kpis', {
        p_dealership_id: dealershipId,
        p_period_start: periodStart,
        p_period_end: periodEnd,
        p_exchange_rate: exchangeRate > 0 ? exchangeRate : undefined,
      });
      if (error) throw error;
      return data as unknown as InvoiceKpis;
    },
  });
}

export function useInvoicesByCustomer(customerId: string | undefined) {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['invoices-by-customer', customerId, profile?.dealership_id],
    queryFn: async () => {
      if (!customerId || !profile?.dealership_id) return [];

      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .eq('customer_id', customerId)
        .is('deleted_at', null)
        .order('issue_date', { ascending: false })
        .limit(50);

      if (error) throw error;
      return (data || []) as Invoice[];
    },
    enabled: !!customerId && !!profile?.dealership_id,
    staleTime: 30_000,
  });
}
