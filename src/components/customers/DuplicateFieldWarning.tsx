import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, ExternalLink, Loader2 } from 'lucide-react';
import type { FieldDuplicateWarning } from '@/hooks/useDuplicateFieldCheck';

interface DuplicateFieldWarningProps {
  warning: FieldDuplicateWarning | null | undefined;
  isChecking?: boolean;
  onNavigate?: (customerId: string) => void;
}

function getDisplayName(match: {
  customer_type: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
}): string {
  if (match.customer_type === 'business') {
    return match.company_name || 'Firma fara nume';
  }
  return `${match.first_name || ''} ${match.last_name || ''}`.trim() || 'Client fara nume';
}

function MatchRow({
  match,
  onNavigate,
}: {
  match: {
    id: string;
    customer_type: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
  };
  onNavigate?: (id: string) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <strong>{getDisplayName(match)}</strong>
      {onNavigate && (
        <button
          type="button"
          onClick={() => onNavigate(match.id)}
          className="text-primary hover:underline inline-flex items-center gap-0.5"
        >
          Vezi client
          <ExternalLink className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

export function DuplicateFieldWarning({
  warning,
  isChecking,
  onNavigate,
}: DuplicateFieldWarningProps) {
  const [expanded, setExpanded] = useState(false);

  if (isChecking) {
    return (
      <div className="flex items-center gap-1 mt-1 text-xs text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" />
        <span>Se verifica...</span>
      </div>
    );
  }

  if (!warning || warning.matches.length === 0) return null;

  const first = warning.matches[0];
  const rest = warning.matches.slice(1);

  return (
    <div className="flex items-start gap-1.5 mt-1 text-xs text-yellow-600 dark:text-yellow-500">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
      <div className="space-y-0.5">
        <div>
          <span>Exista deja: </span>
          <MatchRow match={first} onNavigate={onNavigate} />
        </div>
        {rest.length > 0 && !expanded && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="text-yellow-700 dark:text-yellow-400 hover:underline inline-flex items-center gap-0.5"
          >
            +{rest.length} {rest.length === 1 ? 'altul' : 'altii'}
            <ChevronDown className="h-3 w-3" />
          </button>
        )}
        {rest.length > 0 && expanded && (
          <>
            {rest.map((match) => (
              <MatchRow key={match.id} match={match} onNavigate={onNavigate} />
            ))}
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="text-yellow-700 dark:text-yellow-400 hover:underline inline-flex items-center gap-0.5"
            >
              Ascunde
              <ChevronUp className="h-3 w-3" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
