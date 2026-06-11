import {
  BarChart3,
  Calendar,
  CarFront,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  type LucideIcon,
  Route,
  Settings,
  Users,
} from 'lucide-react';

export const PAGES: { label: string; href: string; icon: LucideIcon }[] = [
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

export const STAGE_LABELS: Record<string, string> = {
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

export const CAR_STATUS_LABELS: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  sold: 'Vândut',
  sold_pending: 'Vânzare în curs',
  in_transit: 'În tranzit',
  in_compliance: 'Conformizare',
};

export const CONTRACT_STATUS_LABELS: Record<string, string> = {
  draft: 'Ciornă',
  generated: 'Generat',
  in_progress: 'În desfășurare',
  signed: 'Semnat',
  no_show: 'Neprezentare',
  cancelled: 'Anulat',
};

// Short labels for the 7 registry types (search-result rows). Unknown
// slugs (legacy rows pre-wipe, per-dealer customs) fall back to the raw
// slug at the call site.
export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  oferta: 'Ofertă',
  cvc_cadru: 'Contract V-C cadru',
  anexa_spec: 'Anexa 1 — Specificație',
  gdpr: 'Anexa 2 — GDPR',
  pvr: 'Anexa 3 — PV',
  cvc_national: 'Contract Î-D național',
  test_drive: 'Test Drive',
};
