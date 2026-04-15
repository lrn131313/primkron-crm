import {
  BarChart3,
  Calendar,
  Car,
  CarFront,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  Mail,
  Phone,
  Route,
  Search,
  Settings,
  Target,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { Modal, ModalContent, ModalTitle } from '@/components/ui/modal';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface SearchResult {
  id: string;
  label: string;
  description: string;
  secondaryInfo?: string;
  href: string;
  icon: typeof Car;
}

const PAGES = [
  { label: 'Dashboard', href: '/', icon: LayoutDashboard },
  { label: 'Inventar', href: '/masini', icon: CarFront },
  { label: 'Clienți', href: '/clienti', icon: Users },
  { label: 'Documente', href: '/documente', icon: FileText },
  { label: 'Test Drive-uri', href: '/test-drive', icon: Route },
  { label: 'Pipeline', href: '/pipeline', icon: BarChart3 },
  { label: 'Task-uri', href: '/sarcini', icon: ClipboardList },
  { label: 'Calendar', href: '/calendar', icon: Calendar },
  { label: 'Vânzări', href: '/vanzari', icon: CreditCard },
  { label: 'Rapoarte', href: '/rapoarte', icon: BarChart3 },
  { label: 'Setări', href: '/setari', icon: Settings },
];

const _QUICK_ACTIONS = [
  { label: 'Client nou', href: '/clienti/nou', icon: Users },
  { label: 'Mașină nouă', href: '/masini/nou', icon: Car },
  { label: 'Deal nou', href: '/pipeline?action=new', icon: Target },
  { label: 'Document nou', href: '/documente/lista?action=new', icon: FileText },
  { label: 'Task nou', href: '/sarcini?action=new', icon: ClipboardList },
];

const STAGE_LABELS: Record<string, string> = {
  new: 'Nou',
  nou: 'Nou',
  contact_initial: 'Contact Inițial',
  contacted: 'Contactat',
  oferta_trimisa: 'Ofertă Trimisă',
  negotiation: 'Negociere',
  negociere: 'Negociere',
  test_drive: 'Test Drive',
  oferta_acceptata: 'Ofertă Acceptată',
  finantare: 'Finanțare',
  documente: 'Documente',
  castigat: 'Câștigat',
  closed_won: 'Câștigat',
  won: 'Câștigat',
  pierdut: 'Pierdut',
  closed_lost: 'Pierdut',
  lost: 'Pierdut',
};

const CAR_STATUS_LABELS: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  sold: 'Vândut',
  sold_pending: 'Vânzare în curs',
  in_transit: 'În tranzit',
  in_compliance: 'Conformizare',
};

