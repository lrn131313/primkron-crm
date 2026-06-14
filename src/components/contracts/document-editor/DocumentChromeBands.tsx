import type { DealershipChipData } from '@/hooks/useDocumentVariablesData';
import { buildDealershipFooterLines, hasDocumentChrome } from '@/lib/documentChrome';
import { dealershipInitials, placeholderColor } from '@/lib/logoPlaceholder';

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
 *
 * When the dealership has no uploaded logo, a deterministic initials
 * monogram stands in (see logoPlaceholder.ts) — matching what the PDF
 * bakes in, so the preview stays faithful.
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
      <div className="mb-6 flex items-center gap-2.5" data-document-chrome="header">
        {dealership.logo_url ? (
          <img
            src={dealership.logo_url}
            alt={dealership.company_name}
            className="max-h-10 max-w-[160px] object-contain"
          />
        ) : (
          <>
            <PlaceholderBadge name={dealership.company_name} size={40} />
            <span className="text-sm font-bold text-foreground/80">{dealership.company_name}</span>
          </>
        )}
      </div>
    );
  }

  const footerLines = buildDealershipFooterLines(dealership);
  // No identity lines means the dealership has no company data at all — a
  // lone monogram would be meaningless, so skip the footer entirely.
  if (footerLines.length === 0) return null;

  return (
    <div
      className="mt-8 pt-2 border-t border-border/50 flex flex-col items-center gap-0.5 text-center text-[9px] leading-snug text-muted-foreground"
      data-document-chrome="footer"
    >
      {dealership.logo_url ? (
        <img
          src={dealership.logo_url}
          alt=""
          className="h-3.5 max-w-[54px] object-contain mb-0.5"
        />
      ) : (
        <PlaceholderBadge name={dealership.company_name} size={16} className="mb-0.5" />
      )}
      {footerLines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  );
}

/**
 * Initials-monogram badge — the on-screen twin of buildPlaceholderLogoSvg
 * in api/_pdf/utils/logoPlaceholder.ts. Fixed 64×64 viewBox scaled to
 * `size` px; initials centered via the dy baseline shift (more reliable
 * than dominant-baseline across renderers).
 */
function PlaceholderBadge({
  name,
  size,
  className,
}: {
  name: string;
  size: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={name}
      className={className}
    >
      <title>{name}</title>
      <rect width="64" height="64" rx="12" fill={placeholderColor(name)} />
      <text
        x="32"
        y="32"
        dy="0.35em"
        textAnchor="middle"
        fontFamily="Helvetica, Arial, sans-serif"
        fontSize="26"
        fontWeight="700"
        fill="#ffffff"
      >
        {dealershipInitials(name)}
      </text>
    </svg>
  );
}
