const ALLOWED_HOSTS = new Set([
  'rlimecnytanppzmgbtlp.supabase.co', // Supabase project storage
]);

/**
 * Fetches an image URL and converts to base64 data URI.
 * Only allows HTTPS URLs from trusted hosts (SSRF protection).
 */
export async function urlToBase64(url: string): Promise<string | null> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;

    // Allow any supabase.co subdomain or explicitly allowed hosts
    const isAllowed =
      parsed.hostname.endsWith('.supabase.co') || ALLOWED_HOSTS.has(parsed.hostname);
    if (!isAllowed) return null;

    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) return null;

    // Limit to 5MB to prevent memory exhaustion
    const contentLength = response.headers.get('content-length');
    if (contentLength && parseInt(contentLength, 10) > 5 * 1024 * 1024) return null;

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > 5 * 1024 * 1024) return null;

    const base64 = Buffer.from(buffer).toString('base64');
    const contentType = response.headers.get('content-type') || 'image/png';
    return `data:${contentType};base64,${base64}`;
  } catch {
    return null;
  }
}