const CONTRACT_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  generated: 'Generat',
  in_progress: 'În desfășurare',
  signed: 'Semnat',
  no_show: 'Neprezentare',
  cancelled: 'Anulat',
};

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cars, setCars] = useState<SearchResult[]>([]);
  const [customers, setCustomers] = useState<SearchResult[]>([]);
  const [leads, setLeads] = useState<SearchResult[]>([]);
  const [documents, setDocuments] = useState<SearchResult[]>([]);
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

  const searchRequestId = useRef(0);

  // Detect category prefix
  const parseQuery = useCallback((q: string): { prefix: string | null; term: string } => {
    const prefixMatch = q.match(/^([cmdtm]):(.+)/i);
    if (prefixMatch) {
      return { prefix: prefixMatch[1].toLowerCase(), term: prefixMatch[2].trim() };
    }
    return { prefix: null, term: q };
  }, []);

  // Search DB when query changes
  const search = useCallback(
    async (q: string) => {
      if (!dealershipId || q.length < 2) {
        setCars([]);
        setCustomers([]);
        setLeads([]);
        setDocuments([]);
        return;
      }

      setIsSearching(true);
      const currentRequestId = ++searchRequestId.current;
      const { prefix, term } = parseQuery(q);

      const normalize = (s: string) =>
        s
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
      const _normalizedTerm = normalize(term);

      // Sanitize for PostgREST .or() filters — escape special chars
      const sanitize = (s: string) => s.replace(/[%,()\\*"_]/g, '');
      const safeTerm = sanitize(term);
      const ilikeTerm = `%${safeTerm}%`;

      // Token splitting for multi-field smart search
      const tokens = normalize(term)
        .split(/\s+/)
        .filter((t) => t.length >= 2);

      if (tokens.length === 0) {
        setCars([]);
        setCustomers([]);
        setLeads([]);
        setDocuments([]);
        setIsSearching(false);
        return;
      }

      const shouldSearchCars = !prefix || prefix === 'm';
      const shouldSearchCustomers = !prefix || prefix === 'c';
      const shouldSearchLeads = !prefix || prefix === 'd';
      const shouldSearchDocs = !prefix || prefix === 't';

      const promises: Promise<void>[] = [];

      // Cars search — smart multi-token search across all fields
      // e.g. "kia verde" → token ["kia", "verde"] → match make=Kia AND color_exterior=Verde
      if (shouldSearchCars) {
        promises.push(
          (async () => {
            // Fetch broader set, filter client-side with token matching
            // For small inventories (15-500 cars) this is fast and avoids complex SQL
            const { data } = await supabase
              .from('cars')
              .select(
                'id, make, model, year, stock_number, status, vin, list_price, mileage, color_exterior, color_type, fuel_type, body_type, transmission, engine, horsepower, trim'
              )
              .eq('dealership_id', dealershipId)
              .is('deleted_at', null)
              .limit(500);

            // Split query into tokens, each must match at least one field
            const tokens = normalize(term)
              .split(/\s+/)
              .filter((t) => t.length >= 2);

            const filtered = (data || [])
              .filter((car) => {
                // Build searchable string from all relevant fields
                const searchStr = normalize(
                  [
                    car.make,
                    car.model,
                    car.year,
                    car.stock_number,
                    car.vin,
                    car.color_exterior,
                    car.color_type,
                    car.fuel_type,
                    car.body_type,
                    car.transmission,
                    car.engine,
                    car.trim,
                    car.horsepower ? `${car.horsepower}cp` : '',
                  ]
                    .filter(Boolean)
                    .join(' ')
                );
                // Every token must appear somewhere in the combined string
                return tokens.every((token) => searchStr.includes(token));
              })
              .slice(0, 5);

            if (currentRequestId !== searchRequestId.current) return;
            setCars(
              filtered.map((c) => {
                const price = c.list_price
                  ? new Intl.NumberFormat('ro-RO', {
                      style: 'currency',
                      currency: 'EUR',
                      minimumFractionDigits: 0,
                    }).format(c.list_price)
                  : null;
                const km = c.mileage ? `${Number(c.mileage).toLocaleString('ro-RO')} km` : null;
                const colorInfo = c.color_exterior || null;
                return {
                  id: c.id,
                  label: `${c.make} ${c.model} (${c.year})`,
                  description: `#${c.stock_number || '—'} · ${CAR_STATUS_LABELS[c.status] || c.status}${colorInfo ? ` · ${colorInfo}` : ''}`,
                  secondaryInfo: [price, km].filter(Boolean).join(' · ') || undefined,
                  href: `/masini/${c.id}`,
                  icon: Car,
                };
              })
            );
          })()
        );
      } else {
        setCars([]);
      }

      // Customers search — smart token matching across all fields
      if (shouldSearchCustomers) {
        promises.push(
          (async () => {
            const { data } = await supabase
              .from('customers')
              .select(
                'id, first_name, last_name, company_name, customer_type, phone, email, city, lead_status, cnp, cui'
              )
              .eq('dealership_id', dealershipId)
              .is('deleted_at', null)
              .limit(200);

            const filtered = (data || [])
              .filter((c) => {
                const searchStr = normalize(
                  [
                    c.first_name,
                    c.last_name,
                    c.company_name,
                    c.phone,
                    c.email,
                    c.city,
                    c.cnp,
                    c.cui,
                  ]
                    .filter(Boolean)
                    .join(' ')
                );
                return tokens.every((token) => searchStr.includes(token));
              })
              .slice(0, 5);

            if (currentRequestId !== searchRequestId.current) return;
            setCustomers(
              filtered.map((c) => {
                const name =
                  c.customer_type === 'business' && c.company_name
                    ? c.company_name
                    : [c.first_name, c.last_name].filter(Boolean).join(' ') || 'Client';
                const typeBadge = c.customer_type === 'business' ? 'PJ' : 'PF';
                const contactInfo = [c.phone, c.email].filter(Boolean).join(' · ');
                return {
                  id: c.id,
                  label: name,
                  description: `${typeBadge}${c.city ? ` · ${c.city}` : ''}`,
                  secondaryInfo: contactInfo || undefined,
                  href: `/clienti/${c.id}`,
                  icon: Users,
                };
              })
            );
          })()
        );
      } else {
        setCustomers([]);
      }

      // Pipeline/Deals search
      if (shouldSearchLeads) {
        promises.push(
          (async () => {
            const { data } = await supabase
              .from('sales_pipeline')
              .select(
                'id, deal_name, stage, expected_price, customer:customers!sales_pipeline_customer_id_fkey(first_name, last_name)'
              )
              .eq('dealership_id', dealershipId)
              .is('deleted_at', null)
              .ilike('deal_name', ilikeTerm)
              .limit(5);

            if (currentRequestId !== searchRequestId.current) return;
            setLeads(
              (data || []).map((l: Record<string, unknown>) => {
                const customer = l.customer as {
                  first_name?: string;
                  last_name?: string;
                } | null;
                const customerName = customer
                  ? [customer.first_name, customer.last_name].filter(Boolean).join(' ')
                  : '';
                const price = l.expected_price
                  ? new Intl.NumberFormat('ro-RO', {
                      style: 'currency',
                      currency: 'EUR',
                      minimumFractionDigits: 0,
                    }).format(l.expected_price as number)
                  : null;
                return {
                  id: l.id as string,
                  label: l.deal_name as string,
                  description: `${STAGE_LABELS[(l.stage as string)] || l.stage}${customerName ? ` · ${customerName}` : ''}`,
                  secondaryInfo: price || undefined,
                  href: `/pipeline/oportunitati/${l.id}`,
                  icon: Target,
                };
              })
            );
          })()
        );
      } else {
        setLeads([]);
      }

      // Documents search — smart token matching across contract number + customer name + type
      if (shouldSearchDocs) {
        promises.push(
          (async () => {
            const { data } = await supabase
              .from('contracts')
              .select(
                'id, contract_number, document_number, document_type, status, sale_price, customer:customers!contracts_customer_id_fkey(first_name, last_name, company_name, customer_type)'
              )
              .eq('dealership_id', dealershipId)
              .limit(300);

            const TYPE_LABELS: Record<string, string> = {
              cvcs: 'CVC Standard',
              cvc_cadru: 'Contract Cadru',
              test_drive: 'Test Drive',
              oferta: 'Ofertă',
              pvr: 'PVR',
              anexa_spec: 'Anexă Spec.',
              ditl_inreg: 'DITL Înreg.',
              ditl_scot: 'DITL Scot.',
              atestare: 'Atestare',
            };

            const filtered = (data || [])
              .filter((d) => {
                const customer = d.customer as Record<string, unknown> | null;
                const customerName = customer
                  ? `${customer.first_name || ''} ${customer.last_name || ''} ${customer.company_name || ''}`
                  : '';
                const searchStr = normalize(
                  [
                    d.contract_number,
                    d.document_number,
                    d.document_type,
                    TYPE_LABELS[d.document_type] || '',
                    d.status,
                    CONTRACT_STATUS_LABELS[d.status] || '',
                    customerName,
                  ]
                    .filter(Boolean)
                    .join(' ')
                );
                return tokens.every((token) => searchStr.includes(token));
              })
              .slice(0, 5);

            if (currentRequestId !== searchRequestId.current) return;
            setDocuments(
              filtered.map((d) => {
                const customer = d.customer as Record<string, unknown> | null;
                const customerName = customer
                  ? customer.customer_type === 'business'
                    ? (customer.company_name as string) || '—'
                    : [customer.first_name, customer.last_name].filter(Boolean).join(' ') || '—'
                  : '';
                return {
                  id: d.id,
                  label: d.contract_number,
                  description: `${TYPE_LABELS[d.document_type] || d.document_type} · ${CONTRACT_STATUS_LABELS[d.status] || d.status}`,
                  secondaryInfo: customerName || undefined,
                  href: `/documente/${d.id}`,
                  icon: FileText,
                };
              })
            );
          })()
        );
      } else {
        setDocuments([]);
      }

      await Promise.all(promises);
      if (currentRequestId !== searchRequestId.current) return;
      setIsSearching(false);
    },
    [dealershipId, parseQuery]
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
  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const { term: searchTerm } = parseQuery(query);
  const filteredPages =
    searchTerm.length > 0
      ? PAGES.filter((p) => normalize(p.label).includes(normalize(searchTerm)))
      : PAGES;

  const hasResults =
    cars.length > 0 || customers.length > 0 || leads.length > 0 || documents.length > 0;
  const _showQuickActions = query.length === 0;
  const { prefix } = parseQuery(query);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden md:flex items-center gap-2 rounded-md border border-input bg-background px-2.5 h-8 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors w-56 lg:w-72"
      >
        <Search className="h-3.5 w-3.5" />
        <span>Caută...</span>
        <kbd className="pointer-events-none ml-auto hidden select-none items-center gap-1 rounded border bg-muted px-1 font-mono text-[10px] font-medium opacity-100 sm:flex">
          <span className="text-[10px]">Ctrl</span>K
        </kbd>
      </button>

      {/* Mobile: just icon */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="md:hidden flex items-center justify-center h-7 w-7 rounded-md hover:bg-accent transition-colors"
        aria-label="Caută"
      >
        <Search className="h-4 w-4" />
      </button>

      <Modal open={open} onOpenChange={setOpen}>
        <ModalContent className="overflow-hidden p-1 shadow-lg sm:max-w-[520px]">
          <ModalTitle className="sr-only">Căutare</ModalTitle>
          <Command
            shouldFilter={false}
            className="rounded-md bg-background md:bg-card md:border [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-group]]:px-2 [&_[cmdk-input-wrapper]_svg]:h-4 [&_[cmdk-input-wrapper]_svg]:w-4 [&_[cmdk-input]]:h-10 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-1.5 [&_[cmdk-item]_svg]:h-4 [&_[cmdk-item]_svg]:w-4"
          >
            <CommandInput
              placeholder="Caută mașini, clienți, documente, lead-uri..."
              value={query}
              onValueChange={setQuery}
            />
            <CommandList className="min-h-[380px] max-h-[380px] px-2 md:px-0">
              {!query && (
                <p className="px-2 pt-2 pb-1 text-xs text-muted-foreground">
                  Prefixe: <kbd className="rounded bg-muted px-1 font-mono text-[10px]">m:</kbd>{' '}
                  mașini, <kbd className="rounded bg-muted px-1 font-mono text-[10px]">c:</kbd>{' '}
                  clienți, <kbd className="rounded bg-muted px-1 font-mono text-[10px]">d:</kbd>{' '}
                  deal-uri, <kbd className="rounded bg-muted px-1 font-mono text-[10px]">t:</kbd>{' '}
                  documente
                </p>
              )}
              <CommandEmpty>
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-muted-foreground">
                  <Search className="h-6 w-6 opacity-40" />
                  <p className="text-sm">
                    {isSearching
                      ? 'Se caută...'
                      : query
                        ? `Niciun rezultat pentru „${query}"`
                        : 'Niciun rezultat găsit.'}
                  </p>
                  {query && !isSearching && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="text-xs text-primary hover:underline"
                    >
                      Șterge căutarea
                    </button>
                  )}
                </div>
              </CommandEmpty>

              {/* Cars results */}
              {cars.length > 0 && (
                <CommandGroup heading={`Mașini${prefix === 'm' ? ' (filtrat)' : ''}`}>
                  {cars.map((car) => (
                    <CommandItem key={car.id} onSelect={() => handleSelect(car.href)}>
                      <Car className="mr-2 h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">{car.label}</span>
                          {car.secondaryInfo && (
                            <span className="text-xs text-muted-foreground shrink-0">
                              {car.secondaryInfo}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">{car.description}</span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {/* Customer results */}
              {customers.length > 0 && (
                <>
                  {cars.length > 0 && <CommandSeparator />}
                  <CommandGroup heading={`Clienți${prefix === 'c' ? ' (filtrat)' : ''}`}>
                    {customers.map((c) => (
                      <CommandItem key={c.id} onSelect={() => handleSelect(c.href)}>
                        <Users className="mr-2 h-4 w-4 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate">{c.label}</span>
                            <span className="text-xs text-muted-foreground shrink-0">
                              {c.description}
                            </span>
                          </div>
                          {c.secondaryInfo && (
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              {c.secondaryInfo.includes('@') ? (
                                <Mail className="h-3 w-3 inline" />
                              ) : (
                                <Phone className="h-3 w-3 inline" />
                              )}
                              {c.secondaryInfo}
                            </span>
                          )}
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {/* Documents results */}
              {documents.length > 0 && (
                <>
                  {(cars.length > 0 || customers.length > 0) && <CommandSeparator />}
                  <CommandGroup heading={`Documente${prefix === 't' ? ' (filtrat)' : ''}`}>
                    {documents.map((d) => (
                      <CommandItem key={d.id} onSelect={() => handleSelect(d.href)}>
                        <FileText className="mr-2 h-4 w-4 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-mono text-sm">{d.label}</span>
                            {d.secondaryInfo && (
                              <span className="text-xs text-muted-foreground shrink-0 truncate max-w-[120px]">
                                {d.secondaryInfo}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-muted-foreground">{d.description}</span>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {/* Leads results */}
              {leads.length > 0 && (
                <>
                  {(cars.length > 0 || customers.length > 0 || documents.length > 0) && (
                    <CommandSeparator />
                  )}
                  <CommandGroup heading={`Deal-uri${prefix === 'd' ? ' (filtrat)' : ''}`}>
                    {leads.map((l) => (
                      <CommandItem key={l.id} onSelect={() => handleSelect(l.href)}>
                        <Target className="mr-2 h-4 w-4 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate">{l.label}</span>
                            {l.secondaryInfo && (
                              <span className="text-xs text-muted-foreground shrink-0">
                                {l.secondaryInfo}
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-muted-foreground">{l.description}</span>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              {/* Pages — always show */}
              {filteredPages.length > 0 && (
                <>
                  {hasResults && <CommandSeparator />}
                  <CommandGroup heading="Pagini">
                    {filteredPages.map((page) => (
                      <CommandItem key={page.href} onSelect={() => handleSelect(page.href)}>
                        <page.icon className="mr-2 h-4 w-4 text-muted-foreground" />
                        <span>{page.label}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </ModalContent>
      </Modal>
    </>
  );
}
