import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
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
import { useAuth } from '@/hooks/useAuth';
import { useOnboarding } from '@/hooks/useOnboarding';
import { useUpdateProfile } from '@/hooks/useProfile';

const profileSchema = z.object({
  first_name: z.string().min(2, 'Prenumele trebuie să aibă cel puțin 2 caractere'),
  last_name: z.string().min(2, 'Numele trebuie să aibă cel puțin 2 caractere'),
  phone: z.string().optional(),
  position: z.string().optional(),
});

type ProfileFormData = z.infer<typeof profileSchema>;

interface ProfileEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: {
    first_name: string | null;
    last_name: string | null;
    full_name: string;
    email: string;
    phone: string | null;
    position: string | null;
  };
}

export function ProfileEditDialog({ open, onOpenChange, profile }: ProfileEditDialogProps) {
  const updateProfile = useUpdateProfile();

  /**
   * Numele PROPRIETARULUI se încuie când se termină configurarea.
   *
   * 🟥 Ownerul, 20 aug 2026, aratand spre cutia „DATELE TALE" de pe
   * primkron.ro/cont: „nu se schimba nici astea din onboarding."
   *
   * Numele lui se tipareste pe contracte si procese-verbale deja semnate —
   * „intocmit de". Al unui AGENT nu: agentul nu trece prin configurare, deci
   * daca l-am incuia n-ar putea nici macar sa-si scrie numele o data.
   *
   * Ecranul oglindeste lacatul din baza
   * (`profiles_datele_din_configurare_se_incuie`).
   */
  const { role } = useAuth();
  const { onboardingStatus } = useOnboarding();
  const incuiat = role === 'owner' && onboardingStatus?.isComplete === true;

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      first_name: profile.first_name || '',
      last_name: profile.last_name || '',
      phone: profile.phone || '',
      position: profile.position || '',
    },
  });

  const onSubmit = async (data: ProfileFormData) => {
    await updateProfile.mutateAsync({
      first_name: data.first_name,
      last_name: data.last_name,
      phone: data.phone || null,
      position: data.position || null,
    });
    onOpenChange(false);
  };

  const handleClose = () => {
    reset({
      first_name: profile.first_name || '',
      last_name: profile.last_name || '',
      phone: profile.phone || '',
      position: profile.position || '',
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Editează Profilul</DialogTitle>
          <DialogDescription>Actualizează informațiile tale personale</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-2">
              <Label htmlFor="first_name">Prenume *</Label>
              <Input
                id="first_name"
                {...register('first_name')}
                placeholder="Ion"
                disabled={incuiat}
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
                disabled={incuiat}
                className="h-8 text-sm"
              />
              {errors.last_name && (
                <p className="text-sm text-destructive">{errors.last_name.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={profile.email} disabled className="h-8 text-sm bg-muted" />
            <p className="text-xs text-muted-foreground">Emailul nu poate fi modificat</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Telefon</Label>
            <Input
              id="phone"
              {...register('phone')}
              placeholder="+40 721 234 567"
              disabled={incuiat}
              className="h-8 text-sm"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="position">Poziție</Label>
            <Input
              id="position"
              {...register('position')}
              placeholder="Manager Vânzări"
              disabled={incuiat}
              className="h-8 text-sm"
            />
          </div>

          {incuiat && (
            <p className="text-xs text-muted-foreground">
              Datele completate la configurare nu se mai schimbă din aplicație. Scrie-ne la
              office@primkron.ro și le modificăm noi.
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              onClick={handleClose}
              disabled={updateProfile.isPending}
            >
              <X className="h-4 w-4 mr-2" />
              Anulează
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-8"
              disabled={updateProfile.isPending || incuiat}
            >
              {updateProfile.isPending ? 'Se salvează...' : 'Salvează'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
