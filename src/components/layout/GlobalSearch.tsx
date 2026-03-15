import {
  BarChart3,
  Car,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Route,
  Search,
  Settings,
  Target,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface SearchResult {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: typeof Car;
}

const PAGES = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { label: 'Inventar', href: '/cars', icon: Car },
  { label: 'Clienți', href: '/customers', icon: Users },
  { label: 'Documente', href: '/documente', icon: FileText },
  { label: 'Test Drive-uri', href: '/test-drives', icon: Route },
  { label: 'Pipeline', href: '/pipeline', icon: BarChart3 },
  { label: 'Task-uri', href: '/tasks', icon: ClipboardList },
  { label: 'Rapoarte', href: '/reports', icon: BarChart3 },
  { label: 'Setări', href: '/settings', icon: Settings },
];

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cars, setCars] = useState<SearchResult[]>([]);
  const [customers, setCustomers] = useState<SearchResult[]>([]);
  const [leads, setLeads] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const { dealershipId } = useAuth();
  const navigate = useNavigate();

  // Ctrl+K shortcut
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);

  // Search DB when query changes
  const search = useCallback(
    async (q: string) => {
      if (!dealershipId || q.length < 2) {
        setCars([]);
        setCustomers([]);
        setLeads([]);
        return;
      }

      setIsSearching(true);
      const normalize = (s: string) =>
        s
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
      const term = normalize(q);

      const [carsRes, customersRes, leadsRes] = await Promise.all([
        supabase
          .from('cars')
          .select('id, make, model, year, stock_number, status, vin')
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null)
          .limit(100),
        supabase
          .from('customers')
          .select('id, first_name, last_name, company_name, customer_type, phone, city')
          .eq('dealership_id', dealershipId)
          .is('deleted_at', null)
          .limit(100),
        supabase
          .from('sales_pipeline')
          .select('id, deal_name, stage, expected_price, customers(first_name, last_name)')
          .eq('dealership_id', dealershipId)
          .limit(100),
      ]);

      const carsFiltered = (carsRes.data || [])
        .filter((c) =>
          normalize(`${c.make} ${c.model} ${c.year} ${c.stock_number} ${c.vin || ''}`).includes(
            term
          )
        )
        .slice(0, 5);
      const customersFiltered = (customersRes.data || [])
        .filter((c) =>
          normalize(
            `${c.first_name || ''} ${c.last_name || ''} ${c.company_name || ''} ${c.phone || ''} ${c.city || ''}`
          ).includes(term)
        )
        .slice(0, 5);
      const leadsFiltered = (leadsRes.data || [])
        .filter((l: any) => normalize(l.deal_name || '').includes(term))
        .slice(0, 5);

      setCars(
        carsFiltered.map((c) => ({
          id: c.id,
          label: `${c.make} ${c.model} ${c.year}`,
          description: `#${c.stock_number} · ${c.status === 'available' ? 'Disponibil' : c.status === 'reserved' ? 'Rezervat' : c.status === 'sold' ? 'Vândut' : c.status}`,
          href: `/cars/${c.id}`,
          icon: Car,
        }))
      );

      setCustomers(
        customersFiltered.map((c) => ({
          id: c.id,
          label:
            c.customer_type === 'business' && c.company_name
              ? c.company_name
              : [c.first_name, c.last_name].filter(Boolean).join(' ') || 'Client',
          description: c.customer_type === 'business' ? 'PJ' : 'PF',
          href: `/customers/${c.id}`,
          icon: Users,
        }))
      );

      const STAGE_LABELS: Record<string, string> = {
        new: 'Nou',
        contacted: 'Contactat',
        negotiation: 'Negociere',
        won: 'Câștigat',
        lost: 'Pierdut',
      };

      setLeads(
        leadsFiltered.map((l: any) => ({
          id: l.id,
          label: l.deal_name,
          description: `${STAGE_LABELS[l.stage] || l.stage}${l.customers ? ` · ${[l.customers.first_name, l.customers.last_name].filter(Boolean).join(' ')}` : ''}`,
          href: `/pipeline/deals/${l.id}`,
          icon: Target,
        }))
      );

      setIsSearching(false);
    },
    [dealershipId]
  );

  useEffect(() => {
    const timer = setTimeout(() => search(query), 300);
    return () => clearTimeout(timer);
  }, [query, search]);

  const handleSelect = (href: string) => {
    setOpen(false);
    setQuery('');
    navigate(href);
  };

  // Filter pages by query
  const filteredPages =
    query.length > 0
      ? PAGES.filter((p) => {
          const normalize = (s: string) =>
            s
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase();
          return normalize(p.label).includes(normalize(query));
        })
      : PAGES;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="hidden md:flex items-center gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors w-64 lg:w-80"
      >
        <Search className="h-4 w-4" />
        <span>Caută...</span>
        <kbd className="pointer-events-none ml-4 hidden select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 sm:flex">
          <span className="text-xs">Ctrl</span>K
        </kbd>
      </button>

      {/* Mobile: just icon */}
      <button
        onClick={() => setOpen(true)}
        className="md:hidden flex items-center justify-center h-9 w-9 rounded-md hover:bg-accent transition-colors"
        aria-label="Caută"
      >
        <Search className="h-5 w-5" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="overflow-hidden p-0 shadow-lg">
          <Command
            shouldFilter={false}
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-group]]:px-2 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-3 [&_[cmdk-item]_svg]:h-5 [&_[cmdk-item]_svg]:w-5"
          >
            <CommandInput
              placeholder="Caută mașini, clienți, lead-uri..."
              value={query}
              onValueChange={setQuery}
            />
            {!query && (
              <p className="px-4 pb-2 text-xs text-muted-foreground">
                Scrie pentru a căuta în toate categoriile
              </p>
            )}
            <CommandList>
              <CommandEmpty>{isSearching ? 'Se caută...' : 'Niciun rezultat găsit.'}</CommandEmpty>

              {cars.length > 0 && (
                <CommandGroup heading="Mașini">
                  {cars.map((car) => (
                    <CommandItem key={car.id} onSelect={() => handleSelect(car.href)}>
                      <Car className="mr-2 h-4 w-4 text-muted-foreground" />
                      <div className="flex flex-col">
                        <span>{car.label}</span>
                        <span className="text-xs text-muted-foreground">{car.description}</span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {customers.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="Clienți">
                    {customers.map((c) => (
                      <CommandItem key={c.id} onSelect={() => handleSelect(c.href)}>
                        <Users className="mr-2 h-4 w-4 text-muted-foreground" />
                        <div className="flex flex-col">
                          <span>{c.label}</span>
                          <span className="text-xs text-muted-foreground">{c.description}</span>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {leads.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="Lead-uri">
                    {leads.map((l) => (
                      <CommandItem key={l.id} onSelect={() => handleSelect(l.href)}>
                        <Target className="mr-2 h-4 w-4 text-muted-foreground" />
                        <div className="flex flex-col">
                          <span>{l.label}</span>
                          <span className="text-xs text-muted-foreground">{l.description}</span>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              <CommandSeparator />
              <CommandGroup heading="Pagini">
                {filteredPages.map((page) => (
                  <CommandItem key={page.href} onSelect={() => handleSelect(page.href)}>
                    <page.icon className="mr-2 h-4 w-4 text-muted-foreground" />
                    <span>{page.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
