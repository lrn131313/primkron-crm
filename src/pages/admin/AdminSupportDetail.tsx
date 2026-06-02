import {
  Building2,
  FolderOpen,
  LifeBuoy,
  Mail,
  MessageSquare,
  Paperclip,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { DetailPageHeader } from '@/components/detail-pages/DetailPageHeader';
import { type KPICardConfig, kpiColors } from '@/components/detail-pages/DetailPageKPIs';
import { DetailPageLayout } from '@/components/detail-pages/DetailPageLayout';
import type { SidebarSection } from '@/components/detail-pages/DetailPageSidebar';
import { useDetailPageTabs } from '@/components/detail-pages/useDetailPageTabs';
import { Badge } from '@/components/ui/badge';
import {
  type AdminSupportTicket,
  signSupportAttachments,
  useAdminSupportTicket,
  useSetSupportStatus,
} from '@/hooks/useAdminSupport';
import type { SupportAttachmentMeta } from '@/hooks/useSupportTickets';
import {
  SUPPORT_STATUS_BADGE,
  SUPPORT_STATUSES,
  supportCategoryLabel,
  supportStatusLabel,
} from '@/lib/supportLabels';
import { safeFormatDate } from '@/lib/utils';

type SignedAttachment = SupportAttachmentMeta & { url: string | null };

const VALID_TABS = ['mesaj', 'detalii'];

const STATUS_OPTIONS = SUPPORT_STATUSES.map((s) => ({
  value: s.code,
  label: s.label,
  triggerClass: SUPPORT_STATUS_BADGE[s.code],
}));

function MetaRow({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5 px-2 rounded-md hover:bg-muted/50 transition-colors">
      <span className="text-xs text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </span>
      <span className="text-sm font-medium truncate" title={value}>
        {value}
      </span>
    </div>
  );
}

function AttachmentThumb({ attachment }: { attachment: SignedAttachment }) {
  const [failed, setFailed] = useState(false);
  // null URL (signing failed) OR a signed URL that 404s at render (object gone /
  // TTL edge / RLS) both collapse to the same "Indisponibil" placeholder.
  if (!attachment.url || failed) {
    return (
      <div
        className="flex h-24 w-24 items-center justify-center rounded-md border bg-muted text-xs text-muted-foreground"
        title={attachment.name}
      >
        Indisponibil
      </div>
    );
  }
  return (
    <a
      href={attachment.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative block"
      title={attachment.name}
    >
      <img
        src={attachment.url}
        alt={attachment.name}
        onError={() => setFailed(true)}
        className="h-24 w-24 rounded-md border object-cover transition-opacity group-hover:opacity-80"
      />
    </a>
  );
}

function MessageTab({
  ticket,
  attachments,
}: {
  ticket: AdminSupportTicket;
  attachments: SignedAttachment[];
}) {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary" />
            Mesaj
          </h3>
          <Badge variant="outline" className="font-normal">
            {supportCategoryLabel(ticket.category)}
          </Badge>
        </div>
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{ticket.message}</p>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Paperclip className="h-4 w-4 text-primary" />
            Atașamente
          </h3>
        </div>
        {attachments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Niciun atașament.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {attachments.map((a) => (
              <AttachmentThumb key={a.path} attachment={a} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DetailsTab({ ticket }: { ticket: AdminSupportTicket }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <FolderOpen className="h-4 w-4 text-primary" />
          Detalii solicitare
        </h3>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2">
        <MetaRow label="Dealer" value={ticket.company_name ?? '—'} icon={Building2} />
        <MetaRow label="Solicitant" value={ticket.created_by_name ?? '—'} icon={User} />
        <MetaRow label="Email solicitant" value={ticket.created_by_email ?? '—'} icon={Mail} />
        <MetaRow
          label="Categorie"
          value={supportCategoryLabel(ticket.category)}
          icon={FolderOpen}
        />
        <MetaRow label="Status" value={supportStatusLabel(ticket.status)} icon={LifeBuoy} />
        <MetaRow
          label="Trimis"
          value={safeFormatDate(ticket.created_at, 'dd MMM yyyy, HH:mm')}
          icon={MessageSquare}
        />
        <MetaRow
          label="Ultima actualizare"
          value={safeFormatDate(ticket.updated_at, 'dd MMM yyyy, HH:mm')}
          icon={MessageSquare}
        />
        {ticket.resolved_at && (
          <MetaRow
            label="Rezolvat"
            value={safeFormatDate(ticket.resolved_at, 'dd MMM yyyy, HH:mm')}
            icon={MessageSquare}
          />
        )}
      </div>
    </div>
  );
}

export default function AdminSupportDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: ticket, isLoading, isError } = useAdminSupportTicket(id);
  const setStatus = useSetSupportStatus();
  const { activeTab, changeTab } = useDetailPageTabs({
    validTabs: VALID_TABS,
    defaultTab: 'mesaj',
  });

  const [attachments, setAttachments] = useState<SignedAttachment[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (!ticket || ticket.attachments.length === 0) {
      setAttachments([]);
      return;
    }
    signSupportAttachments(ticket.attachments).then((signed) => {
      if (!cancelled) setAttachments(signed);
    });
    return () => {
      cancelled = true;
    };
  }, [ticket]);

  const sidebarSections: SidebarSection[] = [
    {
      key: 'general',
      label: 'General',
      items: [
        { id: 'mesaj', label: 'Mesaj', Icon: MessageSquare },
        { id: 'detalii', label: 'Detalii', Icon: FolderOpen },
      ],
    },
  ];

  const content = ticket
    ? {
        identity: (
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-blue-100 dark:bg-blue-950 p-2 rounded-md shrink-0">
              <LifeBuoy className="h-5 w-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold truncate" title={ticket.subject}>
                {ticket.subject}
              </h1>
              <p className="text-sm text-muted-foreground truncate">{ticket.company_name ?? '—'}</p>
            </div>
          </div>
        ),
        kpiConfigs: {
          default: [
            {
              label: 'Status',
              value: supportStatusLabel(ticket.status),
              icon: LifeBuoy,
              iconBg: kpiColors.blue.bg,
              iconColor: kpiColors.blue.text,
            },
            {
              label: 'Categorie',
              value: supportCategoryLabel(ticket.category),
              icon: FolderOpen,
              iconBg: kpiColors.purple.bg,
              iconColor: kpiColors.purple.text,
            },
            {
              label: 'Atașamente',
              value: String(ticket.attachments.length),
              icon: Paperclip,
              iconBg: kpiColors.amber.bg,
              iconColor: kpiColors.amber.text,
            },
          ] satisfies KPICardConfig[],
        },
        tabs: [
          { id: 'mesaj', content: <MessageTab ticket={ticket} attachments={attachments} /> },
          { id: 'detalii', content: <DetailsTab ticket={ticket} /> },
        ],
      }
    : null;

  return (
    <DetailPageLayout
      isLoading={isLoading}
      entityExists={!isError && !!ticket}
      notFoundRedirect="/administrare/suport"
      notFoundMessage="Solicitarea de suport nu a putut fi încărcată."
      header={
        <DetailPageHeader
          backTo="/administrare/suport"
          backLabel="Înapoi la suport"
          identity={
            content?.identity ?? <span className="text-lg font-bold">Solicitare suport</span>
          }
          status={ticket?.status}
          statusOptions={STATUS_OPTIONS}
          onStatusChange={(value) =>
            ticket ? setStatus.mutateAsync({ ticketId: ticket.id, status: value }) : undefined
          }
          isStatusDisabled={setStatus.isPending}
        />
      }
      sidebarSections={sidebarSections}
      sidebarStorageKey="admin-support-nav-collapsed"
      activeTab={activeTab}
      onTabChange={changeTab}
      kpiConfigs={content?.kpiConfigs ?? {}}
      tabs={content?.tabs ?? []}
    />
  );
}
