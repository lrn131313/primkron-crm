/**
 * ANAF e-Factura API Client
 *
 * Calls ANAF API via the `anaf-proxy` Supabase Edge Function to bypass CORS.
 */

import { supabase } from '@/integrations/supabase/client';

// Direct ANAF API endpoints (kept as reference / fallback)
// const ANAF_PROD = 'https://api.anaf.ro/prod/FCTEL/rest';
// const ANAF_TEST = 'https://api.anaf.ro/test/FCTEL/rest';

export interface AnafUploadResult {
  dateResponse: string;
  ExecutionStatus: number;
  index_incarcare: string;
}

export interface AnafStatusResult {
  stare: string; // 'ok', 'nok', 'in prelucrare'
  id_descarcare?: string;
  Errors?: string[];
}

/**
 * Upload invoice XML to ANAF SPV via Edge Function proxy.
 */
export async function uploadInvoiceToAnaf(
  xml: string,
  cui: string,
  token: string,
  isTest = false
): Promise<AnafUploadResult> {
  const { data, error } = await supabase.functions.invoke('anaf-proxy', {
    body: { action: 'upload', cui, xml, token, testMode: isTest },
  });

  if (error) {
    throw new Error(`ANAF upload failed: ${error.message}`);
  }
  if (data?.error) {
    throw new Error(`ANAF upload failed: ${data.error}`);
  }
  return data as AnafUploadResult;
}

/**
 * Check invoice processing status at ANAF via Edge Function proxy.
 */
export async function checkInvoiceStatus(
  indexIncarcare: string,
  token: string,
  isTest = false
): Promise<AnafStatusResult> {
  const { data, error } = await supabase.functions.invoke('anaf-proxy', {
    body: { action: 'status', indexIncarcare, token, testMode: isTest },
  });

  if (error) {
    throw new Error(`ANAF status check failed: ${error.message}`);
  }
  if (data?.error) {
    throw new Error(`ANAF status check failed: ${data.error}`);
  }
  return data as AnafStatusResult;
}

/**
 * Download ANAF response ZIP via Edge Function proxy.
 */
export async function downloadAnafResponse(
  idDescarcare: string,
  token: string,
  isTest = false
): Promise<Blob> {
  const { data, error } = await supabase.functions.invoke('anaf-proxy', {
    body: { action: 'download', idDescarcare, token, testMode: isTest },
  });

  if (error) {
    throw new Error(`ANAF download failed: ${error.message}`);
  }
  // Edge Function returns raw ArrayBuffer for download action
  if (data instanceof Blob) {
    return data;
  }
  return new Blob([data], { type: 'application/zip' });
}

/**
 * Get the correct base URL based on test mode.
 */
export function getAnafBaseUrl(isTest: boolean): string {
  return isTest ? 'https://api.anaf.ro/test/FCTEL/rest' : 'https://api.anaf.ro/prod/FCTEL/rest';
}
