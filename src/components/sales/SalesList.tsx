import { Copy, Eye, MoreHorizontal, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
          <Skeleton key={`skel-${i}`} className="h-16 w-full rounded-md" />
        ))}
      </div>
    );
  }

  if (sales.length === 0) {
    return (
      <div className="py-16 text-center">
        <div className="mx-auto w-fit rounded-full bg-muted p-4">
          <Plus className="h-12 w-12 text-muted-foreground" />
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
      {/* MOBILE CARDS */}
      <div className="lg:hidden grid gap-3">
        {sales.map((sale) => (
          <Card
            key={sale.id}
            className="p-4 cursor-pointer hover:bg-muted/50 transition-colors"
            onClick={() => onView(sale)}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium truncate">{getCustomerName(sale)}</div>
                <div className="text-sm text-muted-foreground truncate">{getCarLabel(sale)}</div>
                {sale.customer?.phone && (
                  <div className="text-xs text-muted-foreground">{sale.customer.phone}</div>
                )}
              </div>
              <SaleStatusBadge status={sale.status} />
            </div>
            <div className="flex items-center justify-between mt-3 pt-3 border-t">
              <div className="flex items-center gap-2">
                {sale.agent && (
                  <Avatar className="h-5 w-5">
                    <AvatarImage src={sale.agent.avatar_url || undefined} />
                    <AvatarFallback className="text-[8px]">
                      {getInitials(sale.agent.full_name)}
                    </AvatarFallback>
                  </Avatar>
                )}
                <span className="text-sm font-medium">
                  {sale.sale_price.toLocaleString('ro-RO')} RON
                </span>
              </div>
              <FinancialBadge financial={getFinancial(sale)} />
            </div>
          </Card>
        ))}
      </div>

      {/* DESKTOP TABLE */}
      <div className="hidden lg:block rounded-md border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40 [&>th]:py-2 [&>th]:text-xs [&>th]:font-medium">
              <TableHead className="w-[18%]">Client</TableHead>
              <TableHead className="w-[14%]">Mașină</TableHead>
              <TableHead className="w-[10%]">VIN</TableHead>
              <TableHead className="w-[12%]">Agent</TableHead>
              <TableHead className="w-[12%]">Status</TableHead>
              <TableHead className="w-[10%]">Plată</TableHead>
              <TableHead className="w-[10%] text-right">Sumă</TableHead>
              <TableHead className="w-[10%] text-right">Rest</TableHead>
              <TableHead className="w-[4%]" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {sales.map((sale) => (
              <TableRow key={sale.id} className="cursor-pointer" onClick={() => onView(sale)}>
                <TableCell>
                  <div className="font-medium text-sm truncate">{getCustomerName(sale)}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {sale.customer?.phone || ''}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="text-sm truncate">{getCarLabel(sale)}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {sale.car?.stock_number || ''}
                  </div>
                </TableCell>
                <TableCell>
                  {sale.car?.vin ? (
                    <button
                      type="button"
                      className="text-xs font-mono text-muted-foreground hover:text-foreground flex items-center gap-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigator.clipboard.writeText(sale.car?.vin || '');
                        toast.success('VIN copiat');
                      }}
                    >
                      {sale.car.vin.slice(-6)}
                      <Copy className="h-3 w-3" />
                    </button>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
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
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <SaleStatusBadge status={sale.status} />
                </TableCell>
                <TableCell>
                  <FinancialBadge financial={getFinancial(sale)} />
                </TableCell>
                <TableCell className="text-right text-sm font-medium">
                  {sale.sale_price.toLocaleString('ro-RO')}
                </TableCell>
                <TableCell
                  className={`text-right text-sm ${(sale.remaining_amount || 0) > 0 ? 'text-red-600 font-medium' : 'text-muted-foreground'}`}
                >
                  {(sale.remaining_amount || 0) > 0
                    ? (sale.remaining_amount || 0).toLocaleString('ro-RO')
                    : '0'}
                </TableCell>
                <TableCell>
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
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
