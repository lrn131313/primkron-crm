import { Car, FileText, Mail, Phone, Search, Target, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PAGES } from '@/components/layout/globalSearch/constants';
import {
  searchCars,
  searchCustomers,
  searchDocuments,
  searchLeads,
} from '@/components/layout/globalSearch/search';
import type { SearchResult } from '@/components/layout/globalSearch/types';
import { normalize, parseQuery } from '@/components/layout/globalSearch/utils';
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

const DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 2;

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

  const requestId = useRef(0);

  const search = useCallback(
    async (q: string) => {
      const reset = () => {
        setCars([]);
        setCustomers([]);
        setLeads([]);
        setDocuments([]);
      };

      if (!dealershipId || q.length < MIN_QUERY_LENGTH) {
        reset();
        return;
      }

      const { prefix, term } = parseQuery(q);
      if (term.length < MIN_QUERY_LENGTH) {
        reset();
        return;
      }

      setIsSearching(true);
      const id = ++requestId.current;

      const [carsData, customersData, leadsData, documentsData] = await Promise.all([
        searchCars({ dealershipId, term, prefix }),
        searchCustomers({ dealershipId, term, prefix }),
        searchLeads({ dealershipId, term, prefix }),
        searchDocuments({ dealershipId, term, prefix }),
      ]);

      if (id !== requestId.current) return; // stale request — newer one in flight
      setCars(carsData);
      setCustomers(customersData);
      setLeads(leadsData);
      setDocuments(documentsData);
      setIsSearching(false);
    },
    [dealershipId]
  );

  useEffect(() => {
    const timer = setTimeout(() => search(query), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, search]);

  const handleSelect = (href: string) => {
    setOpen(false);
    setQuery('');
    navigate(href);
  };

  const { prefix, term: searchTerm } = parseQuery(query);
  const filteredPages =
    searchTerm.length > 0
      ? PAGES.filter((p) => normalize(p.label).includes(normalize(searchTerm)))
      : PAGES;

  const hasResults =
    cars.length > 0 || customers.length > 0 || leads.length > 0 || documents.length > 0;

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
