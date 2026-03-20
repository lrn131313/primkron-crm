import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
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
  email_handle: z
    .string()
    .regex(/^[a-z0-9]{2,20}$/, 'Doar litere mici și cifre, 2-20 caractere')
    .optional()
    .or(z.literal('')),
  role: z.enum(['agent']).default('agent'),
});

type AgentFormData = z.infer<typeof agentSchema>;

interface EditAgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: TeamMember;
  dealershipHandle?: string;
}

export function EditAgentDialog({ open, onOpenChange, member, dealershipHandle }: EditAgentDialogProps) {
  const updateAgent = useUpdateAgent();
  const updateAgentRole = useUpdateAgentRole();
  const [emailHandle, setEmailHandle] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    watch,
  } = useForm<AgentFormData>({
    resolver: zodResolver(agentSchema),
    defaultValues: {
      first_name: member.first_name || '',
      last_name: member.last_name || '',
      phone: member.phone || '',
      position: member.position || '',
      email_handle: '',
      role: 'agent' as const,
    },
  });

  const watchedHandle = watch('email_handle');
  const previewEmail = watchedHandle
    ? `${watchedHandle}${dealershipHandle ? `-${dealershipHandle}` : ''}@primkron.ro`
    : '';

  // Reset form when member changes
  useEffect(() => {
    reset({
      first_name: member.first_name || '',
      last_name: member.last_name || '',
      phone: member.phone || '',
      position: member.position || '',
      email_handle: '',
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
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="first_name">Prenume *</Label>
              <Input id="first_name" {...register('first_name')} placeholder="Ion" />
              {errors.first_name && (
                <p className="text-sm text-destructive">{errors.first_name.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="last_name">Nume *</Label>
              <Input id="last_name" {...register('last_name')} placeholder="Popescu" />
              {errors.last_name && (
                <p className="text-sm text-destructive">{errors.last_name.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={member.email} disabled className="bg-muted" />
            <p className="text-xs text-muted-foreground">Emailul nu poate fi modificat</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Telefon</Label>
            <Input id="phone" {...register('phone')} placeholder="+40 721 234 567" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="position">Poziție</Label>
            <Input id="position" {...register('position')} placeholder="Agent Vânzări" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email_handle">Email Handle</Label>
            <Input
              id="email_handle"
              {...register('email_handle')}
              placeholder="andrei"
              onChange={(e) => {
                const val = e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '');
                e.target.value = val;
                register('email_handle').onChange(e);
              }}
            />
            {errors.email_handle && (
              <p className="text-sm text-destructive">{errors.email_handle.message}</p>
            )}
            {previewEmail && (
              <div className="rounded-md bg-muted/50 px-3 py-1.5 text-xs">
                <span className="text-muted-foreground">Email: </span>
                <span className="font-medium">{previewEmail}</span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={updateAgent.isPending || updateAgentRole.isPending}
            >
              Anulează
            </Button>
            <Button type="submit" disabled={updateAgent.isPending || updateAgentRole.isPending}>
              {updateAgent.isPending || updateAgentRole.isPending ? 'Se salvează...' : 'Salvează'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
