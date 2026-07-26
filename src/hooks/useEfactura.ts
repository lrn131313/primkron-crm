import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { primaryBankAccount, resolveBankAccounts } from '@/lib/bankAccounts';
import { generateInvoiceXml, type InvoiceXmlData } from '@/lib/efactura/generateInvoiceXml';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from './useAuth';
import type { DealershipInfo } from './useDealershipSettings';
import type { InvoiceWithLines } from './useInvoices';

// ============================================================================
// SPV Settings
// ============================================================================

export interface SpvSettings {
  spv_token: string | null;
  spv_token_saved_at: string | null;
  spv_token_expires_at: string | null;
  spv_test_mode: boolean;
  anaf_client_id: string | null;
  anaf_client_secret: string | null;
  anaf_refresh_token: string | null;
  anaf_token_type: 'manual' | 'oauth2';
}

export const useSpvSettings = () => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['spv-settings', profile?.dealership_id],
    queryFn: async (): Promise<SpvSettings | null> => {
      if (!profile?.dealership_id) return null;

      const { data, error } = await supabase
        .from('dealership_settings')
        .select(
          'spv_token, spv_token_saved_at, spv_token_expires_at, spv_test_mode, anaf_client_id, anaf_client_secret, anaf_refresh_token, anaf_token_type'
        )
        .eq('dealership_id', profile.dealership_id)
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      if (!data) return null;

      return data as unknown as SpvSettings;
    },
    enabled: !!profile?.dealership_id,
  });
};

export const useSaveSpvToken = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ token, testMode }: { token: string; testMode: boolean }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      // First save the token
      const now = new Date();
      const expiresAt = new Date(now);
      expiresAt.setDate(expiresAt.getDate() + 90);

      const { data: existing } = await supabase
        .from('dealership_settings')
        .select('id')
        .eq('dealership_id', profile.dealership_id)
        .single();

      const updateData = {
        spv_token: token,
        spv_token_saved_at: now.toISOString(),
        spv_token_expires_at: expiresAt.toISOString(),
        spv_test_mode: testMode,
        anaf_token_type: 'manual',
        anaf_refresh_token: null,
      } as Record<string, unknown>;

      if (existing) {
        const { error } = await supabase
          .from('dealership_settings')
          .update(updateData)
          .eq('dealership_id', profile.dealership_id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('dealership_settings').insert([
          {
            dealership_id: profile.dealership_id,
            ...updateData,
          },
        ]);
        if (error) throw error;
      }

      // Test the token before confirming
      const { data: testResult, error: testError } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'test_connection',
          dealershipId: profile.dealership_id,
        },
      });

      const isValid = !testError && testResult?.connected === true;

      if (!isValid) {
        // Token invalid — revert: clear token so it doesn't show as connected
        await supabase
          .from('dealership_settings')
          .update({
            spv_token: null,
            spv_token_saved_at: null,
            spv_token_expires_at: null,
          } as Record<string, unknown>)
          .eq('dealership_id', profile.dealership_id);

        return { saved: false, valid: false, error: testResult?.error || 'Token invalid' };
      }

      return { saved: true, valid: true };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.spvSettings() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dealershipSettings() });
      if (result?.valid) {
        toast.success('Conectat cu succes la ANAF SPV!');
      } else {
        toast.error(
          'Token invalid — nu a fost salvat. Generează un token valid din portalul ANAF.',
          { duration: 8000 }
        );
      }
    },
    onError: (error) => {
      console.error('Error saving SPV token:', error);
      toast.error('Eroare la salvarea token-ului SPV');
    },
  });
};

// ============================================================================
// ANAF OAuth2 Credentials
// ============================================================================

export const useSaveAnafCredentials = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ clientId, clientSecret }: { clientId: string; clientSecret: string }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { data: existing } = await supabase
        .from('dealership_settings')
        .select('id')
        .eq('dealership_id', profile.dealership_id)
        .single();

      const updateData = {
        anaf_client_id: clientId,
        anaf_client_secret: clientSecret,
      } as Record<string, unknown>;

      if (existing) {
        const { error } = await supabase
          .from('dealership_settings')
          .update(updateData)
          .eq('dealership_id', profile.dealership_id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('dealership_settings').insert([
          {
            dealership_id: profile.dealership_id,
            ...updateData,
          },
        ]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.spvSettings() });
      // No toast here — credentials are saved as an intermediate step before OAuth redirect.
      // Success toast is shown only after OAuth callback confirms the connection.
    },
    onError: (error) => {
      console.error('Error saving ANAF credentials:', error);
      toast.error('Eroare la salvarea credențialelor ANAF');
    },
  });
};

export const useTestAnafConnection = () => {
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async () => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { data, error } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'test_connection',
          dealershipId: profile.dealership_id,
        },
      });

      if (error) throw error;
      return data as {
        connected: boolean;
        error?: string;
        details?: string;
        testMode?: boolean;
        messageCount?: number;
        cui?: string;
      };
    },
    onSuccess: (data) => {
      if (data.connected) {
        toast.success(
          `Conexiune reușită! ${data.testMode ? '(mod test)' : '(producție)'} — CUI: ${data.cui}`
        );
      } else {
        toast.error(data.error || 'Conexiune eșuată');
      }
    },
    onError: (error) => {
      console.error('Error testing ANAF connection:', error);
      toast.error('Eroare la testarea conexiunii');
    },
  });
};

