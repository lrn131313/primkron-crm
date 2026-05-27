import { Building2, History, Layout, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { useAdminSearch } from '@/hooks/useAdminSearch';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const { data, isLoading } = useAdminSearch(debounced);

  // Debounce query → debounced (150ms, matches admin_search RPC throttle window)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 150);
    return () => clearTimeout(t);
  }, [query]);

  // Reset query when the palette closes so reopening starts fresh
  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const handleSelect = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  const totalResults =
    (data?.dealers?.length ?? 0) +
    (data?.users?.length ?? 0) +
    (data?.pages?.length ?? 0) +
    (data?.auditLog?.length ?? 0);

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Paletă comenzi admin"
      description="Caută dealeri, utilizatori, pagini și înregistrări din jurnalul de audit."
    >
      <CommandInput
        placeholder="Caută dealer, utilizator, pagină sau audit log..."
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        {isLoading && <div className="p-3 text-xs text-muted-foreground">Se caută...</div>}

        {!isLoading && debounced.length === 0 && (
          <CommandEmpty>Începe să tastezi numele unui dealer, utilizator sau pagină.</CommandEmpty>
        )}

        {!isLoading && debounced.length > 0 && data && totalResults === 0 && (
          <CommandEmpty>Niciun rezultat. Verifică ortografia sau caută după CUI.</CommandEmpty>
        )}

        {data?.dealers && data.dealers.length > 0 && (
          <CommandGroup heading={`Dealeri (${data.dealers.length})`}>
            {data.dealers.map((d) => (
              <CommandItem
                key={d.id}
                value={`dealer-${d.id}-${d.company_name}-${d.cui}`}
                onSelect={() => handleSelect(`/administrare/dealeri/${d.id}`)}
              >
                <Building2 aria-hidden="true" className="h-4 w-4 mr-2 text-muted-foreground" />
                <div className="flex-1">
                  <div className="text-sm">{d.company_name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {d.cui} · {d.email}
                  </div>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {data?.users && data.users.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={`Utilizatori (${data.users.length})`}>
              {data.users.map((u) => (
                <CommandItem
                  key={u.id}
                  value={`user-${u.id}-${u.full_name}-${u.email}`}
                  onSelect={() => {
                    if (u.dealership_id) {
                      handleSelect(`/administrare/dealeri/${u.dealership_id}?tab=users`);
                    }
                  }}
                >
                  <User aria-hidden="true" className="h-4 w-4 mr-2 text-muted-foreground" />
                  <div className="flex-1">
                    <div className="text-sm">{u.full_name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {u.email}
                      {u.dealership_name && ` · ${u.dealership_name}`}
                    </div>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {data?.pages && data.pages.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={`Pagini (${data.pages.length})`}>
              {data.pages.map((p) => (
                <CommandItem
                  key={p.path}
                  value={`page-${p.label}`}
                  onSelect={() => handleSelect(p.path)}
                >
                  <Layout aria-hidden="true" className="h-4 w-4 mr-2 text-muted-foreground" />
                  <span className="text-sm">{p.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {data?.auditLog && data.auditLog.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={`Audit log (${data.auditLog.length})`}>
              {data.auditLog.map((a) => (
                <CommandItem
                  key={a.id}
                  value={`audit-${a.id}-${a.description}`}
                  onSelect={() =>
                    handleSelect(`/administrare/jurnal-audit?q=${encodeURIComponent(debounced)}`)
                  }
                >
                  <History aria-hidden="true" className="h-4 w-4 mr-2 text-muted-foreground" />
                  <div className="flex-1">
                    <div className="text-sm truncate">{a.description}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {a.entity_type}
                      {a.dealership_name && ` · ${a.dealership_name}`}
                    </div>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
