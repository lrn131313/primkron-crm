import {
  Activity,
  Cloud,
  CreditCard,
  Database,
  FileSignature,
  Gauge,
  Globe,
  type LucideIcon,
  Mail,
  Server,
  ShieldAlert,
  Triangle,
} from 'lucide-react';

export type MonitorGroup = 'operational' | 'servicii';

export interface DeepLink {
  key: string;
  label: string;
  url: string;
  icon: LucideIcon;
  group: MonitorGroup;
}

export interface MonitoredService {
  key: string;
  label: string;
  /** Substring matched against a Better Stack monitor's `url` to bind live status. */
  matchUrl: string;
  /** Where the "Deschide" button on the status row points. */
  dashboardUrl: string;
  icon: LucideIcon;
}

/** Services shown in the live status grid (each bound to a Better Stack monitor). */
export const MONITORED_SERVICES: MonitoredService[] = [
  {
    key: 'app',
    label: 'Aplicație (app.primkron.ro)',
    matchUrl: 'app.primkron.ro',
    dashboardUrl: 'https://vercel.com/primkrons-projects/primkron-crm',
    icon: Globe,
  },
  {
    key: 'supabase',
    label: 'API & bază de date (Supabase)',
    matchUrl: 'rlimecnytanppzmgbtlp.supabase.co',
    dashboardUrl: 'https://supabase.com/dashboard/project/rlimecnytanppzmgbtlp',
    icon: Database,
  },
  {
    key: 'documenso',
    label: 'Semnături (Documenso)',
    matchUrl: 'semneaza.primkron.ro',
    dashboardUrl: 'https://semneaza.primkron.ro',
    icon: FileSignature,
  },
];

/** Deep-link buttons. `operational` = opened during an incident; `servicii` = occasional. */
export const DEEP_LINKS: DeepLink[] = [
  {
    key: 'betterstack',
    label: 'Better Stack',
    url: 'https://uptime.betterstack.com',
    icon: Gauge,
    group: 'operational',
  },
  {
    key: 'sentry',
    label: 'Sentry',
    url: 'https://primkron.sentry.io',
    icon: ShieldAlert,
    group: 'operational',
  },
  {
    key: 'supabase',
    label: 'Supabase',
    url: 'https://supabase.com/dashboard/project/rlimecnytanppzmgbtlp',
    icon: Database,
    group: 'operational',
  },
  {
    key: 'vercel',
    label: 'Vercel',
    url: 'https://vercel.com/primkrons-projects/primkron-crm',
    icon: Triangle,
    group: 'operational',
  },
  {
    key: 'grafana',
    label: 'Grafana',
    url: 'https://primkron.grafana.net',
    icon: Activity,
    group: 'operational',
  },
  {
    key: 'cloudflare',
    label: 'Cloudflare',
    url: 'https://dash.cloudflare.com',
    icon: Cloud,
    group: 'servicii',
  },
  {
    key: 'stripe',
    label: 'Stripe',
    url: 'https://dashboard.stripe.com',
    icon: CreditCard,
    group: 'servicii',
  },
  { key: 'resend', label: 'Resend', url: 'https://resend.com/home', icon: Mail, group: 'servicii' },
  {
    key: 'digitalocean',
    label: 'DigitalOcean',
    url: 'https://cloud.digitalocean.com',
    icon: Server,
    group: 'servicii',
  },
  {
    key: 'documenso',
    label: 'Documenso',
    url: 'https://semneaza.primkron.ro',
    icon: FileSignature,
    group: 'servicii',
  },
];
