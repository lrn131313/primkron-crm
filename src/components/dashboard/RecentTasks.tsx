import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { CheckSquare, User, Clock, Plus } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { TaskStatusBadge } from '@/components/tasks/TaskStatusBadge';
import { TaskPriorityBadge } from '@/components/tasks/TaskPriorityBadge';
import { TaskDetailsSheet } from '@/components/tasks/TaskDetailsSheet';
import { TaskFormDialog } from '@/components/tasks/TaskFormDialog';
import { toast } from '@/hooks/use-toast';
import type { TaskWithRelations, TaskInsert, TaskUpdate } from '@/hooks/useTasks';

interface RecentTask extends TaskWithRelations {
  dealership_id: string;
  created_by: string;
}

export const RecentTasks = () => {
  const navigate = useNavigate();
  const { dealershipId, profile, role } = useAuth();
  const queryClient = useQueryClient();

  // State pentru dialoguri
  const [selectedTask, setSelectedTask] = useState<RecentTask | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editTask, setEditTask] = useState<RecentTask | null>(null);

  const { data: tasks, isLoading, isError } = useQuery({
    queryKey: ['recent-tasks', dealershipId, profile?.id, role],
    queryFn: async () => {
      if (!dealershipId || !profile?.id) return [];

      let query = supabase
        .from('tasks')
        .select(`
          id, title, description, status, priority, due_date, created_at,
          task_type, assigned_to, related_customer_id, related_car_id,
          completed_at, updated_at, dealership_id, created_by,
          assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
          creator:profiles!tasks_created_by_fkey(id, full_name),
          customer:customers(id, first_name, last_name, company_name, customer_type),
          car:cars(id, make, model, stock_number)
        `)
        .eq('dealership_id', dealershipId)
        .not('status', 'in', '("completed","cancelled")')
        .order('created_at', { ascending: false })
        .limit(15);

      // Agenții văd doar task-urile proprii (asignate sau create de ei)
      if (role === 'agent') {
        query = query.or(`assigned_to.eq.${profile.id},created_by.eq.${profile.id}`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as RecentTask[];
    },
    enabled: !!dealershipId && !!profile?.id,
  });

  // Mutații
  const addTask = useMutation({
    mutationFn: async (task: Omit<TaskInsert, 'dealership_id' | 'created_by'>) => {
      if (!dealershipId || !profile?.id) {
        throw new Error('Nu sunteți autentificat');
      }

      const { data, error } = await supabase
        .from('tasks')
        .insert({
          ...task,
          dealership_id: dealershipId,
          created_by: profile.id,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recent-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      toast({
        title: 'Succes',
        description: 'Task-ul a fost creat cu succes.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'destructive',
        title: 'Eroare',
        description: error.message || 'Nu s-a putut crea task-ul.',
      });
    },
  });

  const updateTask = useMutation({
    mutationFn: async ({ id, ...updates }: TaskUpdate & { id: string }) => {
      const { data, error } = await supabase
        .from('tasks')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recent-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      toast({
        title: 'Succes',
        description: 'Task-ul a fost actualizat.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'destructive',
        title: 'Eroare',
        description: error.message || 'Nu s-a putut actualiza task-ul.',
      });
    },
  });

  const deleteTask = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('tasks').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recent-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      toast({
        title: 'Succes',
        description: 'Task-ul a fost șters.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'destructive',
        title: 'Eroare',
        description: error.message || 'Nu s-a putut șterge task-ul.',
      });
    },
  });

  const completeTask = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('tasks')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['recent-tasks'] });
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      toast({
        title: 'Succes',
        description: 'Task-ul a fost marcat ca finalizat.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'destructive',
        title: 'Eroare',
        description: error.message || 'Nu s-a putut finaliza task-ul.',
      });
    },
  });

  // Handlers
  const handleViewDetails = (task: RecentTask) => {
    setSelectedTask(task);
    setIsDetailsOpen(true);
  };

  const handleEditFromDetails = () => {
    if (selectedTask) {
      setIsDetailsOpen(false);
      navigate(`/tasks/${selectedTask.id}/edit`);
    }
  };

  const handleDeleteFromDetails = async () => {
    if (selectedTask) {
      await deleteTask.mutateAsync(selectedTask.id);
      setIsDetailsOpen(false);
      setSelectedTask(null);
    }
  };

  const handleCompleteFromDetails = async () => {
    if (selectedTask) {
      await completeTask.mutateAsync(selectedTask.id);
      setIsDetailsOpen(false);
      setSelectedTask(null);
    }
  };

  const handleStatusChange = async (status: string) => {
    if (selectedTask) {
      await updateTask.mutateAsync({
        id: selectedTask.id,
        status,
        completed_at: status === 'completed' ? new Date().toISOString() : null,
      });
      setSelectedTask((prev) => (prev ? { ...prev, status } : null));
    }
  };

  const handleFormSubmit = async (data: {
    title: string;
    description?: string | null;
    task_type: string;
    priority: string;
    status?: string;
    assigned_to: string | string[];
    due_date?: Date | null;
    related_customer_id?: string | null;
    related_car_id?: string | null;
  }) => {
    const assignees = Array.isArray(data.assigned_to) ? data.assigned_to : [data.assigned_to];

    if (editTask) {
      await updateTask.mutateAsync({
        id: editTask.id,
        title: data.title,
        description: data.description || null,
        task_type: data.task_type,
        priority: data.priority,
        status: data.status,
        assigned_to: assignees[0],
        due_date: data.due_date?.toISOString() || null,
        related_customer_id: data.related_customer_id || null,
        related_car_id: data.related_car_id || null,
      });
    } else {
      let created = 0;
      for (const assignee of assignees) {
        try {
          await addTask.mutateAsync({
            title: data.title,
            description: data.description || null,
            task_type: data.task_type,
            priority: data.priority,
            status: data.status || 'pending',
            assigned_to: assignee,
            due_date: data.due_date?.toISOString() || null,
            related_customer_id: data.related_customer_id || null,
            related_car_id: data.related_car_id || null,
          });
          created++;
        } catch (err) {
          console.error('Failed to create task for assignee:', assignee, err);
        }
      }
      if (created < assignees.length) {
        toast({
          variant: 'destructive',
          title: 'Atenție',
          description: `Doar ${created} din ${assignees.length} task-uri au fost create.`,
        });
      }
    }

    setIsFormOpen(false);
    setEditTask(null);
  };

  const handleFormClose = (open: boolean) => {
    setIsFormOpen(open);
    if (!open) {
      setEditTask(null);
    }
  };

  if (isLoading) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckSquare className="h-5 w-5" />
            Task-uri Recente
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 flex-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-md border p-3">
              <Skeleton className="h-4 w-3/4 mb-2" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckSquare className="h-5 w-5 text-muted-foreground" />
            Task-uri Recente
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Nu s-au putut încărca task-urile.</p>
        </CardContent>
      </Card>
    );
  }

  if (!tasks || tasks.length === 0) {
    return (
      <Card className="h-full flex flex-col">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckSquare className="h-5 w-5 text-muted-foreground" />
            Task-uri Recente
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => navigate('/tasks/new')}>
            <Plus className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <div className="rounded-full bg-muted p-3">
              <CheckSquare className="h-6 w-6 text-muted-foreground" />
            </div>
            <p className="mt-2 text-sm font-medium text-muted-foreground">
              Niciun task activ
            </p>
            <p className="text-xs text-muted-foreground">
              Nu ai task-uri în lucru momentan.
            </p>
          </div>
        </CardContent>

        <TaskFormDialog
          open={isFormOpen}
          onOpenChange={handleFormClose}
          task={editTask}
          onSubmit={handleFormSubmit}
          isSubmitting={addTask.isPending || updateTask.isPending}
        />
      </Card>
    );
  }

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 shrink-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <CheckSquare className="h-5 w-5" />
          Task-uri Recente
          <Badge variant="secondary" className="rounded-md">{tasks.length}</Badge>
        </CardTitle>
        <Button size="sm" variant="outline" onClick={() => navigate('/tasks/new')}>
          <Plus className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="p-0 flex-1 overflow-hidden">
        <div className="h-full overflow-y-auto px-6 pb-6 space-y-3">
          {tasks.map((task) => (
            <div
              key={task.id}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') handleViewDetails(task); }}
              className="rounded-md border p-3 hover:bg-muted/50 transition-colors cursor-pointer"
              onClick={() => handleViewDetails(task)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{task.title}</p>
                  {task.description && (
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {task.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <TaskPriorityBadge priority={task.priority} showIcon={false} className="text-xs px-1.5 py-0" />
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TaskStatusBadge status={task.status} className="text-xs px-1.5 py-0" />
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <User className="h-3 w-3" />
                    <span className="truncate max-w-[100px]">
                      {task.assigned_profile?.full_name || 'Neasignat'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="h-3 w-3" />
                  {task.created_at
                    ? formatDistanceToNow(new Date(task.created_at), {
                        addSuffix: true,
                        locale: ro,
                      })
                    : ''}
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>

      {/* Task Details Sheet */}
      <TaskDetailsSheet
        task={selectedTask}
        open={isDetailsOpen}
        onOpenChange={setIsDetailsOpen}
        onEdit={handleEditFromDetails}
        onDelete={handleDeleteFromDetails}
        onComplete={handleCompleteFromDetails}
        onStatusChange={handleStatusChange}
      />

      {/* Task Form Dialog */}
      <TaskFormDialog
        open={isFormOpen}
        onOpenChange={handleFormClose}
        task={editTask}
        onSubmit={handleFormSubmit}
        isSubmitting={addTask.isPending || updateTask.isPending}
      />
    </Card>
  );
};
