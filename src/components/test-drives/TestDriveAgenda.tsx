import { format, isToday, isTomorrow, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Calendar, Car, ChevronDown, ChevronUp, Clock, Pencil, Phone } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { TestDriveWithRelations } from '@/hooks/useAllTestDrives';
import { cn } from '@/lib/utils';

interface TestDriveAgendaProps {
  testDrives: TestDriveWithRelations[];
  isLoading: boolean;
  onView: (testDrive: TestDriveWithRelations) => void;
  onEdit: (testDrive: TestDriveWithRelations) => void;
}

const getCustomerName = (customer: TestDriveWithRelations['customer']) => {
  if (!customer) return 'Client necunoscut';
  if (customer.customer_type === 'business') {
    return customer.company_name || customer.email;
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || customer.email;
};

const getDateLabel = (dateStr: string): string => {
  try {
    const d = parseISO(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    if (isToday(d)) return 'Azi';
    if (isTomorrow(d)) return 'Mâine';
    return format(d, 'EEE, d MMM', { locale: ro });
  } catch (error) {
  console.error("Caught error:", error);
    return '';
  }
};

export const TestDriveAgenda = ({
  testDrives,
  isLoading,
  onView,
  onEdit,
}: TestDriveAgendaProps) => {
  const [expanded, setExpanded] = useState(false);

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-md" />
        ))}
      </div>
    );
  }

  // Filter upcoming only
  const upcoming = testDrives
    .filter((td) => {
      if (!td.test_drive_date) return false;
      if (td.status === 'cancelled' || td.status === 'completed' || td.status === 'no_show')
        return false;
      try {
        const d = parseISO(td.test_drive_date);
        return !Number.isNaN(d.getTime()) && d >= new Date(new Date().setHours(0, 0, 0, 0));
      } catch (error) {
  console.error("Caught error:", error);
        return false;
      }
    })
    .sort((a, b) => {
      if (!a.test_drive_date) return 1;
      if (!b.test_drive_date) return -1;
      return new Date(a.test_drive_date).getTime() - new Date(b.test_drive_date).getTime();
    });

  if (upcoming.length === 0) {
    return (
      <div className="flex items-center justify-center py-6 text-center">
        <div className="space-y-1">
          <Calendar className="h-8 w-8 text-muted-foreground mx-auto" />
          <p className="text-sm text-muted-foreground">Nicio programare viitoare</p>
        </div>
      </div>
    );
  }

  const visible = expanded ? upcoming : upcoming.slice(0, 5);
  const hasMore = upcoming.length > 5;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {visible.map((td) => {
          const dateLabel = td.test_drive_date ? getDateLabel(td.test_drive_date) : '';
          const timeStr = td.test_drive_date
            ? (() => {
                try {
                  const d = parseISO(td.test_drive_date);
                  return Number.isNaN(d.getTime()) ? '' : format(d, 'HH:mm', { locale: ro });
                } catch (error) {
  console.error("Caught error:", error);
                  return '';
                }
              })()
            : '';

          return (
            <div
              key={td.id}
              className={cn(
                'group relative rounded-md border bg-white dark:bg-background p-3 space-y-1.5',
                'hover:border-[#FF4500]/40 transition-colors cursor-pointer'
              )}
              onClick={() => onView(td)}
            >
              {/* Edit icon — top-right, visible on hover */}
              <button
                className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-muted"
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(td);
                }}
                title="Editează"
              >
                <Pencil className="h-3 w-3 text-muted-foreground" />
              </button>

              {/* Row 1: date + time */}
              <div className="flex items-center justify-between pr-5">
                <span className="text-[11px] font-medium text-muted-foreground">{dateLabel}</span>
                {timeStr && (
                  <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-medium">
                    <Clock className="h-2.5 w-2.5 mr-0.5" />
                    {timeStr}
                  </Badge>
                )}
              </div>

              {/* Row 2: client name */}
              <div className="font-semibold text-sm truncate leading-tight">
                {getCustomerName(td.customer)}
              </div>

              {/* Row 3: car + phone inline */}
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                {td.car && (
                  <span className="flex items-center gap-1 truncate">
                    <Car className="h-3 w-3 shrink-0" />
                    {td.car.make} {td.car.model}
                  </span>
                )}
                {td.customer?.phone && (
                  <span className="flex items-center gap-0.5 shrink-0 ml-auto">
                    <Phone className="h-2.5 w-2.5" />
                    {td.customer.phone}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Show more / less */}
      {hasMore && (
        <div className="flex justify-center">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5 mr-1" />
                Restrânge
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5 mr-1" />
                Încă {upcoming.length - 5} programări
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
};
