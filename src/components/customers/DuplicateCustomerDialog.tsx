import { ExternalLink } from 'lucide-react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import type { DuplicateMatch } from '@/features/customer-form/schema';

const REASON_LABELS: Record<string, string> = {
  cnp: 'CNP identic',
  cui: 'CUI identic',
  email: 'Email identic',
  phone: 'Telefon identic',
  representative_cnp: 'CNP reprezentant identic',
  name_similar: 'Nume similar',
  company_similar: 'Denumire firma similara',
};

function getConfidenceBadge(score: number) {
  if (score >= 0.8) {
    return (
      <Badge variant="destructive" className="text-xs rounded-md">
        Probabilitate mare
      </Badge>
    );
  }
  if (score >= 0.5) {
    return (
      <Badge variant="outline" className="text-xs rounded-md border-yellow-500 text-yellow-600">
        Posibil duplicat
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="text-xs rounded-md">
      Asemanare
    </Badge>
  );
}

function getDisplayName(match: DuplicateMatch): string {
  if (match.customer_type === 'business') {
    return match.company_name || 'Firma fara nume';
  }
  return `${match.first_name || ''} ${match.last_name || ''}`.trim() || 'Client fara nume';
}

interface DuplicateCustomerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  matches: DuplicateMatch[];
  onCancel: () => void;
  onContinue: () => void;
  onSelectExisting: (customerId: string) => void;
}

export function DuplicateCustomerDialog({
  open,
  onOpenChange,
  matches,
  onCancel,
  onContinue,
  onSelectExisting,
}: DuplicateCustomerDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-lg rounded-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Posibile duplicate gasite</AlertDialogTitle>
          <AlertDialogDescription>
            Am gasit clienti similari in baza de date. Verifica inainte de a continua.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-3 max-h-[300px] overflow-y-auto">
          {matches.map((match) => (
            <div key={match.id} className="border rounded-md p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-sm">{getDisplayName(match)}</span>
                {getConfidenceBadge(match.match_score)}
              </div>

              <div className="text-xs text-muted-foreground space-y-0.5">
                {match.phone && <div>{match.phone}</div>}
                {match.email && <div>{match.email}</div>}
                {match.cnp && <div>CNP: {match.cnp}</div>}
                {match.cui && <div>CUI: {match.cui}</div>}
              </div>

              <div className="flex items-center justify-between">
                <div className="flex flex-wrap gap-1">
                  {match.match_reasons.map((reason) => (
                    <Badge key={reason} variant="outline" className="text-xs rounded-md">
                      {REASON_LABELS[reason] || reason}
                    </Badge>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onSelectExisting(match.id)}
                  className="text-xs text-primary hover:underline flex items-center gap-1 shrink-0"
                >
                  Vezi client
                  <ExternalLink className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel onClick={onCancel}>Anuleaza</AlertDialogCancel>
          <AlertDialogAction onClick={onContinue}>Creeaza oricum</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
