// Mobile/tablet card renderer for the test-drives list.
import { Clock, FileSignature, MapPin, Timer, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { TestDriveWithRelations } from '@/features/test-drives/hooks/useTestDrives';
import { cn } from '@/lib/utils';
import { TestDriveActionsDropdown } from './TestDriveActionsDropdown';

const STATUS_OPTIONS = [
  { value: 'scheduled', label: 'Programat' },
  { value: 'completed', label: 'Finalizat' },
  { value: 'cancelled', label: 'Anulat' },
  { value: 'no_show', label: 'Neprezentat' },
];

const statusTriggerClass = (status: string | null) => {
  switch (status) {
    case 'completed':
      return 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800';
    case 'cancelled':
      return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800';
    case 'no_show':
      return 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
    default:
      return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
  }
};

const getStatusBadge = (status: string | null) => {
  switch (status) {
    case 'cancelled':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
        >
          Anulat
        </Badge>
      );
    case 'completed':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
        >
          Finalizat
        </Badge>
      );
    case 'no_show':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700"
        >
          Neprezentat
        </Badge>
      );
    default:
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800"
        >
          Programat
        </Badge>
      );
  }
};

interface TestDrivesMobileCardsProps {
  testDrives: TestDriveWithRelations[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onView: (td: TestDriveWithRelations) => void;
  onEdit: (td: TestDriveWithRelations) => void;
  onStatusChange: (id: string, status: string) => void;
  onCompleteKm?: (td: TestDriveWithRelations) => void;
  onDelete?: (td: TestDriveWithRelations) => void;
  getCustomerName: (customer: TestDriveWithRelations['customer']) => string;
  getTestDriveTitle: (td: TestDriveWithRelations) => string;
  getAgentName: (agent: TestDriveWithRelations['agent']) => string;
  formatDate: (dateStr: string | null) => string;
  formatTime: (dateStr: string | null) => string;
}

export const TestDrivesMobileCards = ({
  testDrives,
  selectedIds,
  onToggleSelect,
  onView,
  onEdit,
  onStatusChange,
  onCompleteKm,
  onDelete,
  getCustomerName,
  getTestDriveTitle,
  getAgentName,
  formatDate,
  formatTime,
}: TestDrivesMobileCardsProps) => {
  return (
    <div className="grid gap-3 lg:hidden">
      {testDrives.map((td) => (
        <Card key={td.id} className={cn('p-4', selectedIds.has(td.id) && 'ring-2 ring-primary')}>
          <div className="flex items-start justify-between gap-3">
            <Checkbox
              checked={selectedIds.has(td.id)}
              onCheckedChange={() => onToggleSelect(td.id)}
              onClick={(e) => e.stopPropagation()}
              className="mt-1 shrink-0"
              aria-label={`Selectează test drive pentru ${getCustomerName(td.customer)}`}
            />
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  className="font-medium text-sm cursor-pointer hover:underline text-left"
                  onClick={(e) => {
                    e.stopPropagation();
                    onView(td);
                  }}
                >
                  {getTestDriveTitle(td)}
                </button>
                {getStatusBadge(td.status)}
              </div>

              <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                {td.test_drive_date && (
                  <div className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDate(td.test_drive_date)} {formatTime(td.test_drive_date)}
                  </div>
                )}
                {td.test_drive_duration && (
                  <div className="flex items-center gap-1">
                    <Timer className="h-3.5 w-3.5" />
                    {td.test_drive_duration} min
                  </div>
                )}
                {/* Acordul emis. Filtrul „Acord" merge pe ambele randări; dacă
                    numărul s-ar vedea doar pe ecranul mare, un agent care
                    lucrează de pe telefon ar filtra pe încredere. */}
                {td.acordNumar && (
                  <div className="flex items-center gap-1 text-sky-700 dark:text-sky-400">
                    <FileSignature className="h-3.5 w-3.5" />
                    Acord {td.acordNumar}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 flex-wrap text-xs text-muted-foreground">
                {td.agent && (
                  <div className="flex items-center gap-1">
                    <User className="h-3.5 w-3.5" />
                    {getAgentName(td.agent)}
                  </div>
                )}
                {td.test_drive_route && (
                  <div className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    <span className="truncate max-w-[150px]">{td.test_drive_route}</span>
                  </div>
                )}
              </div>

              {/* Mobile status select */}
              <div onClick={(e) => e.stopPropagation()}>
                <Select
                  value={td.status || 'scheduled'}
                  onValueChange={(val) => onStatusChange(td.id, val)}
                >
                  <SelectTrigger
                    className={cn(
                      'h-7 w-[140px] text-xs font-medium',
                      statusTriggerClass(td.status)
                    )}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="[&_*]:!text-xs">
                    {STATUS_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              <TestDriveActionsDropdown
                testDrive={td}
                onView={onView}
                onEdit={() => onEdit(td)}
                onStatusChange={onStatusChange}
                onCompleteKm={onCompleteKm}
                onDelete={onDelete}
              />
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
};
