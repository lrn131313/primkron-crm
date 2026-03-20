import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { EmailTemplate } from '@/types/email';

interface EmailTemplatePickerProps {
  templates: EmailTemplate[];
  onSelect: (template: EmailTemplate) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  general: 'General',
  offer: 'Oferte',
  follow_up: 'Follow-up',
  welcome: 'Bun venit',
  test_drive: 'Test Drive',
  delivery: 'Livrare',
  service: 'Service',
};

export function EmailTemplatePicker({ templates, onSelect }: EmailTemplatePickerProps) {
  if (!templates || templates.length === 0) return null;

  // Group templates by category
  const grouped = templates.reduce<Record<string, EmailTemplate[]>>((acc, t) => {
    const cat = t.category || 'general';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(t);
    return acc;
  }, {});

  const handleValueChange = (value: string) => {
    const template = templates.find((t) => t.id === value);
    if (template) onSelect(template);
  };

  return (
    <Select onValueChange={handleValueChange}>
      <SelectTrigger className="w-[220px] rounded-md">
        <SelectValue placeholder="Alege un șablon..." />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(grouped).map(([category, categoryTemplates]) => (
          <SelectGroup key={category}>
            <SelectLabel>{CATEGORY_LABELS[category] || category}</SelectLabel>
            {categoryTemplates.map((template) => (
              <SelectItem key={template.id} value={template.id}>
                <div className="flex flex-col">
                  <span>{template.name}</span>
                  <span className="text-xs text-muted-foreground truncate max-w-[180px]">
                    {template.subject}
                  </span>
                </div>
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
