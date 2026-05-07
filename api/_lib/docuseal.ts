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

export interface DocuSealCreateTemplateFromHtmlInput {
  name: string;
  /**
   * Full HTML body with embedded `<signature-field>`, `<text-field>`,
   * `<date-field>`, etc. tags. DocuSeal renders the HTML to PDF on its
   * end — no client-side Chromium needed. Field tags are documented at
   * https://www.docuseal.com/guides/create-pdf-document-fillable-form-with-html-api
   */
  html: string;
  /** A4 portrait by default. */
  size?: 'A4' | 'Letter' | 'Legal' | 'Tabloid';
  /** Echoed on webhooks; lets us correlate to the contract row. */
  external_id?: string;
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
   * Send HTML to DocuSeal and let it render + create a template. Free in
   * the community edition (`/api/templates/pdf` is Pro-only). The HTML
   * must contain `<signature-field>`, `<text-field>`, etc. tags for the
   * fields. DocuSeal infers field positions from the rendered layout.
   */
  async createTemplateFromHtml(
    input: DocuSealCreateTemplateFromHtmlInput
  ): Promise<DocuSealTemplate> {
    return this.request<DocuSealTemplate>('/api/templates/html', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: input.name,
        html: input.html,
        size: input.size ?? 'A4',
        external_id: input.external_id,
      }),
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
 * HTML snippet appended at the end of the rendered contract body. DocuSeal
 * picks up the `<signature-field>` tag from the HTML and turns it into a
 * fillable signature widget on the rendered PDF.
 *
 * Block-level so it lands on its own row at the bottom of the document.
 * `role` matches the role we use in `createSubmission` so DocuSeal binds
 * the field to the cumpărător submitter automatically.
 */
export const SIGNATURE_FIELD_HTML = `
<div style="margin-top: 48px; padding-top: 16px; border-top: 1px solid #999;">
  <p style="font-size: 11px; margin: 0 0 8px 0; color: #444;">
    Semnătura cumpărătorului:
  </p>
  <signature-field
    name="Semnătură cumpărător"
    role="Cumpărător"
    required="true"
    style="width: 280px; height: 70px; display: block;">
  </signature-field>
</div>
`;

export { DocuSealError };
