import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Activity } from 'lucide-react';
import { useState } from 'react';
import { type ActivityFilter, useAdminActivityFeed } from '@/hooks/useAdminActivityFeed';
import { AdminStateBlock } from './AdminStateBlock';

export function AdminActivityFeed() {
  // V1: default to 'all' — Highlights filter targets signup/plan_change/sale_won which
  // emit ~0 rows in production today (only contract_signed exists). When those event
  // types start being emitted, users can flip to 'Highlights' manually.
  // See Slice 1 code-quality review note in 2026-05-26-admin-ux-polish plan.
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const { data, isLoading, isError, connected, refetch } = useAdminActivityFeed(filter);

  return (
    <div className="rounded-md border bg-card p-3">
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-semibold flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full ${
              connected ? 'bg-emerald-500 animate-pulse' : 'bg-muted-foreground'
            }`}
          />
          Activitate live
          <span className="sr-only">
            {connected ? 'conectat' : 'deconectat — folosesc polling'}
          </span>
        </div>
        <div className="flex gap-1 text-xs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'highlights'}
            onClick={() => setFilter('highlights')}
            className={`px-2 py-0.5 rounded ${
              filter === 'highlights'
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-muted'
            }`}
          >
            Highlights
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`px-2 py-0.5 rounded ${
              filter === 'all'
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:bg-muted'
            }`}
          >
            Toate
          </button>
        </div>
      </div>

      {isLoading ? (
        <AdminStateBlock variant="loading" />
      ) : isError ? (
        <div role="alert">
          <AdminStateBlock
            variant="error"
            message="Nu s-a putut încărca activitatea."
            onRetry={() => refetch()}
          />
        </div>
      ) : !data || data.length === 0 ? (
        <AdminStateBlock
          variant="empty"
          icon={<Activity aria-hidden="true" className="h-8 w-8" />}
          title="Nicio activitate recentă"
          description={
            filter === 'highlights' ? 'Schimbă în „Toate" pentru a vedea audit log complet.' : ''
          }
        />
      ) : (
        <ul className="flex flex-col gap-1">
          {data.map((a) => (
            <li
              key={a.id}
              className="rounded-md bg-muted/40 px-2 py-1.5 text-xs flex items-center gap-2"
            >
              <span className="font-mono tabular-nums text-[10px] text-muted-foreground shrink-0">
                {a.created_at
                  ? formatDistanceToNow(new Date(a.created_at), {
                      addSuffix: false,
                      locale: ro,
                    })
                  : '—'}
              </span>
              <span className="truncate">
                {a.dealership_name && <strong>{a.dealership_name} · </strong>}
                {a.description ?? a.action_type}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
