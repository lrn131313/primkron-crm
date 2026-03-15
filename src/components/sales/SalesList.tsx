import { Copy, Eye, MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import type { SaleWithRelations } from '@/hooks/useSales';
import { FinancialBadge, SaleStatusBadge } from './SaleStatusBadge';

interface SalesListProps {
  sales: SaleWithRelations[];
  isLoading: boolean;
  onView: (sale: SaleWithRelations) => void;
}

function getCustomerName(sale: SaleWithRelations) {
  if (!sale.customer) return '—';
  if (sale.customer.customer_type === 'business') return sale.customer.company_name || '—';
  return [sale.customer.first_name, sale.customer.last_name].filter(Boolean).join(' ') || '—';
}

function getCarLabel(sale: SaleWithRelations) {
  if (!sale.car) return '—';
  return `${sale.car.make} ${sale.car.model}`;
}

function getFinancial(sale: SaleWithRelations): string {
  return (sale.substatus as Record<string, string>)?.financial || 'unpaid';
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function SalesList({ sales, isLoading, onView }: SalesListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={`skeleton-${i}`} className="h-16 w-full rounded-md" />
        ))}
      </div>
    );
  }

  if (sales.length === 0) {
    return (
      <div className="py-16 text-center">
        <div className="mx-auto w-fit rounded-full bg-muted p-4">
          <Eye className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">Nicio vânzare</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Vânzările apar automat când un deal din Pipeline este câștigat.
        </p>
      </div>
    );
  }

  return (
    <>
      {/* MOBILE */}
      <div className="lg:hidden grid gap-3">
        {sales.map((sale) => (
          <button
            type="button"
            key={sale.id}
            className="rounded-md border bg-card p-4 text-left hover:bg-muted/50 transition-colors"
            onClick={() => onView(sale)}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium truncate">{getCustomerName(sale)}</div>
                <div className="text-sm text-muted-foreground truncate">{getCarLabel(sale)}</div>
              </div>
              <SaleStatusBadge status={sale.status} />
            </div>
            <div className="flex items-center justify-between mt-3">
              <div className="text-sm font-medium">
                {sale.sale_price.toLocaleString('ro-RO')} RON
              </div>
              <FinancialBadge financial={getFinancial(sale)} />
            </div>
          </button>
        ))}
      </div>

      {/* DESKTOP */}
      <div className="hidden lg:block rounded-md border">
        <table className="table-fixed w-full">
          <thead>
            <tr className="border-b bg-muted/40 [&>th]:py-2 [&>th]:px-4 [&>th]:text-left [&>th]:text-xs [&>th]:font-medium [&>th]:text-muted-foreground">
              <th className="w-[18%]">Client</th>
              <th className="w-[16%]">Mașină</th>
              <th className="w-[12%]">VIN</th>
              <th className="w-[12%]">Agent</th>
              <th className="w-[10%]">Status</th>
              <th className="w-[8%]">Plată</th>
              <th className="w-[10%] text-right">Sumă</th>
              <th className="w-[10%] text-right">Rest</th>
              <th className="w-[4%]" />
            </tr>
          </thead>
          <tbody>
            {sales.map((sale) => (
              <tr
                key={sale.id}
                className="border-b hover:bg-muted/50 cursor-pointer transition-colors [&>td]:py-3 [&>td]:px-4 [&>td]:align-middle"
                onClick={() => onView(sale)}
              >
                <td>
                  <div className="font-medium text-sm truncate">{getCustomerName(sale)}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {sale.customer?.phone || ''}
                  </div>
                </td>
                <td>
                  <div className="text-sm truncate">{getCarLabel(sale)}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {sale.car?.stock_number || ''}
                  </div>
                </td>
                <td>
                  {sale.car?.vin ? (
                    <button
                      type="button"
                      className="text-xs font-mono text-muted-foreground hover:text-foreground flex items-center gap-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigator.clipboard.writeText(sale.car?.vin!);
                        toast.success('VIN copiat');
                      }}
                    >
                      {sale.car.vin.slice(-6)}
                      <Copy className="h-3 w-3" />
                    </button>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </td>
                <td>
                  {sale.agent ? (
                    <div className="flex items-center gap-2">
                      <Avatar className="h-6 w-6">
                        <AvatarImage src={sale.agent.avatar_url || undefined} />
                        <AvatarFallback className="text-[10px]">
                          {getInitials(sale.agent.full_name)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm truncate">{sale.agent.full_name}</span>
                    </div>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  <SaleStatusBadge status={sale.status} />
                </td>
                <td>
                  <FinancialBadge financial={getFinancial(sale)} />
                </td>
                <td className="text-right text-sm font-medium">
                  {sale.sale_price.toLocaleString('ro-RO')}
                </td>
                <td
                  className={`text-right text-sm ${(sale.remaining_amount || 0) > 0 ? 'text-red-600 font-medium' : 'text-muted-foreground'}`}
                >
                  {(sale.remaining_amount || 0) > 0
                    ? `${(sale.remaining_amount || 0).toLocaleString('ro-RO')}`
                    : '0'}
                </td>
                <td>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => onView(sale)}>
                        <Eye className="h-4 w-4 mr-2" />
                        Detalii
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
