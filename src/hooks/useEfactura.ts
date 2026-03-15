import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { generateInvoiceXml, type InvoiceXmlData } from '@/lib/efactura/generateInvoiceXml';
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
}

export const useSpvSettings = () => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['spv-settings', profile?.dealership_id],
    queryFn: async (): Promise<SpvSettings | null> => {
      if (!profile?.dealership_id) return null;

      const { data, error } = await supabase
        .from('dealership_settings')
        .select('spv_token, spv_token_saved_at, spv_token_expires_at, spv_test_mode')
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

      const now = new Date();
      const expiresAt = new Date(now);
      expiresAt.setDate(expiresAt.getDate() + 90);

      // Check if settings row exists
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
      queryClient.invalidateQueries({ queryKey: ['spv-settings'] });
      queryClient.invalidateQueries({ queryKey: ['dealership-settings'] });
      toast.success('Token SPV salvat cu succes');
    },
    onError: (error) => {
      console.error('Error saving SPV token:', error);
      toast.error('Eroare la salvarea token-ului SPV');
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
      iban: invoice.supplier_iban ?? dealership.iban ?? undefined,
      bank: invoice.supplier_bank ?? dealership.bank_name ?? undefined,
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

/**
 * Generate XML and trigger browser download.
 * This is the MVP approach - user downloads XML and uploads manually to SPV.
 */
export const useGenerateInvoiceXml = () => {
  return useMutation({
    mutationFn: async ({
      invoice,
      dealership,
    }: {
      invoice: InvoiceWithLines;
      dealership: DealershipInfo;
    }) => {
      const xmlData = buildXmlDataFromInvoice(invoice, dealership);
      const xml = generateInvoiceXml(xmlData);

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
      toast.success('Fișier XML generat și descărcat');
    },
    onError: (error) => {
      console.error('Error generating XML:', error);
      toast.error('Eroare la generarea XML');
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
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast.success('Status ANAF actualizat');
    },
    onError: (error) => {
      console.error('Error updating ANAF status:', error);
      toast.error('Eroare la actualizarea statusului ANAF');
    },
  });
};
