import type { DealershipChipData } from '@/hooks/useDocumentVariablesData';
import { buildDealershipFooterLines, hasDocumentChrome } from '@/lib/documentChrome';

/**
 * On-screen preview of the per-page PDF chrome (header logo + footer
 * identity block) so the dealer SEES the contract's letterhead while
 * editing the draft — not only after generating the PDF. Pure
 * presentation, never part of body_json/body_html.
 *
 * The PDF repeats the chrome on every page; here it renders once at the
 * top and once at the bottom of the editor sheet — enough to convey the
 * letterhead without per-page complexity. Skipped for chromeless types
 * (cvc_national) and when dealership data hasn't loaded.
 */

interface DocumentChromeBandProps {
  position: 'header' | 'footer';
  dealership: DealershipChipData | null | undefined;
  documentType: string;
}

export function DocumentChromeBand({
  position,
  dealership,
  documentType,
}: DocumentChromeBandProps) {
  if (!dealership || !hasDocumentChrome(documentType)) return null;

  if (position === 'header') {
    return (
      <div className="mb-6 flex items-center" data-document-chrome="header">
        {dealership.logo_url ? (
          <img
            src={dealership.logo_url}
            alt={dealership.company_name}
            className="max-h-10 max-w-[160px] object-contain"
          />
        ) : (
          <span className="text-sm font-bold text-foreground/80">{dealership.company_name}</span>
        )}
      </div>
    );
  }

  const footerLines = buildDealershipFooterLines(dealership);
  if (footerLines.length === 0 && !dealership.logo_url) return null;

  return (
    <div
      className="mt-8 pt-2 border-t border-border/50 flex flex-col items-center gap-0.5 text-center text-[9px] leading-snug text-muted-foreground"
      data-document-chrome="footer"
    >
      {dealership.logo_url && (
        <img
          src={dealership.logo_url}
          alt=""
          className="h-3.5 max-w-[54px] object-contain mb-0.5"
        />
      )}
      {footerLines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  );
}
