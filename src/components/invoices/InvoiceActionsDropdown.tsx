import { Eye, MoreVertical, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { Invoice } from '@/hooks/useInvoices';
import { canStorno } from '@/lib/stornoValidation';

interface InvoiceActionsDropdownProps {
  invoice: Invoice & { has_storno?: boolean };
  onView: (invoice: Invoice) => void;
  onEdit?: (invoice: Invoice) => void;
  onStorno: (invoice: Invoice & { has_storno?: boolean }) => void;
  onDelete: (invoice: Invoice) => void;
  triggerClassName?: string;
}

/**
 * Mirrors CustomerActionsDropdown — MoreVertical trigger + DropdownMenu with
 * Detalii / Editează / Emite Storno (conditional) / Șterge. Pairs with a
 * standalone Eye button in the row to match Customer's row-actions convention.
 */
export function InvoiceActionsDropdown({
  invoice,
  onView,
  onEdit,
  onStorno,
  onDelete,
  triggerClassName,
}: InvoiceActionsDropdownProps) {
  const navigate = useNavigate();
  const stornoCheck = canStorno({
    invoice_type: invoice.invoice_type,
    anaf_status: invoice.anaf_status,
    has_storno: invoice.has_storno ?? false,
  });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" size="icon" className={triggerClassName || 'h-8 w-8'}>
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onView(invoice);
          }}
        >
          <Eye className="h-4 w-4 mr-2" />
          Detalii
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            if (onEdit) onEdit(invoice);
            else navigate(`/facturi/${invoice.id}`);
          }}
        >
          <Pencil className="h-4 w-4 mr-2" />
          Editează
        </DropdownMenuItem>
        {stornoCheck.allowed && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                onStorno(invoice);
              }}
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              Emite Storno
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(invoice);
          }}
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Șterge
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
