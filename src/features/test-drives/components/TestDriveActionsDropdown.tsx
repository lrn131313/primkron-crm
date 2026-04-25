import {
  Car,
  Eye,
  FilePlus,
  Gauge,
  Handshake,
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
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';

const statusOptions = [
  { value: 'scheduled', label: 'Programat' },
  { value: 'completed', label: 'Finalizat' },
  { value: 'cancelled', label: 'Anulat' },
  { value: 'no_show', label: 'Neprezentat' },
];

interface TestDriveActionsDropdownProps {
  testDrive: TestDriveWithRelations;
  onView: (testDrive: TestDriveWithRelations) => void;
  onEdit?: () => void;
  onStatusChange?: (id: string, status: string) => void;
  onCompleteKm?: (testDrive: TestDriveWithRelations) => void;
  onDelete?: (testDrive: TestDriveWithRelations) => void;
}

export const TestDriveActionsDropdown = ({
  testDrive,
  onView,
  onEdit,
  onStatusChange,
  onCompleteKm,
  onDelete,
}: TestDriveActionsDropdownProps) => {
  const navigate = useNavigate();
  const isCancelled = testDrive.status === 'cancelled';
  const isNoShow = testDrive.status === 'no_show';
  const canCompleteKm = !isCancelled && !isNoShow && testDrive.test_drive_km_end == null;
  const currentStatus = testDrive.status || 'scheduled';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" size="icon" className="h-8 w-8">
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {onCompleteKm &&
          !isCancelled &&
          !isNoShow &&
          (testDrive.test_drive_km_end != null ? (
            <DropdownMenuItem disabled>
              <Gauge className="h-4 w-4 mr-2" />
              KM Final completat ✓
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                onCompleteKm(testDrive);
              }}
            >
              <Gauge className="h-4 w-4 mr-2" />
              Completează KM Final
            </DropdownMenuItem>
          ))}

        {testDrive.customer_id && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              navigate(
                `/documente/generator?customerId=${testDrive.customer_id}${testDrive.car_id ? `&carId=${testDrive.car_id}` : ''}`
              );
            }}
          >
            <FilePlus className="h-4 w-4 mr-2" />
            Generare Acord
          </DropdownMenuItem>
        )}

        {testDrive.customer_id && testDrive.status === 'completed' && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              navigate(
                `/pipeline/oportunitati/nou?customerId=${testDrive.customer_id}${testDrive.car_id ? `&carId=${testDrive.car_id}` : ''}`
              );
            }}
          >
            <Handshake className="h-4 w-4 mr-2" />
            Convertește în deal
          </DropdownMenuItem>
        )}

        {testDrive.customer_id && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/clienti/${testDrive.customer_id}`);
            }}
          >
            <User className="h-4 w-4 mr-2" />
            Vezi client
          </DropdownMenuItem>
        )}

        {testDrive.car_id && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/masini?carId=${testDrive.car_id}`);
            }}
          >
            <Car className="h-4 w-4 mr-2" />
            Vezi mașină
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onClick={(e) => {
            e.stopPropagation();
            onView(testDrive);
          }}
        >
          <Eye className="h-4 w-4 mr-2" />
          Detalii
        </DropdownMenuItem>

        {onEdit && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
          >
            <Pencil className="h-4 w-4 mr-2" />
            Editează
          </DropdownMenuItem>
        )}

        {onStatusChange && (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger onClick={(e) => e.stopPropagation()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Schimbă status
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent>
                {statusOptions
                  .filter((o) => o.value !== currentStatus)
                  .map((o) => (
                    <DropdownMenuItem
                      key={o.value}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStatusChange(testDrive.id, o.value);
                      }}
                    >
                      {o.label}
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
        )}

        {onDelete && (
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onDelete(testDrive);
            }}
            className="text-destructive focus:text-destructive"
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Șterge
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
