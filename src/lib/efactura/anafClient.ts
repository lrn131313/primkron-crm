/**
 * ANAF e-Factura API Client
 *
 * NOTE: These functions cannot be called directly from the browser due to CORS
 * restrictions on the ANAF API. They are designed to be used via a Supabase Edge
 * Function proxy. For the MVP, we provide XML download and manual status update.
 *
 * When the Edge Function proxy is ready, these functions will be called server-side.
 */

// ANAF API endpoints
const ANAF_PROD = 'https://api.anaf.ro/prod/FCTEL/rest';
const ANAF_TEST = 'https://api.anaf.ro/test/FCTEL/rest';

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
 * Upload invoice XML to ANAF SPV.
 * Must be called from Edge Function (CORS blocked in browser).
 */
export async function uploadInvoiceToAnaf(
  xml: string,
  cui: string,
  token: string,
  isTest = false
): Promise<AnafUploadResult> {
  const baseUrl = isTest ? ANAF_TEST : ANAF_PROD;
  const response = await fetch(`${baseUrl}/upload?standard=UBL&cif=${cui}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/xml',
      Authorization: `Bearer ${token}`,
    },
    body: xml,
  });
  if (!response.ok) {
    throw new Error(`ANAF upload failed: ${response.status}`);
  }
  return response.json();
}

/**
 * Check invoice processing status at ANAF.
 * Must be called from Edge Function (CORS blocked in browser).
 */
export async function checkInvoiceStatus(
  indexIncarcare: string,
  token: string,
  isTest = false
): Promise<AnafStatusResult> {
  const baseUrl = isTest ? ANAF_TEST : ANAF_PROD;
  const response = await fetch(`${baseUrl}/stareMesaj?id_incarcare=${indexIncarcare}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(`ANAF status check failed: ${response.status}`);
  }
  return response.json();
}

/**
 * Download ANAF response ZIP.
 * Must be called from Edge Function (CORS blocked in browser).
 */
export async function downloadAnafResponse(
  idDescarcare: string,
  token: string,
  isTest = false
): Promise<Blob> {
  const baseUrl = isTest ? ANAF_TEST : ANAF_PROD;
  const response = await fetch(`${baseUrl}/descarcare?id=${idDescarcare}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(`ANAF download failed: ${response.status}`);
  }
  return response.blob();
}

/**
 * Get the correct base URL based on test mode.
 */
export function getAnafBaseUrl(isTest: boolean): string {
  return isTest ? ANAF_TEST : ANAF_PROD;
}
