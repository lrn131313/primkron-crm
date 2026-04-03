import { AlertTriangle, CalendarClock, CheckCircle2, Clock, ListTodo, XCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import type { TaskWithRelations } from '@/hooks/useTasks';

interface TasksKpiCardsProps {
  tasks: TaskWithRelations[];
}

export const TasksKpiCards = ({ tasks }: TasksKpiCardsProps) => {
  const total = tasks.length;
  const pending = tasks.filter((t) => t.status === 'pending').length;
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const cancelled = tasks.filter((t) => t.status === 'cancelled').length;
  const highPriority = tasks.filter((t) => t.priority === 'high').length;
  const overdue = tasks.filter((t) => {
    if (!t.due_date || t.status === 'completed' || t.status === 'cancelled') return false;
    return new Date(t.due_date) < new Date();
  }).length;

  const cards = [
    {
      label: 'Total Task-uri',
      value: total,
      icon: ListTodo,
      color: 'text-slate-700 dark:text-slate-300',
      bg: 'bg-slate-100 dark:bg-slate-950',
    },
    {
      label: 'În Așteptare',
      value: pending,
      icon: Clock,
      color: 'text-amber-700 dark:text-amber-300',
      bg: 'bg-amber-100 dark:bg-amber-950',
    },
    {
      label: 'Finalizate',
      value: completed,
      icon: CheckCircle2,
      color: 'text-green-700 dark:text-green-300',
      bg: 'bg-green-100 dark:bg-green-950',
    },
    {
      label: 'Anulate',
      value: cancelled,
      icon: XCircle,
      color: 'text-red-700 dark:text-red-300',
      bg: 'bg-red-100 dark:bg-red-950',
    },
    {
      label: 'Prioritate Ridicată',
      value: highPriority,
      icon: AlertTriangle,
      color: 'text-orange-700 dark:text-orange-300',
      bg: 'bg-orange-100 dark:bg-orange-950',
    },
    {
      label: 'Întârziate',
      value: overdue,
      icon: CalendarClock,
      color: 'text-blue-700 dark:text-blue-300',
      bg: 'bg-blue-100 dark:bg-blue-950',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-base font-bold leading-tight">{card.value}</p>
                <p className="text-xs text-muted-foreground leading-tight">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
