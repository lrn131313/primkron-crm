import {
  Car,
  CheckSquare,
  Eye,
  FileText,
  MoreVertical,
  Pencil,
  RefreshCw,
  Trash2,
  User,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { buildNewDocumentUrl } from '@/features/document-form/newDocumentUrl';
import { PIPELINE_STAGES, type PipelineDeal } from '@/hooks/usePipeline';

interface PipelineActionsDropdownProps {
  deal: PipelineDeal;
  onView?: (deal: PipelineDeal) => void;
  onEdit: (deal: PipelineDeal) => void;
  onDelete: (deal: PipelineDeal) => void;
  onStageChange?: (dealId: string, stage: string) => void;
  triggerClassName?: string;
}

export function PipelineActionsDropdown({
  deal,
  onView,
  onEdit,
  onDelete,
  onStageChange,
  triggerClassName,
}: PipelineActionsDropdownProps) {
  const navigate = useNavigate();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
        <Button
          variant="ghost"
          size="icon"
          className={triggerClassName || 'h-7 w-7'}
          aria-label="Deschide acțiunile lead-ului"
        >
          <MoreVertical className="h-3.5 w-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            // Until 2026-07-25 this sent `?dealId=`, which the document wizard
            // never read (and `contracts` has no deal_id column to link) — so
            // „Generează ofertă" opened an EMPTY form and the agent re-picked
            // the client and car the lead already knows. `expected_price` is
            // EUR, same unit as `contracts.sale_price`.
            navigate(
              buildNewDocumentUrl({
                type: 'oferta',
                customerId: deal.customer_id,
                carId: deal.car_id,
                salePrice: deal.expected_price,
              })
            );
          }}
        >
          <FileText className="h-4 w-4 mr-2" />
          Generează ofertă
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/sarcini/nou?dealId=${deal.id}`);
          }}
        >
          <CheckSquare className="h-4 w-4 mr-2" />
          Adaugă sarcină
        </DropdownMenuItem>

        {deal.customer_id && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              navigate(
                `/test-drive/nou?customerId=${deal.customer_id}${deal.car_id ? `&carId=${deal.car_id}` : ''}`
              );
            }}
          >
            <Car className="h-4 w-4 mr-2" />
            Programează test drive
          </DropdownMenuItem>
        )}

        {deal.customer_id && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/clienti/${deal.customer_id}`);
            }}
          >
            <User className="h-4 w-4 mr-2" />
            Vezi client
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />

        {onView && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onView(deal);
            }}
          >
            <Eye className="h-4 w-4 mr-2" />
            Detalii
          </DropdownMenuItem>
        )}

        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onEdit(deal);
          }}
        >
          <Pencil className="h-4 w-4 mr-2" />
          Editează
        </DropdownMenuItem>

        {onStageChange && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger onClick={(e) => e.stopPropagation()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Schimbă etapă
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent>
                {PIPELINE_STAGES.filter((stage) => stage.value !== deal.stage).map((stage) => (
                  <DropdownMenuItem
                    key={stage.value}
                    onClick={(e) => {
                      e.stopPropagation();
                      onStageChange(deal.id, stage.value);
                    }}
                  >
                    {stage.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
        )}

        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onDelete(deal);
          }}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Șterge
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
