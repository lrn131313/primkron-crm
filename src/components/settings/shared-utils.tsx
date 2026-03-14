import { Badge } from '@/components/ui/badge';

export function getInitials(name?: string | null): string {
  if (!name || !name.trim()) return '??';
  return name
    .trim()
    .split(/\s+/)
    .map((n) => Array.from(n)[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function RoleBadge({ role }: { role: string | null }) {
  switch (role) {
    case 'saas_admin':
      return <Badge variant="outline" className="rounded-md bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-800">SaaS Admin</Badge>;
    case 'owner':
      return <Badge variant="outline" className="rounded-md bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">Proprietar</Badge>;
    case 'agent':
      return <Badge variant="outline" className="rounded-md bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300 dark:border-green-800">Agent</Badge>;
    case 'mechanic':
      return <Badge variant="outline" className="rounded-md bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:border-orange-800">Mecanic</Badge>;
    default:
      return <Badge variant="secondary">-</Badge>;
  }
}
