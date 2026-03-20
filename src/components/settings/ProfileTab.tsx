import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Calendar, Camera, Clock, Key, Mail, Moon, Pencil, Sun, Trash2, User } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { useDeleteAvatar, useResetPassword, useUploadAvatar } from '@/hooks/useProfile';
import { ProfileEditDialog } from './ProfileEditDialog';
import { getInitials, RoleBadge } from './shared-utils';

export function ProfileTab() {
  const { theme, setTheme } = useTheme();
  const { profile, role, isLoading } = useAuth();
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteAvatarOpen, setIsDeleteAvatarOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadAvatar = useUploadAvatar();
  const deleteAvatar = useDeleteAvatar();
  const { resetPassword, isLoading: isResettingPassword } = useResetPassword();
  const [emailSignature, setEmailSignature] = useState(profile?.email_signature ?? '');
  const [signatureLoaded, setSignatureLoaded] = useState(false);
  const [isSavingSignature, setIsSavingSignature] = useState(false);

  // Sync from profile when it loads
  if (profile?.email_signature !== undefined && !signatureLoaded) {
    setEmailSignature(profile.email_signature ?? '');
    setSignatureLoaded(true);
  }

  const handleSaveEmailSignature = async () => {
    if (!profile?.id) return;
    setIsSavingSignature(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ email_signature: emailSignature || null })
        .eq('id', profile.id);
      if (error) throw error;
      toast.success('Semnătura email a fost salvată!');
    } catch {
      toast.error('Eroare la salvarea semnăturii');
    } finally {
      setIsSavingSignature(false);
    }
  };

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast.error('Imaginea trebuie să fie mai mică de 2MB');
        e.target.value = '';
        return;
      }
      uploadAvatar.mutate(file);
    }
    e.target.value = '';
  };

  const handleDeleteAvatar = () => {
    setIsDeleteAvatarOpen(true);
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
        {/* Avatar Section */}
        <Card>
          <CardHeader className="shrink-0 flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-5 w-5" />
              Profilul Meu
            </CardTitle>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => setIsEditOpen(true)}
              >
                <Pencil className="h-3.5 w-3.5 mr-1.5" />
                Editează
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={resetPassword}
                disabled={isResettingPassword}
              >
                <Key className="h-3.5 w-3.5 mr-1.5" />
                {isResettingPassword ? 'Se trimite...' : 'Resetează Parola'}
              </Button>
            </div>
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
                        onClick={handleDeleteAvatar}
                        disabled={deleteAvatar.isPending}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div
                      className="rounded-full p-3 shadow-sm transition-colors"
                      style={{ backgroundColor: 'white' }}
                    >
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
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-muted-foreground">Nume complet</span>
                  <span className="text-sm font-medium text-right max-w-[60%]">
                    {profile.full_name}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-muted-foreground">Email</span>
                  <span className="text-sm font-medium text-right max-w-[60%]">
                    {profile.email}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-muted-foreground">Telefon</span>
                  <span className="text-sm font-medium text-right max-w-[60%]">
                    {profile.phone || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span className="text-sm text-muted-foreground">Poziție</span>
                  <span className="text-sm font-medium text-right max-w-[60%]">
                    {profile.position || '—'}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Account Info */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Informații Cont</CardTitle>
          </CardHeader>
          <CardContent className="space-y-0">
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground">Rol</span>
              <RoleBadge role={role} />
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5" />
                Membru din
              </span>
              <span className="text-sm font-medium">
                {(() => {
                  if (!profile.created_at) return '—';
                  const d = new Date(profile.created_at);
                  return Number.isNaN(d.getTime()) ? '—' : format(d, 'dd MMM yyyy', { locale: ro });
                })()}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm text-muted-foreground flex items-center gap-2">
                <Clock className="h-3.5 w-3.5" />
                Ultima logare
              </span>
              <span className="text-sm font-medium">
                {(() => {
                  if (!profile.last_login) return '—';
                  const d = new Date(profile.last_login);
                  return Number.isNaN(d.getTime())
                    ? '—'
                    : format(d, 'dd MMM yyyy, HH:mm', { locale: ro });
                })()}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Email Signature */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Semnătură Email
            </CardTitle>
            <CardDescription>
              Semnătura ta personală, adăugată automat la emailurile pe care le trimiți.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <Label>Semnătură (HTML)</Label>
              <Textarea
                placeholder="Ex: <p>Cu stimă,<br/>Ion Popescu<br/>Agent Vânzări</p>"
                value={emailSignature}
                onChange={(e) => setEmailSignature(e.target.value)}
                rows={4}
                className="rounded-md font-mono text-xs"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              className="rounded-md"
              onClick={handleSaveEmailSignature}
              disabled={isSavingSignature}
            >
              {isSavingSignature ? 'Se salvează...' : 'Salvează semnătura'}
            </Button>
          </CardContent>
        </Card>

        {/* Preferences */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Preferințe</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                <div>
                  <p className="text-sm font-medium">Mod Întunecat</p>
                  <p className="text-xs text-muted-foreground">
                    Activează tema dark pentru interfață
                  </p>
                </div>
              </div>
              <Switch
                checked={theme === 'dark'}
                onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
              />
            </div>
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
