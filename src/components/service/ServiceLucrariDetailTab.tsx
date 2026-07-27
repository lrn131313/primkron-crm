import { Package, Plus, Wrench } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { SERVICE_ITEM_TYPES, type ServiceOrderWithRelations } from '@/hooks/useServiceOrders';

/**
 * Pozițiile de service (`service_items`, `service_parts`) sunt în moneda
 * COMENZII — `service_orders.currency`. Formatterul scria „RON" fix, deci o
 * comandă în euro își afișa toate liniile și subtotalurile ca lei.
 */
const formatCurrency = (value: number, currency: 'RON' | 'EUR') =>
  new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

interface ServiceLucrariDetailTabProps {
  order: ServiceOrderWithRelations;
  itemCount: number;
  partCount: number;
  computedTotal: number;
}

export function ServiceLucrariDetailTab({
  order,
  itemCount,
  partCount,
  computedTotal,
}: ServiceLucrariDetailTabProps) {
  const navigate = useNavigate();
  // Moneda vine de pe comandă, nu e presupusă. `'RON'` doar când rândul n-o are.
  const monedaComenzii: 'RON' | 'EUR' = order.currency === 'EUR' ? 'EUR' : 'RON';

  return (
    <div className="space-y-5">
      {/* Manoperă */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Wrench className="h-4 w-4 text-primary" />
            Manoperă ({itemCount})
          </h3>
          <Button size="xs" onClick={() => navigate(`/service/${order.id}/editare?tab=lucrari`)}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Lucrare
          </Button>
        </div>
        {itemCount > 0 ? (
          <div className="rounded-md border overflow-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
                  <TableHead className="text-xs uppercase tracking-wider">Descriere</TableHead>
                  <TableHead className="w-[100px] text-xs uppercase tracking-wider">Tip</TableHead>
                  <TableHead className="w-[70px] text-right text-xs uppercase tracking-wider">
                    Cant.
                  </TableHead>
                  <TableHead className="w-[100px] text-right text-xs uppercase tracking-wider">
                    Preț unit.
                  </TableHead>
                  <TableHead className="w-[110px] text-right text-xs uppercase tracking-wider">
                    Total
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.service_items?.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-xs font-medium">{item.description}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {SERVICE_ITEM_TYPES.find((t) => t.value === item.item_type)?.label ||
                        item.item_type}
                    </TableCell>
                    <TableCell className="text-right text-xs">{item.quantity}</TableCell>
                    <TableCell className="text-right text-xs">
                      {formatCurrency(item.unit_price, monedaComenzii)}
                    </TableCell>
                    <TableCell className="text-right text-xs font-medium">
                      {formatCurrency(item.total_price, monedaComenzii)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Wrench className="h-12 w-12 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Nicio lucrare adăugată.</p>
          </div>
        )}
        <div className="flex justify-end pt-3 text-sm font-semibold">
          Subtotal Manoperă: {formatCurrency(order.labor_total || 0, monedaComenzii)}
        </div>
      </div>

      {/* Piese */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Package className="h-4 w-4 text-primary" />
            Piese ({partCount})
          </h3>
          <Button size="xs" onClick={() => navigate(`/service/${order.id}/editare?tab=piese`)}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Piesă
          </Button>
        </div>
        {partCount > 0 ? (
          <div className="rounded-md border overflow-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
                  <TableHead className="text-xs uppercase tracking-wider">Denumire</TableHead>
                  <TableHead className="w-[70px] text-right text-xs uppercase tracking-wider">
                    Cant.
                  </TableHead>
                  <TableHead className="w-[100px] text-right text-xs uppercase tracking-wider">
                    Preț unit.
                  </TableHead>
                  <TableHead className="w-[110px] text-right text-xs uppercase tracking-wider">
                    Total
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.service_parts?.map((part) => (
                  <TableRow key={part.id}>
                    <TableCell className="text-xs font-medium">{part.part_name}</TableCell>
                    <TableCell className="text-right text-xs">{part.quantity}</TableCell>
                    <TableCell className="text-right text-xs">
                      {formatCurrency(part.unit_price, monedaComenzii)}
                    </TableCell>
                    <TableCell className="text-right text-xs font-medium">
                      {formatCurrency(part.total_price, monedaComenzii)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Package className="h-12 w-12 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Nicio piesă adăugată.</p>
          </div>
        )}
        <div className="flex justify-end pt-3 text-sm font-semibold">
          Subtotal Piese: {formatCurrency(order.parts_total || 0, monedaComenzii)}
        </div>
      </div>

      <Separator />
      <div className="flex justify-end text-lg font-bold">
        Total: {formatCurrency(computedTotal || 0, monedaComenzii)}
      </div>
    </div>
  );
}
