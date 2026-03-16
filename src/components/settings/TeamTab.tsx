import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { MoreVertical, Pencil, Plus, Search, Trash2, UserCheck, Users, UserX } from 'lucide-react';
import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/hooks/useAuth';
import { useDeactivateAgent, useDeleteAgent, useReactivateAgent } from '@/hooks/useTeamManagement';
import { type TeamMember, useTeamMembers } from '@/hooks/useTeamMembers';
import { cn } from '@/lib/utils';
import { AddAgentDialog } from './AddAgentDialog';
import { EditAgentDialog } from './EditAgentDialog';
import { getInitials, RoleBadge } from './shared-utils';
import { TeamMemberDetailsSheet } from './TeamMemberDetailsSheet';

function getStatusBadge(isActive: boolean) {
  if (isActive) {
    return (
      <Badge
        variant="outline"
        className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800"
      >
        Activ
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="rounded-md bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-950 dark:text-gray-400 dark:border-gray-800"
    >
      Inactiv
    </Badge>
  );
}

export function TeamTab() {
  const { members, isLoading } = useTeamMembers(true); // Include inactive
  const { role, profile } = useAuth();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [viewingMember, setViewingMember] = useState<TeamMember | null>(null);
  const deactivateAgent = useDeactivateAgent();
  const reactivateAgent = useReactivateAgent();
  const deleteAgent = useDeleteAgent();

  const canManageAgents = role === 'owner' || role === 'saas_admin';
  const [confirmAction, setConfirmAction] = useState<{
    type: 'deactivate' | 'delete';
    member: TeamMember;
  } | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  const filteredMembers = members.filter((member) => {
    const matchesSearch =
      !search ||
      member.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      member.email?.toLowerCase().includes(search.toLowerCase()) ||
      member.position?.toLowerCase().includes(search.toLowerCase());
    const matchesRole = roleFilter === 'all' || member.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const handleDeactivate = (userId: string) => {
    const member = members.find((m) => m.id === userId);
    if (member) setConfirmAction({ type: 'deactivate', member });
  };

  const handleReactivate = (userId: string) => {
    reactivateAgent.mutate(userId);
  };

  const handleDelete = (memberOrId: TeamMember | string) => {
    const member =
      typeof memberOrId === 'string' ? members.find((m) => m.id === memberOrId) : memberOrId;
    if (member) setConfirmAction({ type: 'delete', member });
  };

  const executeConfirmAction = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!confirmAction) return;
    try {
      if (confirmAction.type === 'deactivate') {
        await deactivateAgent.mutateAsync(confirmAction.member.id);
      } else {
        await deleteAgent.mutateAsync(confirmAction.member.id);
      }
    } catch (error) {
  console.error("Caught error:", error);
      // Mutations already show toast errors via onError
    } finally {
      setConfirmAction(null);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-6 w-32" />
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-48" />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader className="shrink-0 flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-5 w-5" />
            Membrii Echipei
          </CardTitle>
          {canManageAgents && (
            <Button size="sm" variant="outline" onClick={() => setIsAddOpen(true)}>
              <Plus className="h-4 w-4 sm:mr-1" />
              <span className="hidden sm:inline">Adaugă Agent</span>
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {members.length > 0 && (
            <div className="flex flex-col sm:flex-row gap-3 mb-4">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Caută după nume, email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="sm:w-[140px]">
                  <SelectValue placeholder="Rol" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toate Rolurile</SelectItem>
                  <SelectItem value="owner">Proprietar</SelectItem>
                  <SelectItem value="agent">Agent</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          {members.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="rounded-full bg-muted p-4">
                <Users className="h-12 w-12 text-muted-foreground" />
              </div>
              <h3 className="mt-4 text-lg font-semibold">Niciun membru</h3>
              <p className="mt-1 text-sm text-muted-foreground">Nu există membri în echipă.</p>
              {canManageAgents && (
                <Button onClick={() => setIsAddOpen(true)} className="mt-4 gap-2">
                  <Plus className="h-4 w-4" />
                  Adaugă primul agent
                </Button>
              )}
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Niciun rezultat pentru filtrele selectate.
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="grid gap-3 lg:hidden">
                {filteredMembers.map((member) => (
                  <div
                    key={member.id}
                    className={cn(
                      'rounded-md border p-3 cursor-pointer hover:bg-muted/50 transition-colors',
                      !member.is_active && 'opacity-60'
                    )}
                    onClick={() => setViewingMember(member)}
                  >
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={member.avatar_url || undefined} alt={member.full_name} />
                        <AvatarFallback className="bg-primary/10 text-primary text-sm">
                          {getInitials(member.full_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">{member.full_name}</div>
                        <div className="flex items-center gap-2 flex-wrap mt-1">
                          <RoleBadge role={member.role} />
                          {canManageAgents &&
                          member.id !== profile?.id &&
                          member.role === 'agent' ? (
                            <div
                              className="flex items-center gap-1.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Switch
                                checked={member.is_active}
                                onCheckedChange={() => {
                                  if (member.is_active) {
                                    handleDeactivate(member.id);
                                  } else {
                                    handleReactivate(member.id);
                                  }
                                }}
                                className="scale-75"
                                aria-label={`Activează/dezactivează ${member.full_name}`}
                              />
                              <span
                                className={cn(
                                  'text-xs',
                                  member.is_active
                                    ? 'text-green-700 dark:text-green-300'
                                    : 'text-gray-500 dark:text-gray-400'
                                )}
                              >
                                {member.is_active ? 'Activ' : 'Inactiv'}
                              </span>
                            </div>
                          ) : (
                            getStatusBadge(member.is_active)
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mt-1">
                          {member.last_login
                            ? format(new Date(member.last_login), 'dd MMM, HH:mm', { locale: ro })
                            : 'Niciodată'}
                        </div>
                      </div>
                      {canManageAgents && member.id !== profile?.id && member.role === 'agent' && (
                        <div onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-52">
                              <DropdownMenuItem onSelect={() => setEditingMember(member)}>
                                <Pencil className="h-4 w-4 mr-2" />
                                Editează
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              {member.is_active ? (
                                <DropdownMenuItem
                                  onSelect={() => handleDeactivate(member.id)}
                                  className="text-orange-600"
                                >
                                  <UserX className="h-4 w-4 mr-2" />
                                  Dezactivează
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem onSelect={() => handleReactivate(member.id)}>
                                  <UserCheck className="h-4 w-4 mr-2" />
                                  Reactivează
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onSelect={() => handleDelete(member)}
                                className="text-destructive focus:text-destructive"
                              >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Șterge Definitiv
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden lg:block rounded-md border overflow-auto">
                <Table className="table-fixed w-full">
                  <colgroup>
                    <col style={{ width: '25%' }} />
                    <col style={{ width: '20%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '13%' }} />
                    {canManageAgents && <col style={{ width: '5%' }} />}
                  </colgroup>
                  <TableHeader className="sticky top-0 z-10 bg-muted/40">
                    <TableRow className="[&>th]:py-1.5 [&>th]:text-[12.5px]">
                      <TableHead className="h-12 px-4 text-left font-medium text-muted-foreground">
                        Membru
                      </TableHead>
                      <TableHead className="h-12 px-4 text-left font-medium text-muted-foreground">
                        Email
                      </TableHead>
                      <TableHead className="h-12 px-4 text-left font-medium text-muted-foreground">
                        Poziție
                      </TableHead>
                      <TableHead className="h-12 px-4 text-left font-medium text-muted-foreground">
                        Rol
                      </TableHead>
                      <TableHead className="h-12 px-4 text-left font-medium text-muted-foreground">
                        Ultima logare
                      </TableHead>
                      <TableHead className="h-12 px-4 text-left font-medium text-muted-foreground">
                        Status
                      </TableHead>
                      {canManageAgents && <TableHead className="h-12 px-4"></TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredMembers.map((member) => (
                      <TableRow
                        key={member.id}
                        className={cn(
                          'cursor-pointer hover:bg-muted/50 border-b',
                          !member.is_active && 'opacity-60'
                        )}
                        onClick={() => setViewingMember(member)}
                      >
                        <TableCell className="p-4 align-middle">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-9 w-9">
                              <AvatarImage
                                src={member.avatar_url || undefined}
                                alt={member.full_name}
                              />
                              <AvatarFallback className="bg-primary/10 text-primary text-sm">
                                {getInitials(member.full_name)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="font-medium truncate">{member.full_name}</span>
                          </div>
                        </TableCell>
                        <TableCell
                          className="p-4 align-middle text-muted-foreground text-sm truncate"
                          title={member.email}
                        >
                          {member.email}
                        </TableCell>
                        <TableCell className="p-4 align-middle text-muted-foreground text-sm truncate">
                          {member.position || '—'}
                        </TableCell>
                        <TableCell className="p-4 align-middle">
                          <RoleBadge role={member.role} />
                        </TableCell>
                        <TableCell className="p-4 align-middle text-muted-foreground text-sm">
                          {member.last_login
                            ? format(new Date(member.last_login), 'dd MMM yyyy, HH:mm', {
                                locale: ro,
                              })
                            : 'Niciodată'}
                        </TableCell>
                        <TableCell
                          className="p-4 align-middle"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canManageAgents &&
                          member.id !== profile?.id &&
                          member.role === 'agent' ? (
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={member.is_active}
                                onCheckedChange={() => {
                                  if (member.is_active) {
                                    handleDeactivate(member.id);
                                  } else {
                                    handleReactivate(member.id);
                                  }
                                }}
                                aria-label={`Activează/dezactivează ${member.full_name}`}
                              />
                              <span
                                className={cn(
                                  'text-sm',
                                  member.is_active
                                    ? 'text-green-700 dark:text-green-300'
                                    : 'text-muted-foreground'
                                )}
                              >
                                {member.is_active ? 'Activ' : 'Inactiv'}
                              </span>
                            </div>
                          ) : (
                            getStatusBadge(member.is_active)
                          )}
                        </TableCell>
                        {canManageAgents && (
                          <TableCell
                            className="p-4 align-middle"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {member.id !== profile?.id && member.role === 'agent' && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8">
                                    <MoreVertical className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-52">
                                  <DropdownMenuItem onSelect={() => setEditingMember(member)}>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Editează
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  {member.is_active ? (
                                    <DropdownMenuItem
                                      onSelect={() => handleDeactivate(member.id)}
                                      className="text-orange-600"
                                    >
                                      <UserX className="h-4 w-4 mr-2" />
                                      Dezactivează
                                    </DropdownMenuItem>
                                  ) : (
                                    <DropdownMenuItem onSelect={() => handleReactivate(member.id)}>
                                      <UserCheck className="h-4 w-4 mr-2" />
                                      Reactivează
                                    </DropdownMenuItem>
                                  )}
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onSelect={() => handleDelete(member)}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Șterge Definitiv
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <AddAgentDialog open={isAddOpen} onOpenChange={setIsAddOpen} />

      {editingMember && (
        <EditAgentDialog
          open={!!editingMember}
          onOpenChange={(open) => !open && setEditingMember(null)}
          member={editingMember}
        />
      )}

      <TeamMemberDetailsSheet
        member={viewingMember}
        open={!!viewingMember}
        onOpenChange={(open) => !open && setViewingMember(null)}
        onEdit={(member) => {
          setViewingMember(null);
          setEditingMember(member);
        }}
        onDeactivate={handleDeactivate}
        onReactivate={handleReactivate}
        onDelete={handleDelete}
        canManage={canManageAgents}
        currentUserId={profile?.id || ''}
      />

      {/* Confirm deactivate/delete dialog */}
      <AlertDialog open={!!confirmAction} onOpenChange={() => setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.type === 'delete'
                ? 'Șterge definitiv agentul?'
                : 'Dezactivează agentul?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === 'delete'
                ? `Această acțiune este IREVERSIBILĂ și va șterge contul și toate datele asociate agentului ${confirmAction.member.full_name}.`
                : `Agentul ${confirmAction?.member.full_name} nu va mai putea accesa platforma.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={executeConfirmAction}
              className={
                confirmAction?.type === 'delete'
                  ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                  : ''
              }
            >
              {confirmAction?.type === 'delete' ? 'Șterge' : 'Dezactivează'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