export const useDisconnectAnaf = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { error } = await supabase
        .from('dealership_settings')
        .update({
          spv_token: null,
          spv_token_saved_at: null,
          spv_token_expires_at: null,
          anaf_refresh_token: null,
          anaf_token_type: 'manual',
          anaf_client_id: null,
          anaf_client_secret: null,
        } as Record<string, unknown>)
        .eq('dealership_id', profile.dealership_id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.spvSettings() });
      queryClient.invalidateQueries({ queryKey: queryKeys.dealershipSettings() });
      toast.success('Deconectat de la ANAF SPV');
    },
    onError: (error) => {
      console.error('Error disconnecting ANAF:', error);
      toast.error('Eroare la deconectare');
    },
  });
};

export const useRefreshAnafToken = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { data, error } = await supabase.functions.invoke('anaf-proxy', {
        body: {
          action: 'refresh_token',
          dealershipId: profile.dealership_id,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.spvSettings() });
      toast.success('Token ANAF reînnoit cu succes');
    },
    onError: (error) => {
      console.error('Error refreshing ANAF token:', error);
      toast.error('Eroare la reînnoirea token-ului. Re-autentifică-te cu ANAF.');
    },
  });
};

// ============================================================================
// Invoice XML Generation (MVP - download XML file)
// ============================================================================

function buildXmlDataFromInvoice(
  invoice: InvoiceWithLines,
  dealership: DealershipInfo
): InvoiceXmlData {
  // Rezerva folosită doar dacă factura n-a fotografiat contul la emitere
  // (facturi vechi). Contul principal — [0] din listă.
  const fallbackAccount = primaryBankAccount(
    resolveBankAccounts(dealership.bank_accounts, dealership)
  );
  return {
    invoiceNumber: invoice.invoice_number,
    issueDate: invoice.issue_date,
    dueDate: invoice.due_date ?? undefined,
    currencyCode: invoice.currency ?? 'RON',
    invoiceTypeCode: invoice.invoice_type === 'storno' ? '381' : '380',

    supplier: {
      name: invoice.supplier_name || dealership.company_name,
      cui: invoice.supplier_cui || dealership.cui,
      regCom: invoice.supplier_reg_com ?? dealership.reg_commerce ?? undefined,
      address: invoice.supplier_address || dealership.address || '',
      city: invoice.supplier_city || dealership.city || '',
      county: invoice.supplier_county || dealership.county || '',
      countryCode: 'RO',
      postalCode: dealership.postal_code ?? undefined,
      phone: invoice.supplier_phone ?? dealership.phone ?? undefined,
      email: invoice.supplier_email ?? dealership.email ?? undefined,
      iban: invoice.supplier_iban ?? fallbackAccount?.iban ?? undefined,
      bank: invoice.supplier_bank ?? fallbackAccount?.bank_name ?? undefined,
    },

    customer: {
      name: invoice.customer_name,
      cui: invoice.customer_cui ?? undefined,
      cnp: invoice.customer_cnp ?? undefined,
      address: invoice.customer_address ?? undefined,
      city: invoice.customer_city ?? undefined,
      county: invoice.customer_county ?? undefined,
      countryCode: 'RO',
      phone: invoice.customer_phone ?? undefined,
      email: invoice.customer_email ?? undefined,
    },

    lines: invoice.invoice_lines.map((line) => ({
      id: line.line_no,
      description: line.description,
      quantity: line.quantity,
      unitCode: line.unit_code || 'C62',
      unitPrice: line.unit_price,
      vatRate: line.vat_rate,
      vatCategoryCode: line.vat_rate === 0 ? 'O' : 'S',
      lineTotal: line.line_total,
      vatAmount: line.vat_amount,
      vin: line.vin ?? undefined,
    })),

    totals: {
      lineExtensionAmount: invoice.total_without_vat,
      taxExclusiveAmount: invoice.total_without_vat,
      taxInclusiveAmount: invoice.total_with_vat,
      payableAmount: invoice.total_with_vat,
    },

    vatBreakdown: buildVatBreakdown(invoice.invoice_lines),

    paymentMeansCode: invoice.payment_method === 'transfer' ? '42' : '10',
    paymentNote: invoice.payment_terms ?? undefined,
    note: invoice.notes ?? undefined,
  };
}

function buildVatBreakdown(
  lines: InvoiceWithLines['invoice_lines']
): InvoiceXmlData['vatBreakdown'] {
  const grouped = new Map<number, { taxableAmount: number; taxAmount: number }>();

  for (const line of lines) {
    const existing = grouped.get(line.vat_rate) || {
      taxableAmount: 0,
      taxAmount: 0,
    };
    existing.taxableAmount += line.line_total;
    existing.taxAmount += line.vat_amount;
    grouped.set(line.vat_rate, existing);
  }

  return Array.from(grouped.entries()).map(([vatRate, amounts]) => ({
    taxableAmount: amounts.taxableAmount,
    taxAmount: amounts.taxAmount,
    vatRate,
    vatCategoryCode: vatRate === 0 ? 'O' : 'S',
  }));
}

