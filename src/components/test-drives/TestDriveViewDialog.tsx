import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Calendar,
  Car,
  CircleDot,
  Clock,
  Gauge,
  type LucideIcon,
  MapPin,
  StickyNote,
  ThumbsUp,
  User as UserIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import type { TestDriveWithRelations } from '@/hooks/useAllTestDrives';

const EMPTY = '—';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return EMPTY;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return format(d, fmt, { locale: ro });
};

const getStatusBadge = (status: string | null) => {
  switch (status) {
    case 'in_progress':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800"
        >
          În desfășurare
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
    case 'cancelled':
      return (
        <Badge
          variant="outline"
          className="rounded-md bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300 dark:border-red-800"
        >
          Anulat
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

interface TestDriveViewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  testDrive: TestDriveWithRelations | null;
}

function DetailRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
      <div className="grid grid-cols-[120px_1fr] gap-2 flex-1 min-w-0">
        <span className="text-sm text-muted-foreground font-medium">{label}</span>
        <span className="text-sm text-foreground">{children}</span>
      </div>
    </div>
  );
}

export function TestDriveViewDialog({ open, onOpenChange, testDrive }: TestDriveViewDialogProps) {
  if (!testDrive) return null;

  const td = testDrive;

  // Car label
  const carLabel = td.car
    ? `${td.car.make} ${td.car.model} (${td.car.year})${td.car.stock_number ? ` · #${td.car.stock_number}` : ''}`
    : EMPTY;

  // Agent label
  const agentLabel = td.agent
    ? td.agent.full_name ||
      `${td.agent.first_name || ''} ${td.agent.last_name || ''}`.trim() ||
      EMPTY
    : EMPTY;

  // KM values
  const kmStart = td.test_drive_km_start;
  const kmEnd = td.test_drive_km_end;
  const kmDriven = kmStart != null && kmEnd != null ? kmEnd - kmStart : null;

  // Interested
  const interestedLabel =
    td.test_drive_interested === true ? 'Da' : td.test_drive_interested === false ? 'Nu' : EMPTY;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md [&>*]:min-w-0">
        <DialogHeader className="pb-0">
          <DialogTitle className="text-lg font-semibold">Detalii Test Drive</DialogTitle>
        </DialogHeader>

        <Separator />

        <div className="space-y-0 -mt-1">
          <DetailRow icon={CircleDot} label="Status">
            {getStatusBadge(td.status)}
          </DetailRow>

          <DetailRow icon={Calendar} label="Data și ora">
            {safeFormat(td.test_drive_date, 'dd MMMM yyyy, HH:mm')}
          </DetailRow>

          <DetailRow icon={Car} label="Mașină">
            {carLabel}
          </DetailRow>

          <DetailRow icon={UserIcon} label="Agent">
            {agentLabel}
          </DetailRow>

          <DetailRow icon={MapPin} label="Rută">
            {td.test_drive_route || EMPTY}
          </DetailRow>

          <DetailRow icon={Clock} label="Durată">
            {td.test_drive_duration ? `${td.test_drive_duration} minute` : EMPTY}
          </DetailRow>

          <Separator className="my-1" />

          <DetailRow icon={Gauge} label="KM start">
            {kmStart != null ? kmStart.toLocaleString('ro-RO') : EMPTY}
          </DetailRow>

          <DetailRow icon={Gauge} label="KM final">
            {kmEnd != null ? kmEnd.toLocaleString('ro-RO') : EMPTY}
          </DetailRow>

          {kmDriven != null && (
            <DetailRow icon={Gauge} label="KM parcurși">
              <span className="font-medium">{kmDriven.toLocaleString('ro-RO')} km</span>
            </DetailRow>
          )}

          <Separator className="my-1" />

          <DetailRow icon={ThumbsUp} label="Interesat">
            {interestedLabel === 'Da' ? (
              <span className="text-emerald-700 font-medium">Da</span>
            ) : interestedLabel === 'Nu' ? (
              <span className="text-red-600 font-medium">Nu</span>
            ) : (
              EMPTY
            )}
          </DetailRow>

          <DetailRow icon={StickyNote} label="Note">
            {td.notes ? <span className="whitespace-pre-wrap break-words">{td.notes}</span> : EMPTY}
          </DetailRow>
        </div>

        <Separator />

        <p className="text-xs text-muted-foreground text-right">
          Creat la: {safeFormat(td.created_at, 'dd.MM.yyyy, HH:mm')}
        </p>
      </DialogContent>
    </Dialog>
  );
}
