import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, Send, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import { useCreateAgent } from '@/hooks/useTeamManagement';

const agentSchema = z.object({
  email: z.string().email('Email invalid'),
  first_name: z.string().min(2, 'Prenumele trebuie să aibă cel puțin 2 caractere'),
  last_name: z.string().min(2, 'Numele trebuie să aibă cel puțin 2 caractere'),
  phone: z.string().optional(),
  position: z.string().optional(),
  role: z.enum(['agent']).default('agent'),
});

type AgentFormData = z.infer<typeof agentSchema>;

interface AddAgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddAgentDialog({ open, onOpenChange }: AddAgentDialogProps) {
  const createAgent = useCreateAgent();
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<AgentFormData>({
    resolver: zodResolver(agentSchema),
    defaultValues: {
      email: '',
      first_name: '',
      last_name: '',
      phone: '',
      position: 'Agent Vânzări',
      role: 'agent',
    },
  });

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file size (max 2MB)
      if (file.size > 2 * 1024 * 1024) {
        toast.error('Imaginea trebuie să fie mai mică de 2MB');
        return;
      }

      // Validate file type
      if (!file.type.startsWith('image/')) {
        toast.error('Fișierul trebuie să fie o imagine');
        return;
      }

      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const removeAvatar = () => {
    setAvatarFile(null);
    if (avatarPreview) {
      URL.revokeObjectURL(avatarPreview);
      setAvatarPreview(null);
    }
  };

  const onSubmit = async (data: AgentFormData) => {
    await createAgent.mutateAsync({
      email: data.email,
      first_name: data.first_name,
      last_name: data.last_name,
      phone: data.phone,
      position: data.position,
      origin: window.location.origin,
      avatarFile: avatarFile || undefined,
      role: data.role,
    });
    handleClose();
  };

  const handleClose = () => {
    reset();
    removeAvatar();
    onOpenChange(false);
  };

  const initials = 'A';

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Invită Agent Nou</DialogTitle>
          <DialogDescription>
            Trimite o invitație prin email. Agentul își va seta singur parola.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {/* Avatar Upload */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              <Avatar className="h-20 w-20">
                <AvatarImage src={avatarPreview || undefined} />
                <AvatarFallback className="text-lg bg-primary/10">{initials}</AvatarFallback>
              </Avatar>
              {avatarPreview && (
                <button
                  type="button"
                  onClick={removeAvatar}
                  className="absolute -top-1 -right-1 p-1 rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <div>
              <input
                type="file"
                id="avatar-upload"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => document.getElementById('avatar-upload')?.click()}
              >
                <Camera className="h-4 w-4 mr-2" />
                {avatarPreview ? 'Schimbă Poza' : 'Adaugă Poză'}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Opțional • Max 2MB • JPG, PNG</p>
          </div>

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
            <Label htmlFor="email">Email *</Label>
            <Input
              id="email"
              type="email"
              {...register('email')}
              placeholder="agent@exemplu.ro"
              className="h-8 text-sm"
            />
            {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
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
              disabled={createAgent.isPending}
            >
              <X className="h-4 w-4 mr-2" />
              Anulează
            </Button>
            <Button type="submit" size="sm" className="h-8" disabled={createAgent.isPending}>
              <Send className="h-4 w-4 mr-2" />
              {createAgent.isPending ? 'Se trimite...' : 'Trimite Invitație'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
