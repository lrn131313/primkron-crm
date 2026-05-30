import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ArrowLeft, Clock, Globe, Monitor, UserRound } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { type FieldDef, FieldGrid } from '@/components/customers/FieldGrid';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAdminMemberDetail } from '@/hooks/useAdminMemberDetail';

const ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  saas_admin: 'Saas Admin',
  manager: 'Manager',
  agent: 'Agent',
  service: 'Service',
  mechanic: 'Mecanic',
};

const fmtDateTime = (iso: string | null | undefined): string | null =>
  iso ? format(new Date(iso), 'dd MMM yyyy HH:mm', { locale: ro }) : null;
const fmtDate = (iso: string | null | undefined): string | null =>
  iso ? format(new Date(iso), 'dd MMM yyyy', { locale: ro }) : null;

const ACTION_LABEL: Record<string, string> = {
  login: 'Autentificare',
  logout: 'Deconectare',
  failed_login: 'Autentificare eșuată',
};

const initials = (name: string | null, email: string | null): string => {
  const source = (name ?? email ?? '?').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export default function AdminMemberDetail() {
  const { id, userId } = useParams<{ id: string; userId: string }>();
  const { data, isLoading, isError } = useAdminMemberDetail(userId);
  const backTo = `/administrare/dealeri/${id ?? ''}`;

  return (
    <div className="min-h-full flex flex-col space-y-5">
      <Button
        asChild
        variant="ghost"
        size="sm"
        className="self-start gap-1 -ml-2 text-muted-foreground"
      >
        <Link to={backTo}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Înapoi la dealer
        </Link>
      </Button>

      {isLoading ? (
        <AdminStateBlock variant="loading" />
      ) : isError || !data ? (
        <AdminStateBlock variant="error" message="Nu s-a putut încărca acest membru." />
      ) : (
        (() => {
          const p = data.profile;
          const roleLabels = data.roles.map((r) => ROLE_LABEL[r] ?? r);

          const profilFields: FieldDef[] = [
            { label: 'Nume complet', value: p.full_name },
            { label: 'Prenume', value: p.first_name },
            { label: 'Nume', value: p.last_name },
            { label: 'Email', value: p.email, copyable: true, linkType: 'email' },
            { label: 'Telefon', value: p.phone, copyable: true, linkType: 'phone' },
            { label: 'Funcție', value: p.position },
            { label: 'Rol', value: roleLabels.length > 0 ? roleLabels.join(', ') : null },
            { label: 'Limbă', value: p.language },
          ];

          const sistemFields: FieldDef[] = [
            { label: 'ID Utilizator', value: p.id, copyable: true },
            { label: 'ID Dealer', value: p.dealership_id, copyable: true },
            { label: 'Status', value: p.is_active ? 'Activ' : 'Inactiv' },
            { label: 'Data adăugării', value: fmtDate(p.created_at) },
            { label: 'Ultimul login', value: fmtDateTime(p.last_login) ?? 'Niciodată' },
            { label: 'Adăugat de', value: p.created_by },
          ];

          return (
            <>
              {/* Identity header */}
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-11 w-11 shrink-0 rounded-full bg-muted flex items-center justify-center text-sm font-semibold">
                  {p.avatar_url ? (
                    <img
                      src={p.avatar_url}
                      alt=""
                      className="h-full w-full rounded-full object-cover"
                    />
                  ) : (
                    <span>{initials(p.full_name, p.email)}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <h1 className="text-xl font-bold truncate">
                    {p.full_name ?? p.email ?? 'Membru'}
                  </h1>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {roleLabels.map((r) => (
                      <Badge key={r} variant="outline" className="text-[10px]">
                        {r}
                      </Badge>
                    ))}
                    {!p.is_active && (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Inactiv
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              {/* Profil + Sistem */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 mb-4 h-8">
                  <UserRound className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h3 className="text-sm font-semibold">Detalii membru</h3>
                </div>
                <FieldGrid
                  title="Profil"
                  bare
                  collapsible
                  defaultExpanded
                  storageKey={`admin-member-profil:${p.id}`}
                  fields={profilFields}
                />
                <FieldGrid
                  title="Sistem"
                  bare
                  collapsible
                  defaultExpanded
                  storageKey={`admin-member-sistem:${p.id}`}
                  fields={sistemFields}
                />
              </div>

              {/* Istoric autentificări */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 mb-4 h-8">
                  <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h3 className="text-sm font-semibold">Istoric autentificări</h3>
                </div>
                {data.login_history.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Niciun eveniment de autentificare.
                  </p>
                ) : (
                  <ul className="divide-y divide-border rounded-md border">
                    {data.login_history.map((h) => (
                      <li key={h.id} className="px-3.5 py-2.5 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">
                            {ACTION_LABEL[h.action ?? ''] ?? h.action ?? 'Eveniment'}
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {fmtDateTime(h.created_at)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <Globe className="h-3 w-3" aria-hidden="true" />
                            {h.ip_address ?? '—'}
                          </span>
                          {h.user_agent && (
                            <span className="inline-flex items-center gap-1 min-w-0">
                              <Monitor className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate max-w-md">{h.user_agent}</span>
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          );
        })()
      )}
    </div>
  );
}
