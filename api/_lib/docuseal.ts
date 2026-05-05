/**
 * D-U6 Slice 8b — DocuSeal API client.
 *
 * Thin typed wrapper around the self-hosted instance at
 * `https://semneaza.primkron.ro`. Used by:
 *   * `/api/contracts/:id/submit-to-docuseal` — server-side, with the
 *     full API key (sending_access scope).
 *   * Webhook receiver `/api/docuseal-webhook` — only needs to GET the
 *     submission to fetch the final signed PDF.
 *
 * The client never runs in the browser — DocuSeal API key must stay
 * server-only. This file is import-safe to use in Vercel functions and
 * Supabase edge functions.
 *
 * API reference: https://www.docuseal.com/docs/api
 */

export interface DocuSealConfig {
  baseUrl: string; // e.g. https://semneaza.primkron.ro
  apiKey: string;
}

export interface DocuSealSigner {
  name: string;
  email: string;
  phone?: string;
  /** External id we control — DocuSeal echoes it on webhooks. */
  external_id?: string;
}

export interface DocuSealCreateTemplateInput {
  name: string;
  /** Raw PDF bytes. */
  pdf: Uint8Array | Blob;
  /** Optional pre-defined fields. v1 ships with a single signature field placed at bottom-right of the last page (server-side default). */
  fields?: DocuSealField[];
}

export interface DocuSealField {
  name: string;
  type: 'signature' | 'date' | 'text' | 'initials' | 'cells';
  required: boolean;
  /** Default to last page if omitted. */
  page?: number;
  /** Position in PDF coordinates (origin top-left, units = pt). */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DocuSealTemplate {
  id: number;
  slug: string;
  name: string;
  fields: DocuSealField[];
  created_at: string;
}

export interface DocuSealCreateSubmissionInput {
  template_id: number;
  send_email: boolean;
  signers: Array<DocuSealSigner & { role?: string }>;
  /** Echoed back on webhooks so we can correlate to our contract row. */
  external_id?: string;
  /** When DocuSeal should expire the link. */
  expire_at?: string;
}

export interface DocuSealSubmission {
  id: number;
  slug: string;
  status: DocuSealSubmissionStatus;
  created_at: string;
  completed_at: string | null;
  audit_log_url: string | null;
  combined_document_url: string | null;
  submitters: Array<{
    id: number;
    email: string;
    name: string;
    status: string;
    sent_at: string | null;
    opened_at: string | null;
    completed_at: string | null;
  }>;
}

export type DocuSealSubmissionStatus =
  | 'pending'
  | 'sent'
  | 'opened'
  | 'completed'
  | 'expired'
  | 'declined';

class DocuSealError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = 'DocuSealError';
    this.status = status;
    this.body = body;
  }
}

export class DocuSealClient {
  private baseUrl: string;
  private apiKey: string;

  constructor({ baseUrl, apiKey }: DocuSealConfig) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        'X-Auth-Token': this.apiKey,
        Accept: 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    const text = await res.text();
    if (!res.ok) {
      let body: unknown = text;
      try {
        body = JSON.parse(text);
      } catch {
        // leave as text
      }
      throw new DocuSealError(`DocuSeal ${path} ${res.status}`, res.status, body);
    }
    return JSON.parse(text) as T;
  }

  /**
   * Upload a PDF and turn it into a single-signer template. The default
   * signature field is placed bottom-right of the last page (Slice 8b
   * v1 — full positioning UI deferred). Returns the new template id.
   */
  async createTemplateFromPdf(input: DocuSealCreateTemplateInput): Promise<DocuSealTemplate> {
    const form = new FormData();
    form.append('name', input.name);
    const blob =
      input.pdf instanceof Blob
        ? input.pdf
        : new Blob([input.pdf.slice().buffer as ArrayBuffer], { type: 'application/pdf' });
    form.append('files[]', blob, `${input.name}.pdf`);
    if (input.fields) {
      form.append('fields', JSON.stringify(input.fields));
    }
    return this.request<DocuSealTemplate>('/api/templates/pdf', {
      method: 'POST',
      body: form,
    });
  }

  /** Create a submission (signing session) — DocuSeal sends the email if send_email=true. */
  async createSubmission(input: DocuSealCreateSubmissionInput): Promise<DocuSealSubmission> {
    return this.request<DocuSealSubmission>('/api/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        template_id: input.template_id,
        send_email: input.send_email,
        external_id: input.external_id,
        expire_at: input.expire_at,
        submitters: input.signers.map((s) => ({
          email: s.email,
          name: s.name,
          phone: s.phone,
          role: s.role ?? 'Cumpărător',
          external_id: s.external_id,
        })),
      }),
    });
  }

  async getSubmission(id: number | string): Promise<DocuSealSubmission> {
    return this.request<DocuSealSubmission>(`/api/submissions/${id}`);
  }

  /** Download the signed PDF blob. Used by the webhook receiver to mirror it into Supabase Storage. */
  async downloadCombinedPdf(submission: DocuSealSubmission): Promise<Blob> {
    if (!submission.combined_document_url) {
      throw new DocuSealError('Submission has no combined document yet', 409, submission);
    }
    const res = await fetch(submission.combined_document_url, {
      headers: { 'X-Auth-Token': this.apiKey },
    });
    if (!res.ok) {
      throw new DocuSealError(
        `Combined PDF download failed (${res.status})`,
        res.status,
        await res.text()
      );
    }
    return res.blob();
  }
}

/**
 * Default field layout for a single-signer contract — bottom-right of
 * the last page. Coordinates are in PDF points (1/72 inch). A4 portrait
 * = 595 x 842 pt. Box: 200x60 pt placed 50pt from right and 80pt from
 * bottom of the page.
 */
export const DEFAULT_SIGNATURE_FIELD: DocuSealField = {
  name: 'Semnătură cumpărător',
  type: 'signature',
  required: true,
  x: 595 - 50 - 200,
  y: 842 - 80 - 60,
  w: 200,
  h: 60,
};

export { DocuSealError };
