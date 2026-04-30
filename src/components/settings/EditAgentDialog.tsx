import { zodResolver } from '@hookform/resolvers/zod';
import { Save, X } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useUpdateAgent, useUpdateAgentRole } from '@/hooks/useTeamManagement';
import type { TeamMember } from '@/hooks/useTeamMembers';

const agentSchema = z.object({
  first_name: z.string().min(2, 'Prenumele trebuie să aibă cel puțin 2 caractere'),
  last_name: z.string().min(2, 'Numele trebuie să aibă cel puțin 2 caractere'),
  phone: z.string().optional(),
  position: z.string().optional(),
  role: z.enum(['agent']).default('agent'),
});

type AgentFormData = z.infer<typeof agentSchema>;

interface EditAgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: TeamMember;
}

export function EditAgentDialog({ open, onOpenChange, member }: EditAgentDialogProps) {
  const updateAgent = useUpdateAgent();
  const updateAgentRole = useUpdateAgentRole();

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<AgentFormData>({
    resolver: zodResolver(agentSchema),
    defaultValues: {
      first_name: member.first_name || '',
      last_name: member.last_name || '',
      phone: member.phone || '',
      position: member.position || '',
      role: 'agent' as const,
    },
  });

  // Reset form when member changes
  useEffect(() => {
    reset({
      first_name: member.first_name || '',
      last_name: member.last_name || '',
      phone: member.phone || '',
      position: member.position || '',
      role: 'agent' as const,
    });
  }, [member, reset]);

  const onSubmit = async (data: AgentFormData) => {
    // Update profile data
    await updateAgent.mutateAsync({
      userId: member.id,
      data: {
        first_name: data.first_name,
        last_name: data.last_name,
        phone: data.phone || null,
        position: data.position || null,
      },
    });

    // Update role if changed
    const currentRole = 'agent';
    if (data.role !== currentRole) {
      await updateAgentRole.mutateAsync({
        userId: member.id,
        role: data.role,
      });
    }

    onOpenChange(false);
  };

  const handleClose = () => {
    reset({
      first_name: member.first_name || '',
      last_name: member.last_name || '',
      phone: member.phone || '',
      position: member.position || '',
      role: 'agent' as const,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Editează Agent</DialogTitle>
          <DialogDescription>
            Actualizează informațiile agentului {member.full_name}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-2">
              <Label htmlFor="first_name">Prenume *</Label>
              <Input
                id="first_name"
                {...register('first_name')}
                placeholder="Ion"
                className="h-8 text-sm"
              />
              {errors.first_name && (
                <p className="text-sm text-destructive">{errors.first_name.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="last_name">Nume *</Label>
              <Input
                id="last_name"
                {...register('last_name')}
                placeholder="Popescu"
                className="h-8 text-sm"
              />
              {errors.last_name && (
                <p className="text-sm text-destructive">{errors.last_name.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={member.email} disabled className="h-8 text-sm bg-muted" />
            <p className="text-xs text-muted-foreground">Emailul nu poate fi modificat</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Telefon</Label>
            <Input
              id="phone"
              {...register('phone')}
              placeholder="+40 721 234 567"
              className="h-8 text-sm"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="position">Poziție</Label>
            <Input
              id="position"
              {...register('position')}
              placeholder="Agent Vânzări"
              className="h-8 text-sm"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={handleClose}
              disabled={updateAgent.isPending || updateAgentRole.isPending}
            >
              <X className="h-4 w-4 mr-2" />
              Anulează
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-8"
              disabled={updateAgent.isPending || updateAgentRole.isPending}
            >
              <Save className="h-4 w-4 mr-2" />
              {updateAgent.isPending || updateAgentRole.isPending ? 'Se salvează...' : 'Salvează'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
