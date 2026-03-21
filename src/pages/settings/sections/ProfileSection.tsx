import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Calendar, Camera, Clock, FileSignature, Pencil, Trash2, User } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ProfileEditDialog } from '@/components/settings/ProfileEditDialog';
import { getInitials, RoleBadge } from '@/components/settings/shared-utils';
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
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useDeleteAvatar, useUploadAvatar } from '@/hooks/useProfile';

// -------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------

function safeFormatDate(dateStr: string | null | undefined, fmt: string): string {
  if (!dateStr) return '\u2014';
  const d = new Date(dateStr);
  return Number.isNaN(d.getTime()) ? '\u2014' : format(d, fmt, { locale: ro });
}

function InfoRow({
  label,
  value,
  icon,
}: {
  label: string;
  value?: string | null;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-sm text-muted-foreground flex items-center gap-2">
        {icon}
        {label}
      </span>
      <span className="text-sm font-medium text-right max-w-[60%]">{value || '\u2014'}</span>
    </div>
  );
}

// -------------------------------------------------------------------
// ProfileSection
// -------------------------------------------------------------------

function ProfileSection() {
  const { profile, role, isLoading } = useAuth();
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteAvatarOpen, setIsDeleteAvatarOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadAvatar = useUploadAvatar();
  const deleteAvatar = useDeleteAvatar();

  const handleAvatarClick = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error('Doar fișiere imagine sunt permise');
        e.target.value = '';
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        toast.error('Imaginea trebuie să fie mai mică de 2MB');
        e.target.value = '';
        return;
      }
      uploadAvatar.mutate(file);
    }
    e.target.value = '';
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-6 w-32" />
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-6">
            <Skeleton className="h-24 w-24 rounded-full" />
            <div className="space-y-4 flex-1">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-40" />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!profile) {
    return (
      <Card>
        <CardContent className="py-16 text-center">
          <User className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-muted-foreground">Nu ești autentificat</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div className="space-y-6">
        {/* Profile Card */}
        <Card>
          <CardHeader className="shrink-0 flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-5 w-5" />
              Profilul Meu
            </CardTitle>
            <Button variant="outline" size="sm" className="h-8" onClick={() => setIsEditOpen(true)}>
              <Pencil className="h-3.5 w-3.5 mr-1.5" />
              Editează
            </Button>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col md:flex-row items-start gap-6">
              {/* Avatar Upload */}
              <div className="relative group">
                <Avatar className="h-24 w-24 border-2 border-border">
                  <AvatarImage src={profile.avatar_url || undefined} alt={profile.full_name} />
                  <AvatarFallback className="bg-primary/10 text-primary text-2xl">
                    {getInitials(profile.full_name)}
                  </AvatarFallback>
                </Avatar>
                {/* biome-ignore lint/a11y/useKeyWithClickEvents: avatar overlay matches existing ProfileTab pattern */}
                {/* biome-ignore lint/a11y/noStaticElementInteractions: avatar overlay matches existing ProfileTab pattern */}
                <div
                  className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  onClick={profile.avatar_url ? undefined : handleAvatarClick}
                >
                  {profile.avatar_url ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="flex items-center justify-center bg-white hover:bg-gray-100 text-gray-700 h-9 w-9 rounded-full shadow-sm transition-colors disabled:opacity-50"
                        onClick={handleAvatarClick}
                        disabled={uploadAvatar.isPending}
                      >
                        <Camera className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="flex items-center justify-center bg-white hover:bg-gray-100 text-red-600 h-9 w-9 rounded-full shadow-sm transition-colors disabled:opacity-50"
                        onClick={() => setIsDeleteAvatarOpen(true)}
                        disabled={deleteAvatar.isPending}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-full p-3 shadow-sm transition-colors bg-white">
                      <Camera className="h-6 w-6 text-gray-700" />
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="md:hidden mt-2"
                onClick={handleAvatarClick}
              >
                <Camera className="h-4 w-4 mr-1.5" />
                Schimbă poza
              </Button>

              {/* Personal Info */}
              <div className="flex-1 space-y-0 w-full">
                <InfoRow label="Nume complet" value={profile.full_name} />
                <InfoRow label="Email" value={profile.email} />
                <InfoRow label="Telefon" value={profile.phone} />
                <InfoRow label="Poziție" value={profile.position} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Account Info */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Informații Cont
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0">
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Rol</span>
              <RoleBadge role={role} />
            </div>
            <InfoRow
              label="Membru din"
              value={safeFormatDate(profile.created_at, 'dd MMM yyyy')}
              icon={<Calendar className="h-3.5 w-3.5" />}
            />
            <InfoRow
              label="Ultima logare"
              value={safeFormatDate(profile.last_login, 'dd MMM yyyy, HH:mm')}
              icon={<Clock className="h-3.5 w-3.5" />}
            />
          </CardContent>
        </Card>

        {/* Document Signature */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FileSignature className="h-5 w-5" />
              Semnătură Documente
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0">
            <InfoRow label="Semnătură Nume" value={profile.full_name} />
            <InfoRow label="Funcție" value={profile.position} />
            <InfoRow label="Telefon" value={profile.phone} />
            <p className="text-xs text-muted-foreground mt-3 pt-3 border-t">
              Aceste date apar pe documentele generate (contracte, oferte, procese-verbale)
            </p>
          </CardContent>
        </Card>
      </div>

      <ProfileEditDialog open={isEditOpen} onOpenChange={setIsEditOpen} profile={profile} />

      <AlertDialog open={isDeleteAvatarOpen} onOpenChange={setIsDeleteAvatarOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge avatarul?</AlertDialogTitle>
            <AlertDialogDescription>Avatarul tău va fi șters definitiv.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                deleteAvatar.mutate();
                setIsDeleteAvatarOpen(false);
              }}
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default ProfileSection;
