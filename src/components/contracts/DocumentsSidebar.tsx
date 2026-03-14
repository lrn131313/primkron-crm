import { useState } from 'react';
import { ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import {
  DOCUMENT_CATEGORIES,
  DocumentCategory,
  DocumentTemplate,
  getTemplatesByCategory,
} from '@/lib/documentTemplates';

interface DocumentsSidebarProps {
  selectedTemplate: string | null;
  onSelectTemplate: (template: DocumentTemplate) => void;
}

export const DocumentsSidebar = ({
  selectedTemplate,
  onSelectTemplate,
}: DocumentsSidebarProps) => {
  const [expandedCategories, setExpandedCategories] = useState<DocumentCategory[]>(['vanzare_auto']);

  const toggleCategory = (categoryId: DocumentCategory) => {
    setExpandedCategories((prev) =>
      prev.includes(categoryId)
        ? prev.filter((c) => c !== categoryId)
        : [...prev, categoryId]
    );
  };

  return (
    <div className="flex flex-col h-full">
      {/* Sidebar header */}
      <div className="px-4 py-4 border-b shrink-0">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          <div>
            <h2 className="text-base font-semibold leading-tight">Documente</h2>
            <p className="text-xs text-muted-foreground">Generare documente dealer</p>
          </div>
        </div>
      </div>

      {/* Categories */}
      <ScrollArea className="flex-1">
        <div className="p-2 space-y-1">
          {DOCUMENT_CATEGORIES.map((category) => {
            const templates = getTemplatesByCategory(category.id);
            const isExpanded = expandedCategories.includes(category.id);
            const Icon = category.icon;

            return (
              <div key={category.id}>
                <button
                  onClick={() => toggleCategory(category.id)}
                  className={cn(
                    'w-full flex items-center gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors',
                    isExpanded
                      ? 'bg-primary text-primary-foreground'
                      : 'hover:bg-muted text-foreground'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-left">{category.label}</span>
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4 shrink-0" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  )}
                </button>

                {isExpanded && (
                  <div className="ml-2 mt-1 space-y-0.5">
                    {templates.map((template) => (
                      <button
                        key={template.id}
                        onClick={() => onSelectTemplate(template)}
                        className={cn(
                          'w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-left transition-colors',
                          selectedTemplate === template.id
                            ? 'bg-muted border border-border'
                            : 'hover:bg-muted/50'
                        )}
                      >
                        <span className="text-base shrink-0">{template.icon}</span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium leading-tight">{template.name}</p>
                          <p className="text-xs text-muted-foreground">{template.description}</p>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
};
