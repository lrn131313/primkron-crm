import { useState } from 'react';
import { format, isToday, isTomorrow, isThisWeek, parseISO, isValid } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Car, Calendar, Plus, MapPin, Phone, ArrowRight, Timer } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { useUpcomingTestDrives, TestDriveWithRelations } from '@/hooks/useTestDrives';
import { ContractFormDialog } from '@/components/contracts/ContractFormDialog';
import { useNavigate } from 'react-router-dom';

interface GroupedTestDrives {
  label: string;
  date: string;
  testDrives: TestDriveWithRelations[];
}

function groupTestDrives(testDrives: TestDriveWithRelations[]): GroupedTestDrives[] {
  const groups: Record<string, { label: string; testDrives: TestDriveWithRelations[] }> = {};

  testDrives.forEach((td) => {
    if (!td.test_drive_date) return;

    const date = parseISO(td.test_drive_date);
    if (!isValid(date)) return;
    const dateKey = format(date, 'yyyy-MM-dd');
    
    let label: string;
    if (isToday(date)) {
      label = 'Azi';
    } else if (isTomorrow(date)) {
      label = 'Mâine';
    } else if (isThisWeek(date)) {
      label = format(date, 'EEEE', { locale: ro });
    } else {
      label = format(date, 'EEEE, d MMMM', { locale: ro });
    }

    if (!groups[dateKey]) {
      groups[dateKey] = { label, testDrives: [] };
    }
    groups[dateKey].testDrives.push(td);
  });

  return Object.entries(groups)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, data]) => ({ date, ...data }));
}

function getCustomerName(customer: TestDriveWithRelations['customer']): string {
  if (!customer) return 'Client necunoscut';
  if (customer.customer_type === 'business') {
    return customer.company_name || 'Firmă';
  }
  return `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || 'Client';
}

export function UpcomingTestDrives() {
  const { data: testDrives, isLoading } = useUpcomingTestDrives();
  const [isContractDialogOpen, setIsContractDialogOpen] = useState(false);
  const navigate = useNavigate();

  const groupedTestDrives = groupTestDrives(testDrives || []);

  return (
    <>
      <Card className="h-full flex flex-col">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <Car className="h-4 w-4 text-primary" />
            Test Drive-uri Programate
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => setIsContractDialogOpen(true)}>
            <Plus className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto">
          {isLoading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ))}
            </div>
          ) : groupedTestDrives.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <Calendar className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <p className="text-sm text-muted-foreground">
                Nu există test drive-uri programate
              </p>
              <Button
                variant="link"
                size="sm"
                className="mt-2"
                onClick={() => setIsContractDialogOpen(true)}
              >
                Programează primul test drive
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {groupedTestDrives.slice(0, 3).map((group) => (
                <div key={group.date}>
                  <div className="flex items-center gap-2 mb-2">
                    <Badge
                      variant={group.label === 'Azi' ? 'default' : 'secondary'}
                      className="rounded-md font-medium"
                    >
                      {group.label}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {group.testDrives.length} {group.testDrives.length === 1 ? 'test drive' : 'test drive-uri'}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {group.testDrives.slice(0, 3).map((td) => (
                      <div
                        key={td.id}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigate(`/test-drives/${td.id}`); }}
                        className="rounded-md border bg-card p-3 hover:bg-muted/50 transition-colors cursor-pointer"
                        onClick={() => navigate(`/test-drives/${td.id}`)}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-sm">
                                {td.test_drive_date && isValid(parseISO(td.test_drive_date)) && format(parseISO(td.test_drive_date), 'HH:mm')}
                              </span>
                              <span className="text-sm truncate">
                                {getCustomerName(td.customer)}
                              </span>
                            </div>
                            {td.car && (
                              <p className="text-xs text-muted-foreground flex items-center gap-1">
                                <Car className="h-3 w-3" />
                                {td.car.make} {td.car.model} ({td.car.year}) - {td.car.stock_number}
                              </p>
                            )}
                            <div className="flex items-center gap-3 flex-wrap">
                              {td.test_drive_route && (
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                  <MapPin className="h-3 w-3" />
                                  {td.test_drive_route}
                                </p>
                              )}
                              {'test_drive_duration' in td && td.test_drive_duration && (
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                  <Timer className="h-3 w-3" />
                                  {String(td.test_drive_duration)} min
                                </p>
                              )}
                            </div>
                          </div>
                          {td.customer?.phone && (
                            <a
                              href={`tel:${td.customer.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0 p-1.5 rounded-md hover:bg-primary/10 transition-colors"
                            >
                              <Phone className="h-4 w-4 text-muted-foreground" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              
              {groupedTestDrives.length > 3 && (
                <Button 
                  variant="ghost" 
                  className="w-full text-xs" 
                  size="sm"
                  onClick={() => navigate('/test-drives')}
                >
                  Vezi toate test drive-urile
                  <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <ContractFormDialog
        open={isContractDialogOpen}
        onOpenChange={setIsContractDialogOpen}
        defaultDocumentType="test_drive"
      />
    </>
  );
}
