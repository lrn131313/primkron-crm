import { Download, ImageOff, Loader2, Upload } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { useAdminSetDealerLogo } from '@/hooks/useAdminDealerDetail';

interface AdminDealerBrandingProps {
  dealershipId: string;
  logoUrl: string | null;
}

const ACCEPT = 'image/png,image/jpeg,image/jpg,image/webp';

/**
 * Admin-side branding section for a dealership detail (slice „Logo branding").
 * The admin can VIEW the logo (or a placeholder when none), OPEN/DOWNLOAD the
 * file (public bucket URL), and REPLACE it on the dealer's behalf — the new
 * logo flows straight to that dealer's documents (logo_url is the single PDF
 * logo source). Always rendered, unlike the old read-only thumbnail that only
 * showed when a logo existed.
 */
export function AdminDealerBranding({ dealershipId, logoUrl }: AdminDealerBrandingProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const setLogo = useAdminSetDealerLogo(dealershipId);

  return (
    <div className="py-5 px-3.5 border-b border-border last:border-b-0">
      <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">Branding</span>
      <p className="text-xs text-muted-foreground mt-0.5">
        Logo-ul folosit pe documentele generate ale dealerului.
      </p>

      <div className="mt-2 flex h-16 w-full max-w-[180px] items-center justify-center overflow-hidden rounded-md border border-border bg-white">
        {logoUrl ? (
          <img src={logoUrl} alt="Logo dealer" className="h-full w-auto object-contain" />
        ) : (
          <div className="flex flex-col items-center gap-1 text-muted-foreground">
            <ImageOff className="h-5 w-5" aria-hidden="true" />
            <span className="text-[10px]">Fără logo</span>
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        {logoUrl && (
          <Button variant="outline" size="sm" className="h-8" asChild>
            <a href={logoUrl} target="_blank" rel="noopener noreferrer" download>
              <Download className="mr-2 h-4 w-4" aria-hidden="true" />
              Deschide
            </a>
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          className="h-8"
          disabled={setLogo.isPending}
          onClick={() => inputRef.current?.click()}
        >
          {setLogo.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
          )}
          {logoUrl ? 'Înlocuiește' : 'Încarcă logo'}
        </Button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) setLogo.mutate(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}
