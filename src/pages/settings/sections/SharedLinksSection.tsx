import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { differenceInDays, format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Car as CarIcon, Copy, Eye, GitCompareArrows, Loader2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

type ShareType = 'car' | 'comparison';

interface UnifiedShare {
  id: string;
  type: ShareType;
  token: string;
  label: string;
  views_count: number;
  expires_at: string | null;
  created_at: string;
  creator_name: string | null;
}

function buildShareUrl(type: ShareType, token: string): string {
  const segment = type === 'car' ? 'masina' : 'comparare';
  return `${window.location.origin}/partajare/${segment}/${token}`;
}

function formatExpiry(expiresAt: string | null): string {
  if (!expiresAt) return 'Niciodată';
  const days = differenceInDays(new Date(expiresAt), new Date());
  if (days < 0) return 'Expirat';
  if (days === 0) return 'Expiră azi';
  if (days === 1) return 'Expiră mâine';
  return `Expiră în ${days} zile`;
}

export default function SharedLinksSection() {
  const { dealershipId } = useAuth();
  const queryClient = useQueryClient();
  const [pendingDelete, setPendingDelete] = useState<UnifiedShare | null>(null);

  const queryKey = queryKeys.sharedLinks(dealershipId);

  const { data: shares = [], isLoading } = useQuery({
    queryKey,
    enabled: !!dealershipId,
    queryFn: async (): Promise<UnifiedShare[]> => {
      // Fetch both share types in parallel; RLS scopes to dealership.
      const [carShares, comparisonShares] = await Promise.all([
        supabase
          .from('car_shares')
          .select(
            'id, token, views_count, expires_at, created_at, created_by, car_id, cars:car_id(make, model, year)'
          )
          .order('created_at', { ascending: false }),
        supabase
          .from('comparison_shares')
          .select('id, token, views_count, expires_at, created_at, created_by, car_ids, label')
          .order('created_at', { ascending: false }),
      ]);

      if (carShares.error) throw carShares.error;
      if (comparisonShares.error) throw comparisonShares.error;

      // Resolve comparison car_ids → display names via a single batched cars lookup
      const allComparisonCarIds = Array.from(
        new Set((comparisonShares.data ?? []).flatMap((s) => s.car_ids ?? []))
      );

      let nameById = new Map<string, string>();
      if (allComparisonCarIds.length > 0) {
        const { data: cars } = await supabase
          .from('cars')
          .select('id, make, model, year')
          .in('id', allComparisonCarIds);
        nameById = new Map((cars ?? []).map((c) => [c.id, `${c.make} ${c.model} ${c.year}`]));
      }

      // Batch resolve created_by → full_name (no FK between *_shares.created_by and profiles).
      const allCreatorIds = Array.from(
        new Set([
          ...(carShares.data ?? []).map((s) => s.created_by).filter((v): v is string => !!v),
          ...(comparisonShares.data ?? []).map((s) => s.created_by).filter((v): v is string => !!v),
        ])
      );

      let creatorById = new Map<string, string>();
      if (allCreatorIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', allCreatorIds);
        creatorById = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
      }

      const carRows: UnifiedShare[] = (carShares.data ?? []).map((s) => {
        const car = (s.cars ?? null) as { make: string; model: string; year: number } | null;
        return {
          id: s.id,
          type: 'car',
          token: s.token,
          label: car ? `${car.make} ${car.model} ${car.year}` : 'Mașină ștearsă',
          views_count: s.views_count,
          expires_at: s.expires_at,
          created_at: s.created_at,
          creator_name: s.created_by ? (creatorById.get(s.created_by) ?? null) : null,
        };
      });

      const comparisonRows: UnifiedShare[] = (comparisonShares.data ?? []).map((s) => {
        const carNames = (s.car_ids ?? [])
          .map((id) => nameById.get(id))
          .filter((n): n is string => Boolean(n));
        const label = s.label || carNames.join(' vs ') || 'Comparație';
        return {
          id: s.id,
          type: 'comparison',
          token: s.token,
          label,
          views_count: s.views_count,
          expires_at: s.expires_at,
          created_at: s.created_at,
          creator_name: s.created_by ? (creatorById.get(s.created_by) ?? null) : null,
        };
      });

      return [...carRows, ...comparisonRows].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (share: UnifiedShare) => {
      if (!dealershipId) throw new Error('Nu ești autentificat');
      const table = share.type === 'car' ? 'car_shares' : 'comparison_shares';
      const { error } = await supabase
        .from(table)
        .delete()
        .eq('id', share.id)
        .eq('dealership_id', dealershipId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      toast.success('Link șters definitiv');
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : 'Nu s-a putut șterge linkul');
    },
  });

  const handleCopy = async (share: UnifiedShare) => {
    const url = buildShareUrl(share.type, share.token);
    if (!navigator.clipboard) {
      toast.error('Clipboard nu este disponibil');
      return;
    }
    await navigator.clipboard.writeText(url);
    toast.success('Link copiat');
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Linkuri partajate</h2>
        <p className="text-sm text-muted-foreground">
          Linkurile expiră automat după 14 zile și sunt șterse din baza de date. Ștergerea manuală
          este definitivă.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : shares.length === 0 ? (
        <div className="rounded-md border border-dashed py-12 text-center">
          <p className="text-sm text-muted-foreground">
            Niciun link activ. Generează unul din pagina unei mașini sau din comparare.
          </p>
        </div>
      ) : (
        <div className="rounded-md border">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50">
              <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2 font-medium">Tip</th>
                <th className="px-3 py-2 font-medium">Conținut</th>
                <th className="px-3 py-2 font-medium">Creat de</th>
                <th className="px-3 py-2 font-medium">Generat</th>
                <th className="px-3 py-2 font-medium">Expirare</th>
                <th className="px-3 py-2 text-center font-medium">Vizualizări</th>
                <th className="px-3 py-2 text-right font-medium">Acțiuni</th>
              </tr>
            </thead>
            <tbody>
              {shares.map((share) => (
                <tr key={`${share.type}-${share.id}`} className="border-b last:border-0">
                  <td className="px-3 py-2">
                    {share.type === 'car' ? (
                      <Badge variant="outline" className="gap-1">
                        <CarIcon className="h-3 w-3" />
                        Mașină
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="gap-1">
                        <GitCompareArrows className="h-3 w-3" />
                        Comparație
                      </Badge>
                    )}
                  </td>
                  <td className="px-3 py-2 font-medium">{share.label}</td>
                  <td className="px-3 py-2 text-muted-foreground">{share.creator_name ?? '—'}</td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {format(new Date(share.created_at), 'dd MMM yyyy', { locale: ro })}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {formatExpiry(share.expires_at)}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Eye className="h-3.5 w-3.5" />
                      {share.views_count}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => handleCopy(share)}
                        title="Copiază link"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setPendingDelete(share)}
                        title="Șterge link"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ștergi linkul definitiv?</AlertDialogTitle>
            <AlertDialogDescription>
              Linkul pentru „{pendingDelete?.label}" va fi șters din baza de date și nu mai poate fi
              accesat. Această acțiune este ireversibilă.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (pendingDelete) {
                  deleteMutation.mutate(pendingDelete);
                  setPendingDelete(null);
                }
              }}
            >
              Șterge definitiv
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
