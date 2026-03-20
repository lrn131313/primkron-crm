import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  Download,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import type { Car } from '@/hooks/useCars';
import { supabase } from '@/integrations/supabase/client';
import {
  generateCarSharePdf,
  type ShareCarData,
  type ShareDealershipData,
} from '@/lib/pdf/carSharePdf';

interface ShareCarDialogProps {
  car: Car;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface CarShare {
  id: string;
  token: string;
  is_active: boolean;
  views_count: number;
  expires_at: string | null;
  created_at: string;
}

function getShareUrl(token: string): string {
  return `${window.location.origin}/share/car/${token}`;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Link copiat!');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={handleCopy}>
      {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

export function ShareCarDialog({ car, open, onOpenChange }: ShareCarDialogProps) {
  const { dealershipId, user } = useAuth();
  const queryClient = useQueryClient();
  const [expiration, setExpiration] = useState<string>('none');
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const shareQueryKey = ['car-shares', car.id];

  // Fetch existing shares
  const { data: shares = [], isLoading } = useQuery({
    queryKey: shareQueryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('car_shares' as never)
        .select('id, token, is_active, views_count, expires_at, created_at')
        .eq('car_id', car.id)
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return (data as unknown as CarShare[]) || [];
    },
    enabled: open && !!car.id,
  });

  // Create share link
  const createMutation = useMutation({
    mutationFn: async () => {
      let expiresAt: string | null = null;
      if (expiration === '7d') {
        expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      } else if (expiration === '30d') {
        expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      }

      const { data, error } = await supabase
        .from('car_shares' as never)
        .insert({
          dealership_id: dealershipId,
          car_id: car.id,
          created_by: user?.id,
          expires_at: expiresAt,
        } as never)
        .select('id, token, is_active, views_count, expires_at, created_at')
        .single();

      if (error) throw error;
      return data as unknown as CarShare;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: shareQueryKey });
      toast.success('Link de partajare generat!');
    },
    onError: () => {
      toast.error('Eroare la generarea linkului');
    },
  });

  // Deactivate share
  const deactivateMutation = useMutation({
    mutationFn: async (shareId: string) => {
      const { error } = await supabase
        .from('car_shares' as never)
        .update({ is_active: false } as never)
        .eq('id', shareId as never);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: shareQueryKey });
      toast.success('Link dezactivat');
    },
  });

  // Generate PDF
  const handleDownloadPdf = async () => {
    setGeneratingPdf(true);
    try {
      // Fetch dealership data
      const { data: dealershipData } = await supabase
        .from('dealerships')
        .select('company_name, phone, email, address, city, county, logo_url')
        .eq('id', dealershipId!)
        .single();

      if (!dealershipData) throw new Error('Nu s-au gasit datele dealerului');

      const carData: ShareCarData = {
        make: car.make,
        model: car.model,
        year: car.year,
        price_eur: car.price_eur ?? null,
        price_ron: car.price_ron ?? null,
        mileage: car.mileage ?? null,
        fuel_type: car.fuel_type ?? null,
        transmission: car.transmission ?? null,
        engine: car.engine ?? null,
        engine_capacity_cc: car.engine_capacity_cc ?? null,
        horsepower: car.horsepower ?? null,
        color_exterior: car.color_exterior ?? null,
        body_type: car.body_type ?? null,
        doors: car.doors ?? null,
        seats: car.seats ?? null,
        drivetrain: car.drivetrain ?? null,
        vin: car.vin ?? null,
        features: car.features ?? null,
        primary_image_url: car.primary_image_url ?? null,
      };

      const dealership: ShareDealershipData = {
        company_name: dealershipData.company_name,
        phone: dealershipData.phone,
        email: dealershipData.email,
        address: dealershipData.address,
        city: dealershipData.city,
        county: dealershipData.county,
        logo_url: dealershipData.logo_url,
      };

      const blob = await generateCarSharePdf(carData, dealership);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${car.make}-${car.model}-${car.year}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('PDF descărcat!');
    } catch {
      toast.error('Eroare la generarea PDF-ului');
    } finally {
      setGeneratingPdf(false);
    }
  };

  // Share via email
  const handleShareEmail = (shareToken?: string) => {
    const url = shareToken ? getShareUrl(shareToken) : '';
    const subject = encodeURIComponent(`${car.make} ${car.model} (${car.year})`);
    const body = encodeURIComponent(
      `Buna ziua,\n\nVa prezentam vehiculul ${car.make} ${car.model} (${car.year}).\n\nVedeți detaliile aici: ${url}\n\nCu stima`
    );
    window.open(`mailto:?subject=${subject}&body=${body}`);
  };

  // Share via WhatsApp
  const handleShareWhatsApp = (shareToken?: string) => {
    const url = shareToken ? getShareUrl(shareToken) : '';
    const text = encodeURIComponent(
      `${car.make} ${car.model} (${car.year}) - Vedeti detaliile: ${url}`
    );
    window.open(`https://wa.me/?text=${text}`, '_blank');
  };

  const latestShare = shares[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            Distribuie {car.make} {car.model}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Generate new link */}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <span className="text-sm font-medium text-muted-foreground">Expirare link</span>
              <Select value={expiration} onValueChange={setExpiration}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Fara expirare</SelectItem>
                  <SelectItem value="7d">7 zile</SelectItem>
                  <SelectItem value="30d">30 zile</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={() => createMutation.mutate()}
              disabled={createMutation.isPending}
              className="shrink-0"
            >
              {createMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <Plus className="h-4 w-4 mr-1.5" />
              )}
              Genereaza link
            </Button>
          </div>

          {/* Existing links */}
          {isLoading ? (
            <div className="flex justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : shares.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-muted-foreground">Linkuri active</p>
              {shares.map((share) => (
                <div key={share.id} className="flex items-center gap-2 rounded-md border p-2">
                  <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-mono">{getShareUrl(share.token)}</p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{share.views_count} vizualizari</span>
                      {share.expires_at && (
                        <>
                          <span>&bull;</span>
                          <span>
                            Expira: {new Date(share.expires_at).toLocaleDateString('ro-RO')}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <CopyButton text={getShareUrl(share.token)} />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                    onClick={() => deactivateMutation.mutate(share.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-sm text-muted-foreground py-2">
              Niciun link activ. Genereaza unul mai sus.
            </p>
          )}

          {/* Action buttons */}
          <div className="grid grid-cols-2 gap-2 border-t pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadPdf}
              disabled={generatingPdf}
            >
              {generatingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
              ) : (
                <Download className="h-4 w-4 mr-1.5" />
              )}
              Descarca PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (latestShare) {
                  navigator.clipboard.writeText(getShareUrl(latestShare.token));
                  toast.success('Link copiat!');
                } else {
                  toast.info('Genereaza mai intai un link');
                }
              }}
            >
              <Copy className="h-4 w-4 mr-1.5" />
              Copiaza link
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleShareEmail(latestShare?.token)}
              disabled={!latestShare}
            >
              <Mail className="h-4 w-4 mr-1.5" />
              Trimite pe Email
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleShareWhatsApp(latestShare?.token)}
              disabled={!latestShare}
            >
              <MessageCircle className="h-4 w-4 mr-1.5" />
              Trimite pe WhatsApp
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
