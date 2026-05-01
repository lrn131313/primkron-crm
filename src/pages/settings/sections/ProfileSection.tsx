import {
  Calendar,
  Camera,
  ChevronDown,
  IdCard,
  type LucideIcon,
  Pencil,
  Trash2,
  User,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { ProfileEditDialog } from '@/components/settings/ProfileEditDialog';
import { getInitials } from '@/components/settings/shared-utils';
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
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useDeleteAvatar, useUploadAvatar } from '@/hooks/useProfile';
import { cn, safeFormatDate } from '@/lib/utils';
import NotificationsSection from './NotificationsSection';

function roleLabel(role: string | null): string {
  switch (role) {
    case 'saas_admin':
      return 'SaaS Admin';
    case 'owner':
      return 'Proprietar';
    case 'agent':
      return 'Agent';
    default:
      return '—';
  }
}

// -----------------------------------------------------------------------------
// Section — matches CompanyInfoTab pattern (uppercase tracking-wide title +
// collapsible chevron + persisted state)
// -----------------------------------------------------------------------------

interface SectionProps {
  title: string;
  icon: LucideIcon;
  storageKey: string;
  defaultExpanded?: boolean;
  children: React.ReactNode;
}

function Section({
  title,
  icon: Icon,
  storageKey,
  defaultExpanded = true,
  children,
}: SectionProps) {
  const [expanded, setExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved !== null ? saved === 'true' : defaultExpanded;
    } catch {
      return defaultExpanded;
    }
  });

  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="py-5 px-3.5 first:pt-0 last:pb-0 border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={expanded}
        className="flex items-center gap-1.5 py-1 cursor-pointer"
      >
        <Icon className="h-3.5 w-3.5 text-primary shrink-0" />
        <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
          {title}
        </span>
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 text-muted-foreground transition-transform duration-200',
            expanded && 'rotate-180'
          )}
        />
      </button>
      <div
        className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
        style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
      >
        <div className="min-h-0 mt-1">{children}</div>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Field row — same pattern as CompanyInfoTab field grid item
// -----------------------------------------------------------------------------

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 px-2 rounded-md hover:bg-muted/50 transition-colors">
      <span className="text-xs text-muted-foreground uppercase tracking-wide">{label}</span>
      {value ? (
        <span className="text-sm font-medium truncate" title={value}>
          {value}
        </span>
      ) : (
        <span className="text-sm font-medium text-muted-foreground/50">—</span>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// ProfileSection
// -----------------------------------------------------------------------------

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
      <div className="space-y-6">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <Skeleton className="h-5 w-32" />
          </div>
          <div className="flex items-start gap-6">
            <Skeleton className="h-24 w-24 rounded-full" />
            <div className="space-y-4 flex-1">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-40" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="rounded-xl border border-border bg-card p-5 py-16 text-center">
        <User className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <p className="text-muted-foreground">Nu ești autentificat</p>
      </div>
    );
  }

  const sid = profile.id;

  return (
    <>
      <div className="space-y-6">
        {/* Profile + Account merged into one card (CompanyInfoTab pattern) */}
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <User className="h-4 w-4 text-primary" />
              Profilul Meu
            </h3>
            <Button size="xs" onClick={() => setIsEditOpen(true)}>
              <Pencil className="h-3.5 w-3.5 mr-1" />
              Editează
            </Button>
          </div>

          <Section
            title="Date Personale"
            icon={IdCard}
            storageKey={`crm:setari_profil_personale:${sid}`}
          >
            <div className="flex flex-col md:flex-row items-start gap-6 mt-1">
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

              {/* Personal Info — same field grid as CompanyInfoTab */}
              <div className="grid grid-cols-1 xl:grid-cols-2 flex-1 w-full">
                <Field label="Nume complet" value={profile.full_name} />
                <Field label="Email" value={profile.email} />
                <Field label="Telefon" value={profile.phone} />
                <Field label="Poziție" value={profile.position} />
              </div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              className="md:hidden mt-3"
              onClick={handleAvatarClick}
            >
              <Camera className="h-4 w-4 mr-1.5" />
              Schimbă poza
            </Button>
          </Section>

          <div className="py-5 px-3.5 first:pt-0 last:pb-0 border-b border-border last:border-b-0">
            <div className="flex items-center gap-1.5 py-1">
              <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
                Informații Cont
              </span>
            </div>
            <div className="grid grid-cols-1 xl:grid-cols-2 mt-1">
              <Field label="Rol" value={roleLabel(role)} />
              <Field label="Membru din" value={safeFormatDate(profile.created_at, 'dd MMM yyyy')} />
              <Field
                label="Ultima logare"
                value={safeFormatDate(profile.last_login, 'dd MMM yyyy, HH:mm')}
              />
            </div>
          </div>
        </div>

        {/* Notificări — merged into Profil tab per 7-tab restructure */}
        <NotificationsSection />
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
