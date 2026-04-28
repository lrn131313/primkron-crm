import type { LucideIcon } from 'lucide-react';

export interface SearchResult {
  id: string;
  label: string;
  description: string;
  secondaryInfo?: string;
  href: string;
  icon: LucideIcon;
}

export interface SearchResults {
  cars: SearchResult[];
  customers: SearchResult[];
  leads: SearchResult[];
  documents: SearchResult[];
}
