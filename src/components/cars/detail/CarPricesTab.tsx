import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { DollarSign } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useCurrencyFormat } from '@/contexts/CurrencyContext';
import { supabase } from '@/integrations/supabase/client';

interface CarPricesTabProps {
  carId: string;
}

export function CarPricesTab({ carId }: CarPricesTabProps) {
  const fmt = useCurrencyFormat();

  const { data: priceHistory = [] } = useQuery({
    queryKey: ['car-price-history', carId],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          // Table not yet in generated types — will be added after migration is applied
          .from('car_price_history' as 'cars')
          .select('id, old_price, new_price, price_field, changed_at, changed_by')
          .eq('car_id', carId)
          .order('changed_at', { ascending: false });
        if (error) return [];
        return data || [];
      } catch {
        return [];
      }
    },
    enabled: !!carId,
    retry: false,
  });

  return (
    <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <CardHeader className="shrink-0">
        <CardTitle className="text-base flex items-center gap-2">
          <DollarSign className="h-4 w-4" />
          Istoric Modificari Pret
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 overflow-auto">
        {priceHistory.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            Nicio modificare de pret inregistrata.
          </p>
        ) : (
          <div className="space-y-3">
            {priceHistory.map((entry: any) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-md border p-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground line-through">
                      {fmt(entry.old_price)}
                    </span>
                    <span className="text-sm">&rarr;</span>
                    <span className="text-sm font-medium">{fmt(entry.new_price)}</span>
                    {entry.old_price && entry.new_price && (
                      <Badge
                        variant="outline"
                        className={`text-xs ${entry.new_price > entry.old_price ? 'text-red-600' : 'text-green-600'}`}
                      >
                        {entry.new_price > entry.old_price ? '+' : ''}
                        {Math.round(((entry.new_price - entry.old_price) / entry.old_price) * 100)}%
                      </Badge>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground shrink-0">
                  {format(new Date(entry.changed_at), 'dd MMM yyyy, HH:mm', { locale: ro })}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
