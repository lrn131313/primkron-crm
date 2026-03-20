import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import type { TeamMemberContact } from '@/hooks/useTeamChat';

interface MentionAutocompleteProps {
  members: TeamMemberContact[];
  filter: string;
  onSelect: (member: TeamMemberContact) => void;
  onClose: () => void;
  visible: boolean;
}

const getInitials = (name: string): string => {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
};

export const MentionAutocomplete = ({
  members,
  filter,
  onSelect,
  onClose,
  visible,
}: MentionAutocompleteProps) => {
  if (!visible) return null;

  const filtered = members.filter((m) => m.full_name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div
      className="absolute bottom-full left-0 z-50 mb-1 w-64 max-h-48 overflow-y-auto rounded-md border border-border bg-popover shadow-lg"
      onMouseDown={(e) => {
        // Prevent textarea blur when clicking dropdown
        e.preventDefault();
      }}
    >
      {filtered.length === 0 ? (
        <div className="px-3 py-2 text-sm text-muted-foreground">Niciun rezultat</div>
      ) : (
        filtered.map((member) => (
          <button
            key={member.id}
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground transition-colors text-left"
            onClick={() => onSelect(member)}
          >
            <Avatar className="h-6 w-6 shrink-0">
              <AvatarFallback className="text-xs">{getInitials(member.full_name)}</AvatarFallback>
            </Avatar>
            <span className="truncate">{member.full_name}</span>
          </button>
        ))
      )}
    </div>
  );
};
