// Batch-action bar shown in the desktop table header when rows are selected.
import { ChevronDown, Download, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const CUSTOMER_STATUS_OPTIONS = [
  { value: 'nou', label: 'Nou' },
  { value: 'activ', label: 'Activ' },
  { value: 'client', label: 'Client' },
  { value: 'inactiv', label: 'Inactiv' },
  { value: 'de_recontactat', label: 'De recontactat' },
  { value: 'refuzat', label: 'Refuzat' },
];

interface CustomersBatchBarProps {
  selectedCount: number;
  onClearSelection: () => void;
  onBatchStatusChange?: (status: string) => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
}

export const CustomersBatchBar = ({
  selectedCount,
  onClearSelection,
  onBatchStatusChange,
  onBatchDelete,
  onBatchExport,
}: CustomersBatchBarProps) => {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-medium whitespace-nowrap">{selectedCount} selectați</span>
      {onBatchStatusChange && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-7 text-xs px-2 gap-1">
              Status
              <ChevronDown className="h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="text-xs">
            {CUSTOMER_STATUS_OPTIONS.map((o) => (
              <DropdownMenuItem
                key={o.value}
                className="text-xs"
                onSelect={() => onBatchStatusChange(o.value)}
              >
                {o.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {onBatchDelete && (
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs text-destructive hover:text-destructive"
          onClick={onBatchDelete}
        >
          <Trash2 className="h-3 w-3 mr-1" />
          Șterge
        </Button>
      )}
      {onBatchExport && (
        <Button variant="outline" size="sm" className="h-7 text-xs" onClick={onBatchExport}>
          <Download className="h-3 w-3 mr-1" />
          Export
        </Button>
      )}
      <Button variant="ghost" size="sm" className="h-7 w-7 px-0" onClick={onClearSelection}>
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
};
