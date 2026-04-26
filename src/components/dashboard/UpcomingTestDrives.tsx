import { format, isToday, isValid, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Calendar, Car, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useUpcomingTestDrives } from '@/features/test-drives/hooks/useTestDrives';

/* ── helpers ── */

function getCustomerName(
  customer: {
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null
): string {
  if (!customer) return 'Client necunoscut';
  if (customer.customer_type === 'business') return customer.company_name || 'Firmă';
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Client';
}

/* ── component ── */

export function UpcomingTestDrives() {
  const { data: testDrives, isLoading } = useUpcomingTestDrives();
  const navigate = useNavigate();
  const total = testDrives?.length ?? 0;

  /* ── item click ── */
  const go = (id: string) => navigate(`/test-drive/${id}`);
  const onKey = (e: React.KeyboardEvent, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      go(id);
    }
  };

  /* ── render ── */
  return (
    <Card className="h-full flex flex-col">
      {/* ── header ── */}
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Car className="h-4 w-4 text-[#FF4500]" />
          Test Drive-uri Programate
          {total > 0 && (
            <Badge variant="secondary" className="ml-auto rounded-md text-xs">
              {total}
            </Badge>
          )}
        </CardTitle>
        <Button
          size="icon"
          variant="outline"
          className="h-7 w-7"
          onClick={() => navigate('/test-drive/nou')}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </CardHeader>

      {/* ── body ── */}
      <CardContent className="flex-1 flex flex-col">
        {isLoading ? (
          /* ── loading ── */
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[52px] w-full rounded-md" />
            ))}
          </div>
        ) : total === 0 ? (
          /* ── empty ── */
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <Calendar className="h-10 w-10 text-muted-foreground/50 mb-3" />
            <p className="text-sm text-muted-foreground">Nu există test drive-uri programate</p>
            <Button
              variant="link"
              size="sm"
              className="mt-2"
              onClick={() => navigate('/test-drive/nou')}
            >
              Programează primul test drive
            </Button>
          </div>
        ) : (
          /* ── list ── */
          <>
            <div className="space-y-2">
              {testDrives?.slice(0, 5).map((td) => {
                const date = td.test_drive_date ? parseISO(td.test_drive_date) : null;
                const today = date ? isToday(date) : false;
                const bg = today ? 'bg-cyan-50 dark:bg-cyan-950/30' : 'bg-muted/50';

                return (
                  <div
                    key={td.id}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => onKey(e, td.id)}
                    onClick={() => go(td.id)}
                    className={`flex items-center justify-between rounded-md p-2.5 cursor-pointer transition-all hover:ring-1 hover:ring-border ${bg}`}
                  >
                    {/* left: icon + text */}
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium truncate">
                          {getCustomerName(td.customer)}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {td.car && `${td.car.make} ${td.car.model}`}
                          {td.car && date && isValid(date) && ' · '}
                          {date && isValid(date) && format(date, 'HH:mm', { locale: ro })}
                        </p>
                      </div>
                    </div>

                    {/* right: badge */}
                    {today ? (
                      <Badge className="shrink-0 rounded-md text-[10px] px-1.5 py-0.5">Azi</Badge>
                    ) : date && isValid(date) ? (
                      <Badge
                        variant="outline"
                        className="shrink-0 rounded-md text-[10px] px-1.5 py-0.5"
                      >
                        {format(date, 'EEE d', { locale: ro })}
                      </Badge>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* ── footer ── */}
            <div className="flex-1 min-h-3" />
            <div className="flex items-center justify-between border-t pt-3 px-1">
              <button
                type="button"
                onClick={() => navigate('/test-drive')}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Toate test drive-urile →
              </button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
