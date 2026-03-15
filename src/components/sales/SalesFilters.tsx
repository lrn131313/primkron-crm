import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FINANCIAL_STATUSES, type SalesFilters as Filters, SALE_STATUSES } from '@/hooks/useSales';

interface SalesFiltersProps {
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
}

export function SalesFilters({ filters, onFiltersChange }: SalesFiltersProps) {
  const set = (partial: Partial<Filters>) => onFiltersChange({ ...filters, ...partial });
  const hasFilters = filters.status?.length || filters.financialStatus?.length || filters.search;

  return (
    <div className="flex flex-col sm:flex-row gap-2">
      <div className="relative flex-1">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Caută client, mașină, VIN..."
          value={filters.search || ''}
          onChange={(e) => set({ search: e.target.value })}
          className="pl-9 h-9"
        />
      </div>

      <Select
        value={filters.status?.[0] || 'all'}
        onValueChange={(v) => set({ status: v === 'all' ? undefined : [v] })}
      >
        <SelectTrigger className="w-full sm:w-[160px] h-9">
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Toate statusurile</SelectItem>
          {SALE_STATUSES.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={filters.financialStatus?.[0] || 'all'}
        onValueChange={(v) => set({ financialStatus: v === 'all' ? undefined : [v] })}
      >
        <SelectTrigger className="w-full sm:w-[150px] h-9">
          <SelectValue placeholder="Plată" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Toate plățile</SelectItem>
          {FINANCIAL_STATUSES.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasFilters && (
        <Button variant="ghost" size="sm" className="h-9" onClick={() => onFiltersChange({})}>
          <X className="h-4 w-4 mr-1" />
          Resetează
        </Button>
      )}
    </div>
  );
}
