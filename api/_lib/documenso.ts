/**
 * D-U6 Slice 8b — Documenso self-hosted client.
 *
 * Thin typed wrapper around the v2 REST API at
 * `https://semneaza.primkron.ro`. Replaces the previous DocuSeal client
 * (community edition gates all programmatic template/submission
 * creation behind Pro). Documenso (AGPLv3) exposes the full document
 * lifecycle for free.
 *
 * Usage:
 *   * `/api/submit-to-docuseal.ts`  — server-side, authenticated with
 *     the API key, creates an envelope from a Chromium-rendered PDF.
 *   * `/api/docuseal-webhook.ts`    — receiver only needs `getDocument`
 *     + `downloadSignedPdf` to mirror the completed PDF into Supabase
 *     Storage.
 *
 * The client never runs in the browser — `DOCUMENSO_API_KEY` must stay
 * server-only.
 *
 * API reference: https://docs.documenso.com/developers/public-api
 */

export interface DocumensoConfig {
  baseUrl: string;
  apiKey: string;
}

export type DocumensoRecipientRole = 'CC' | 'SIGNER' | 'VIEWER' | 'APPROVER' | 'ASSISTANT';

export interface DocumensoRecipient {
  email: string;
  name: string;
  role?: DocumensoRecipientRole;
  signingOrder?: number;
}

export interface DocumensoFieldMeta {
  label?: string;
  required?: boolean;
}

export type DocumensoFieldType =
  | 'SIGNATURE'
  | 'FREE_SIGNATURE'
  | 'INITIALS'
  | 'NAME'
  | 'EMAIL'
  | 'DATE'
  | 'TEXT'
  | 'NUMBER'
  | 'CHECKBOX'
  | 'RADIO'
  | 'DROPDOWN';

export interface DocumensoField {
  recipientId: number;
  type: DocumensoFieldType;
  pageNumber: number;
  /** All values are percentages of page dimensions (0-100). */
  pageX: number;
  pageY: number;
  width: number;
  height: number;
  fieldMeta?: DocumensoFieldMeta & { type?: 'signature' };
}

export interface DocumensoCreateDocumentInput {
  title: string;
  /** Echoed on webhooks; used to correlate to our contracts row. */
  externalId?: string;
  pdf: Uint8Array | Blob;
  recipients: DocumensoRecipient[];
}

export interface DocumensoCreateDocumentResponse {
  envelopeId: string;
  /** Numeric document id used by the rest of the API. */
  id: number;
}

export interface DocumensoDistributeInput {
  documentId: number;
  subject?: string;
  message?: string;
  redirectUrl?: string;
  /**
   * Documenso v2 doesn't ship Romanian — closest fallback is `en`.
   * The signing UI is what the recipient sees; our subject/message
   * stay in Romanian regardless of this setting.
   */
  language?: 'en' | 'de' | 'fr' | 'es' | 'it' | 'nl' | 'pl' | 'pt-BR' | 'ja' | 'ko' | 'zh';
}

export interface DocumensoDocument {
  id: number;
  envelopeId: string;
  title: string;
  status: DocumensoDocumentStatus;
  externalId?: string | null;
  recipients: Array<{
    id: number;
    email: string;
    name: string;
    role: DocumensoRecipientRole;
    signingStatus: 'NOT_SIGNED' | 'SIGNED' | 'REJECTED';
    /** Random token; signing URL is `${baseUrl}/sign/${token}`. */
    token: string;
    signingUrl?: string | null;
    completedAt?: string | null;
  }>;
  createdAt: string;
  completedAt?: string | null;
}

export type DocumensoDocumentStatus = 'DRAFT' | 'PENDING' | 'COMPLETED' | 'REJECTED' | 'CANCELLED';

class DocumensoError extends Error {
  status: number;
  body: unknown;
  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = 'DocumensoError';
    this.status = status;
    this.body = body;
  }
}

export class DocumensoClient {
  private baseUrl: string;
  private apiKey: string;

