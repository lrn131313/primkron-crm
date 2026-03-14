import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { BookTemplate, Trash2, Plus, Save } from 'lucide-react';
import { TaskPriorityBadge } from './TaskPriorityBadge';
import { TASK_TYPES } from '@/hooks/useTasks';
import { useTaskTemplates, TaskTemplate } from '@/hooks/useTaskTemplates';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';

interface TaskTemplatesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectTemplate: (template: TaskTemplate) => void;
  currentTaskData?: {
    title: string;
    description?: string;
    task_type?: string;
    priority?: string;
    recurrence_type?: string;
    recurrence_interval?: number;
  };
}

export function TaskTemplatesDialog({
  open,
  onOpenChange,
  onSelectTemplate,
  currentTaskData,
}: TaskTemplatesDialogProps) {
  const { profile } = useAuth();
  const { templates, isLoading, saveTemplate, deleteTemplate } = useTaskTemplates();
  const [templateName, setTemplateName] = useState('');
  const [isShared, setIsShared] = useState(true);
  const [activeTab, setActiveTab] = useState('browse');

  const getTaskTypeLabel = (value: string | null) => {
    if (!value) return null;
    return TASK_TYPES.find((t) => t.value === value)?.label ?? value;
  };

  const handleUseTemplate = (template: TaskTemplate) => {
    onSelectTemplate(template);
    onOpenChange(false);
  };

  const handleSaveTemplate = () => {
    if (!templateName.trim() || !currentTaskData?.title) return;

    saveTemplate.mutate(
      {
        name: templateName.trim(),
        title: currentTaskData.title,
        description: currentTaskData.description,
        task_type: currentTaskData.task_type,
        priority: currentTaskData.priority,
        recurrence_type: currentTaskData.recurrence_type,
        recurrence_interval: currentTaskData.recurrence_interval,
        is_shared: isShared,
      },
      {
        onSuccess: () => {
          setTemplateName('');
          setIsShared(true);
          setActiveTab('browse');
        },
      }
    );
  };

  const handleDeleteTemplate = (id: string) => {
    deleteTemplate.mutate(id);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookTemplate className="h-5 w-5" />
            Șabloane task-uri
          </DialogTitle>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="w-full">
            <TabsTrigger value="browse" className="flex-1">
              Șabloane
            </TabsTrigger>
            <TabsTrigger value="save" className="flex-1" disabled={!currentTaskData?.title}>
              Salvează
            </TabsTrigger>
          </TabsList>

          {/* Browse templates tab */}
          <TabsContent value="browse" className="mt-4">
            {isLoading ? (
              <div className="flex items-center justify-center py-8 text-muted-foreground">
                Se încarcă...
              </div>
            ) : templates.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-muted-foreground">
                <BookTemplate className="h-10 w-10 opacity-40" />
                <p className="text-sm">Nu există șabloane.</p>
                <p className="text-xs">
                  Creează un task și salvează-l ca șablon din tab-ul &quot;Salvează&quot;.
                </p>
              </div>
            ) : (
              <ScrollArea className="max-h-[360px]">
                <div className="space-y-2 pr-3">
                  {templates.map((template) => (
                    <div
                      key={template.id}
                      className={cn(
                        'flex items-start justify-between gap-3 rounded-md border p-3',
                        'bg-card hover:bg-accent/50 transition-colors'
                      )}
                    >
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-sm truncate">
                            {template.name}
                          </span>
                          {template.is_shared && (
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                              Partajat
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                          {template.title}
                        </p>
                        <div className="flex items-center gap-2 flex-wrap">
                          <TaskPriorityBadge
                            priority={template.priority}
                            className="text-[10px] px-1.5 py-0"
                            showIcon={false}
                          />
                          {template.task_type && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                              {getTaskTypeLabel(template.task_type)}
                            </Badge>
                          )}
                          {template.creator?.full_name && (
                            <span className="text-[10px] text-muted-foreground">
                              de {template.creator.full_name}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          size="sm"
                          variant="default"
                          className="h-7 text-xs"
                          onClick={() => handleUseTemplate(template)}
                        >
                          <Plus className="h-3 w-3 mr-1" />
                          Folosește
                        </Button>
                        {profile?.id === template.created_by && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                            onClick={() => handleDeleteTemplate(template.id)}
                            disabled={deleteTemplate.isPending}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            )}
          </TabsContent>

          {/* Save template tab */}
          <TabsContent value="save" className="mt-4">
            {!currentTaskData?.title ? (
              <div className="flex flex-col items-center justify-center gap-2 py-8 text-muted-foreground">
                <Save className="h-10 w-10 opacity-40" />
                <p className="text-sm">Completează datele task-ului mai întâi.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Nume șablon</label>
                  <Input
                    placeholder="ex: Follow-up client nou"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    className="rounded-md"
                  />
                </div>

                <Separator />

                <div className="space-y-2">
                  <p className="text-sm font-medium">Previzualizare</p>
                  <div className="rounded-md border bg-muted/50 p-3 space-y-1">
                    <p className="text-sm font-medium">{currentTaskData.title}</p>
                    {currentTaskData.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {currentTaskData.description}
                      </p>
                    )}
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      {currentTaskData.priority && (
                        <TaskPriorityBadge
                          priority={currentTaskData.priority}
                          className="text-[10px] px-1.5 py-0"
                          showIcon={false}
                        />
                      )}
                      {currentTaskData.task_type && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                          {getTaskTypeLabel(currentTaskData.task_type)}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Checkbox
                    id="is-shared"
                    checked={isShared}
                    onCheckedChange={(checked) => setIsShared(checked === true)}
                  />
                  <label htmlFor="is-shared" className="text-sm cursor-pointer">
                    Partajat cu echipa
                  </label>
                </div>

                <Button
                  className="w-full rounded-md"
                  onClick={handleSaveTemplate}
                  disabled={!templateName.trim() || saveTemplate.isPending}
                >
                  <Save className="h-4 w-4 mr-2" />
                  {saveTemplate.isPending ? 'Se salvează...' : 'Salvează șablon'}
                </Button>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
