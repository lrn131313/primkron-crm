import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Briefcase,
  Calendar,
  Clock,
  Mail,
  Pencil,
  Phone,
  Shield,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import type { TeamMember } from '@/hooks/useTeamMembers';
import { getInitials, RoleBadge } from './shared-utils';

interface TeamMemberDetailsSheetProps {
  member: TeamMember | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (member: TeamMember) => void;
  onDeactivate: (userId: string) => void;
  onReactivate: (userId: string) => void;
  onDelete: (member: TeamMember) => void;
  canManage: boolean;
  currentUserId: string;
}

function getRoleLabel(role: string | null): string {
  switch (role) {
    case 'saas_admin':
      return 'Administrator SaaS';
    case 'owner':
      return 'Proprietar Dealership';
    case 'agent':
      return 'Agent Vânzări';
    default:
      return 'Necunoscut';
  }
}

export function TeamMemberDetailsSheet({
  member,
  open,
  onOpenChange,
  onEdit,
  onDeactivate,
  onReactivate,
  onDelete,
  canManage,
  currentUserId,
}: TeamMemberDetailsSheetProps) {
  if (!member) return null;

  const canShowActions = canManage && member.id !== currentUserId && member.role === 'agent';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-md overflow-y-auto">
        <SheetHeader className="pb-4">
          <div className="flex items-start gap-4">
            <Avatar className="h-20 w-20">
              <AvatarImage src={member.avatar_url || undefined} alt={member.full_name} />
              <AvatarFallback className="bg-primary/10 text-primary text-2xl">
                {getInitials(member.full_name)}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <SheetTitle className="text-xl truncate">{member.full_name}</SheetTitle>
              <p className="text-sm text-muted-foreground truncate mt-1">{member.email}</p>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <RoleBadge role={member.role} />
                {member.is_active ? (
                  <Badge
                    variant="outline"
                    className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
                  >
                    Activ
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="rounded-md bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-950 dark:text-gray-400 dark:border-gray-800"
                  >
                    Inactiv
                  </Badge>
                )}
              </div>
            </div>
          </div>
        </SheetHeader>

        <Separator className="my-4" />

        {/* Date Personale */}
        <div className="space-y-4">
          <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
            Date Personale
          </h3>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Mail className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Email</p>
                <p className="text-sm truncate">{member.email}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Phone className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Telefon</p>
                <p className="text-sm">{member.phone || 'Nespecificat'}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Briefcase className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Poziție</p>
                <p className="text-sm">{member.position || 'Nespecificată'}</p>
              </div>
            </div>
          </div>
        </div>

        <Separator className="my-4" />

        {/* Informații Cont */}
        <div className="space-y-4">
          <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
            Informații Cont
          </h3>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Shield className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Rol</p>
                <p className="text-sm">{getRoleLabel(member.role)}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Calendar className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Creat la</p>
                <p className="text-sm">
                  {member.created_at
                    ? format(new Date(member.created_at), 'dd MMMM yyyy', { locale: ro })
                    : 'Necunoscut'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Clock className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Ultima logare</p>
                <p className="text-sm">
                  {member.last_login
                    ? format(new Date(member.last_login), 'dd MMM yyyy, HH:mm', { locale: ro })
                    : 'Niciodată'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Acțiuni */}
        {canShowActions && (
          <>
            <Separator className="my-4" />
            <div className="space-y-3">
              <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">
                Acțiuni
              </h3>
              <div className="flex flex-col gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => onEdit(member)}
                >
                  <Pencil className="h-4 w-4 mr-2" />
                  Editează
                </Button>

                {member.is_active ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start text-orange-600 hover:text-orange-700 hover:bg-orange-50"
                    onClick={() => onDeactivate(member.id)}
                  >
                    <UserX className="h-4 w-4 mr-2" />
                    Dezactivează
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => onReactivate(member.id)}
                  >
                    <UserCheck className="h-4 w-4 mr-2" />
                    Reactivează
                  </Button>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  className="w-full justify-start text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => onDelete(member)}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Șterge Definitiv
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
