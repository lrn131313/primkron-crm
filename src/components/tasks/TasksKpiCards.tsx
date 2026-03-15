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
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      label: 'In Asteptare',
      value: pending,
      icon: Clock,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-100 dark:bg-amber-900/30',
    },
    {
      label: 'Finalizate',
      value: completed,
      icon: CheckCircle2,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-100 dark:bg-green-900/30',
    },
    {
      label: 'Anulate',
      value: cancelled,
      icon: XCircle,
      color: 'text-red-600 dark:text-red-400',
      bg: 'bg-red-100 dark:bg-red-900/30',
    },
    {
      label: 'Prioritate Ridicata',
      value: highPriority,
      icon: AlertTriangle,
      color: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-100 dark:bg-orange-900/30',
    },
    {
      label: 'Intarziate',
      value: overdue,
      icon: CalendarClock,
      color: 'text-purple-600 dark:text-purple-400',
      bg: 'bg-purple-100 dark:bg-purple-900/30',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${card.bg}`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div>
                <p className="text-lg font-bold">{card.value}</p>
                <p className="text-xs text-muted-foreground">{card.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
