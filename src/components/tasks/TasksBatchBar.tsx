// Batch-action bar shown in the desktop table header when rows are selected.
import { CheckCircle2, Download, RefreshCw, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface TasksBatchBarProps {
  selectedCount: number;
  onClearSelection: () => void;
  onBatchComplete?: () => void;
  onBatchReassign?: () => void;
  onBatchDelete?: () => void;
  onBatchExport?: () => void;
}

export const TasksBatchBar = ({
  selectedCount,
  onClearSelection,
  onBatchComplete,
  onBatchReassign,
  onBatchDelete,
  onBatchExport,
}: TasksBatchBarProps) => {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-medium whitespace-nowrap">{selectedCount} selectați</span>
      {onBatchComplete && (
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-xs"
          onClick={onBatchComplete}
        >
          <CheckCircle2 className="h-3 w-3" />
          Finalizează
        </Button>
      )}
      {onBatchReassign && (
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-xs"
          onClick={onBatchReassign}
        >
          <RefreshCw className="h-3 w-3" />
          Reasignează
        </Button>
      )}
      {onBatchExport && (
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-xs"
          onClick={onBatchExport}
        >
          <Download className="h-3 w-3" />
          Export
        </Button>
      )}
      {onBatchDelete && (
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-xs text-destructive hover:text-destructive"
          onClick={onBatchDelete}
        >
          <Trash2 className="h-3 w-3" />
          Șterge
        </Button>
      )}
      <Button variant="ghost" size="sm" className="h-7 w-7 px-0" onClick={onClearSelection}>
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
};