// ============================================================================
// XML Storage helpers
// ============================================================================

/**
 * Upload XML string to Supabase Storage bucket `efactura-xml`.
 * Returns the storage path on success.
 */
async function uploadXmlToStorage(
  dealershipId: string,
  invoiceNumber: string,
  xml: string
): Promise<string> {
  const timestamp = Date.now();
  const safeName = invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  const storagePath = `${dealershipId}/${safeName}_${timestamp}.xml`;

  const blob = new Blob([xml], { type: 'application/xml' });
  const { error } = await supabase.storage.from('efactura-xml').upload(storagePath, blob, {
    contentType: 'application/xml',
    upsert: false,
  });

  if (error) throw error;
  return storagePath;
}

/**
 * Generate XML, upload to Storage for audit, and trigger browser download.
 */
export const useGenerateInvoiceXml = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoice,
      dealership,
    }: {
      invoice: InvoiceWithLines;
      dealership: DealershipInfo;
    }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const xmlData = buildXmlDataFromInvoice(invoice, dealership);
      const xml = generateInvoiceXml(xmlData);

      // Upload to Supabase Storage for audit trail
      const storagePath = await uploadXmlToStorage(
        profile.dealership_id,
        invoice.invoice_number,
        xml
      );

      // Save storage path on the invoice record
      const { error: updateError } = await supabase
        .from('invoices')
        .update({ xml_storage_path: storagePath })
        .eq('id', invoice.id);

      if (updateError) {
        console.error('Failed to save xml_storage_path:', updateError);
      }

      // Trigger file download
      const blob = new Blob([xml], { type: 'application/xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `efactura_${invoice.invoice_number}.xml`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      return xml;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: queryKeys.invoice() });
      toast.success('Fișier XML generat, salvat și descărcat');
    },
    onError: (error) => {
      console.error('Error generating XML:', error);
      toast.error('Eroare la generarea XML');
    },
  });
};

/**
 * Download the stored XML file from Supabase Storage (audit copy).
 */
export const useDownloadStoredXml = () => {
  return useMutation({
    mutationFn: async ({
      storagePath,
      invoiceNumber,
    }: {
      storagePath: string;
      invoiceNumber: string;
    }) => {
      const { data, error } = await supabase.storage.from('efactura-xml').download(storagePath);

      if (error) throw error;
      if (!data) throw new Error('Fișierul nu a fost găsit');

      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `efactura_${invoiceNumber}.xml`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },
    onSuccess: () => {
      toast.success('XML salvat descărcat');
    },
    onError: (error) => {
      console.error('Error downloading stored XML:', error);
      toast.error('Eroare la descărcarea XML-ului salvat');
    },
  });
};

/**
 * Store an immutable audit copy of the XML when invoice is marked as "sent".
 * This creates a separate file with "_sent" suffix so the exact XML sent to ANAF is preserved.
 */
export const useStoreAuditXml = () => {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoice,
      dealership,
    }: {
      invoice: InvoiceWithLines;
      dealership: DealershipInfo;
    }) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const xmlData = buildXmlDataFromInvoice(invoice, dealership);
      const xml = generateInvoiceXml(xmlData);

      // Upload immutable audit copy with "_sent" suffix
      const timestamp = Date.now();
      const safeName = invoice.invoice_number.replace(/[^a-zA-Z0-9_-]/g, '_');
      const auditPath = `${profile.dealership_id}/${safeName}_sent_${timestamp}.xml`;

      const blob = new Blob([xml], { type: 'application/xml' });
      const { error: uploadError } = await supabase.storage
        .from('efactura-xml')
        .upload(auditPath, blob, {
          contentType: 'application/xml',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      return auditPath;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      queryClient.invalidateQueries({ queryKey: queryKeys.invoice() });
    },
    onError: (error) => {
      console.error('Error storing audit XML:', error);
      // Non-blocking: don't prevent the status change
    },
  });
};

/**
 * Update ANAF status on an invoice (manual update for MVP).
 */
export const useUpdateAnafStatus = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      invoiceId,
      status,
      indexIncarcare,
      errorMessage,
    }: {
      invoiceId: string;
      status: string;
      indexIncarcare?: string;
      errorMessage?: string;
    }) => {
      const updateData: Record<string, unknown> = {
        anaf_status: status,
        updated_at: new Date().toISOString(),
      };

      if (indexIncarcare) {
        updateData.anaf_index_incarcare = indexIncarcare;
      }
      if (status === 'sent') {
        updateData.anaf_upload_time = new Date().toISOString();
      }
      if (errorMessage) {
        updateData.anaf_error_message = errorMessage;
      }

      const { error } = await supabase.from('invoices').update(updateData).eq('id', invoiceId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invoices() });
      toast.success('Status ANAF actualizat');
    },
    onError: (error) => {
      console.error('Error updating ANAF status:', error);
      toast.error('Eroare la actualizarea statusului ANAF');
    },
  });
};
