import {
  Briefcase,
  Building2,
  Car,
  CheckCircle2,
  FileSignature,
  FileText,
  ListTodo,
  type LucideIcon,
  Receipt,
  Settings2,
  Users,
  Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import type { AdminDealerDetail } from '@/hooks/useAdminDealerDetail';

type Props = {
  modules: AdminDealerDetail['module_stats'];
  counts: AdminDealerDetail['counts'];
};

interface ModuleRow {
  key: string;
  label: string;
  value: number;
  icon: LucideIcon;
  hint?: string;
}

export function ModulesTab({ modules, counts }: Props) {
  const rows: ModuleRow[] = [
    { key: 'cars', label: 'Mașini', value: counts.cars, icon: Car },
    { key: 'customers', label: 'Clienți', value: counts.customers, icon: Users },
    { key: 'leads', label: 'Lead-uri pipeline', value: modules.leads, icon: Briefcase },
    { key: 'test_drives', label: 'Test drive-uri', value: modules.test_drives, icon: Car },
    { key: 'sales', label: 'Vânzări', value: counts.sales, icon: Receipt },
    { key: 'contracts', label: 'Contracte', value: modules.contracts, icon: FileSignature },
    { key: 'invoices', label: 'Facturi', value: modules.invoices, icon: FileText },
    { key: 'tasks', label: 'Sarcini', value: modules.tasks, icon: ListTodo },
    { key: 'service_orders', label: 'Service', value: modules.service_orders, icon: Wrench },
    {
      key: 'notifications',
      label: 'Notificări',
      value: modules.notifications,
      icon: Building2,
    },
  ];

  const totalRecords = rows.reduce((sum, r) => sum + r.value, 0);

  return (
    <Card>
      <CardContent className="pt-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">Înregistrări per modul</h3>
            <p className="text-xs text-muted-foreground">
              Total <strong>{totalRecords.toLocaleString('ro-RO')}</strong> înregistrări active.
            </p>
          </div>
          <Badge variant="outline" className="gap-1">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            {modules.features_enabled} module activate
          </Badge>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {rows.map((r) => {
            const Icon = r.icon;
            const isEmpty = r.value === 0;
            return (
              <div
                key={r.key}
                className={`rounded-md border px-3 py-2.5 ${
                  isEmpty ? 'bg-muted/10 opacity-60' : 'bg-muted/30'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{r.label}</span>
                </div>
                <div className="mt-1 text-xl font-semibold tabular-nums">
                  {r.value.toLocaleString('ro-RO')}
                </div>
              </div>
            );
          })}
        </div>
        <div className="border-t pt-3 text-xs text-muted-foreground flex items-center gap-2">
          <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
          Module activate per dealer se gestionează din pagina <strong>Funcționalități</strong>.
        </div>
      </CardContent>
    </Card>
  );
}
