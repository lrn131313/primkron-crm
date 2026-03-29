import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Clock,
  FileText,
  Globe,
  type LucideIcon,
  Mail,
  MessageSquare,
  Phone,
  Smartphone,
  User,
  Users,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import {
  CHANNEL_LABELS,
  type CommChannel,
  type CommunicationLog,
  DIRECTION_LABELS,
} from '@/hooks/useCommunicationLogs';

// --- Helpers ---

const safeFormat = (dateStr: string | null | undefined, fmt: string): string | null => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return format(d, fmt, { locale: ro });
};

const CHANNEL_ICONS: Record<CommChannel, typeof Phone> = {
  phone: Phone,
  sms: Smartphone,
  email: Mail,
  whatsapp: MessageSquare,
  in_person: Users,
  other: Globe,
};

// --- MetadataRow ---

function MetadataRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  if (!children) return null;
  return (
    <div className="flex items-start gap-3 py-2">
      <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
      <div className="grid grid-cols-[100px_1fr] gap-2 flex-1 min-w-0">
        <span className="text-sm text-muted-foreground font-medium">{label}</span>
        <span className="text-sm font-medium">{children}</span>
      </div>
    </div>
  );
}

// --- Dialog ---

interface CommunicationLogViewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  log: CommunicationLog | null;
}

export function CommunicationLogViewDialog({
  open,
  onOpenChange,
  log,
}: CommunicationLogViewDialogProps) {
  if (!log) return null;

  const ChannelIcon = CHANNEL_ICONS[log.channel] || Globe;
  const DirectionIcon = log.direction === 'inbound' ? ArrowDownLeft : ArrowUpRight;
  const durationMin = log.duration_seconds ? Math.round(log.duration_seconds / 60) : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="pb-0">
          <DialogTitle className="text-lg font-bold leading-snug">
            {log.subject || 'Comunicare'}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {CHANNEL_LABELS[log.channel]} &middot; {DIRECTION_LABELS[log.direction]}
          </DialogDescription>
        </DialogHeader>

        {/* Description card (like TaskViewDialog) */}
        {log.body_preview && (
          <div className="rounded-md bg-muted/50 border border-border/60 px-3 py-2.5">
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{log.body_preview}</p>
          </div>
        )}

        <Separator />

        <div className="space-y-0">
          {/* Canal */}
          <MetadataRow icon={ChannelIcon} label="Canal">
            {CHANNEL_LABELS[log.channel]}
          </MetadataRow>

          {/* Direcție */}
          <MetadataRow icon={DirectionIcon} label="Direcție">
            {DIRECTION_LABELS[log.direction]}
          </MetadataRow>

          {/* Data */}
          <MetadataRow icon={Calendar} label="Data">
            {safeFormat(log.started_at, 'd MMMM yyyy, HH:mm')}
          </MetadataRow>

          {/* Durată */}
          <MetadataRow icon={Clock} label="Durată">
            {durationMin > 0 ? `${durationMin} min` : null}
          </MetadataRow>

          {/* Agent */}
          <MetadataRow icon={User} label="Agent">
            {log.agent?.full_name || 'Necunoscut'}
          </MetadataRow>

          {/* Detalii removed — shown as description card above */}
        </div>

        <Separator />

        <div className="text-xs text-muted-foreground pt-2 text-right">
          Creat pe {safeFormat(log.created_at, 'd MMMM yyyy, HH:mm')}
        </div>
      </DialogContent>
    </Dialog>
  );
}
