/**
 * Romanian CUI/CIF validation and ANAF lookup utilities.
 *
 * - `validateCuiFormat` checks the format locally (2-10 digits, optional RO prefix).
 * - `checkCuiOnAnaf` calls the public ANAF web-service (no auth required) to
 *   verify whether a CUI is registered and retrieve company name + address.
 */

/**
 * Validate that a string looks like a valid Romanian CUI/CIF.
 * Accepts an optional "RO" prefix followed by 2-10 digits.
 */
export function validateCuiFormat(cui: string): boolean {
  if (!cui) return false;
  const cleaned = cui.trim().toUpperCase().replace(/^RO/, '');
  return /^\d{2,10}$/.test(cleaned);
}

export interface AnafCompanyResult {
  valid: boolean;
  name?: string;
  address?: string;
}

/**
 * Call the public ANAF TVA web-service to check whether a CUI is registered.
 * Returns company name and address when the CUI is found.
 *
 * Endpoint: POST https://webservicesp.anaf.ro/AsynchWebService/api/v8/ws/tva
 * Body:     [{ "cui": "<digits>", "data": "YYYY-MM-DD" }]
 *
 * This API is public, does not require authentication, and does not have CORS
 * restrictions so it can be called directly from the browser.
 */
export async function checkCuiOnAnaf(cui: string): Promise<AnafCompanyResult> {
  const cleaned = cui.trim().toUpperCase().replace(/^RO/, '');

  if (!validateCuiFormat(cui)) {
    return { valid: false };
  }

  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

  const response = await fetch('https://webservicesp.anaf.ro/AsynchWebService/api/v8/ws/tva', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([{ cui: cleaned, data: today }]),
  });

  if (!response.ok) {
    throw new Error(`ANAF API returned status ${response.status}`);
  }

  const data = await response.json();

  // The response shape is { cod: 200, message: "SUCCESS", found: [...] }
  const found = data?.found;
  if (!Array.isArray(found) || found.length === 0) {
    return { valid: false };
  }

  const entry = found[0];
  const generalData = entry?.date_generale;
  if (!generalData) {
    return { valid: false };
  }

  const name: string | undefined = generalData.denumire || undefined;
  const addressParts = [generalData.adresa_sediu_social, generalData.adresa].filter(Boolean);
  const address: string | undefined = addressParts.length > 0 ? addressParts[0] : undefined;

  return { valid: true, name, address };
}