  constructor({ baseUrl, apiKey }: DocumensoConfig) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api/v2${path}`, {
      ...init,
      headers: {
        // Documenso uses a bare value (no `Bearer ` prefix) on the
        // Authorization header; same convention as DocuSeal's `X-Auth-Token`.
        Authorization: this.apiKey,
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
      throw new DocumensoError(`Documenso ${path} ${res.status}`, res.status, body);
    }
    // DOC-S12 — some Documenso endpoints return 204 / empty bodies on
    // success (e.g. distribute, createFields). `JSON.parse('')` throws,
    // so guard with an empty-text short-circuit.
    return (text ? JSON.parse(text) : {}) as T;
  }

  /**
   * Upload a PDF + envelope metadata. Documenso stores the PDF and
   * returns a numeric `id` (and an `envelopeId` slug). The document
   * starts in `DRAFT` — call `distribute()` to send signing emails.
   */
  async createDocument(
    input: DocumensoCreateDocumentInput
  ): Promise<DocumensoCreateDocumentResponse> {
    const form = new FormData();
    // The `.slice().buffer as ArrayBuffer` pattern is required by strict
    // mode (Uint8Array<ArrayBufferLike> isn't a valid BlobPart) AND is
    // safe because the call site always passes a freshly-constructed
    // `new Uint8Array(...)`, never a Node Buffer view that would alias
    // the buffer pool.
    const blob =
      input.pdf instanceof Blob
        ? input.pdf
        : new Blob([input.pdf.slice().buffer as ArrayBuffer], { type: 'application/pdf' });
    // DOC-S16 — hardcode the multipart filename. The user-supplied title
    // travels in the JSON payload below; using it here would let quotes
    // / CRLF in the title break the multipart boundary.
    form.append('file', blob, 'document.pdf');
    form.append(
      'payload',
      JSON.stringify({
        title: input.title,
        externalId: input.externalId,
        recipients: input.recipients.map((r) => ({
          email: r.email,
          name: r.name,
          role: r.role ?? 'SIGNER',
          signingOrder: r.signingOrder,
        })),
      })
    );
    return this.request<DocumensoCreateDocumentResponse>('/document/create', {
      method: 'POST',
      body: form,
    });
  }

  /**
   * Place fields (signature boxes, etc.) on a draft document. Coordinates
   * are percentages of the page dimensions (0–100).
   */
  async createFields(documentId: number, fields: DocumensoField[]): Promise<unknown> {
    return this.request('/document/field/create-many', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentId, fields }),
    });
  }

  /**
   * Move the document from DRAFT to PENDING and send signing emails to
   * every recipient (when `distributionMethod = 'EMAIL'`).
   */
  async distribute(input: DocumensoDistributeInput): Promise<unknown> {
    return this.request('/document/distribute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentId: input.documentId,
        meta: {
          subject: input.subject,
          message: input.message,
          redirectUrl: input.redirectUrl,
          language: input.language ?? 'en',
          distributionMethod: 'EMAIL',
        },
      }),
    });
  }

  async getDocument(documentId: number): Promise<DocumensoDocument> {
    return this.request<DocumensoDocument>(`/document/${documentId}`);
  }

  /**
   * Download the signed (or original) PDF as a Blob. Used by the webhook
   * receiver to mirror the completed PDF into Supabase Storage.
   */
  async downloadPdf(documentId: number, version: 'signed' | 'original' = 'signed'): Promise<Blob> {
    const res = await fetch(
      `${this.baseUrl}/api/v2/document/${documentId}/download?version=${version}`,
      {
        headers: { Authorization: this.apiKey },
      }
    );
    if (!res.ok) {
      throw new DocumensoError(`Documenso download ${res.status}`, res.status, await res.text());
    }
    return res.blob();
  }
}

/**
 * Default placement of a single signature field on the last page,
 * bottom-right. Coordinates are percentages of the page (0-100). A
 * 30%-wide × 8%-tall box, anchored 65% across and 80% down — leaves
 * room for a printed line above it.
 */
export const DEFAULT_SIGNATURE_FIELD: Omit<DocumensoField, 'recipientId' | 'pageNumber'> = {
  type: 'SIGNATURE',
  pageX: 60,
  pageY: 82,
  width: 32,
  height: 8,
  fieldMeta: {
    label: 'Semnătură cumpărător',
    required: true,
    type: 'signature',
  },
};

export { DocumensoError };
