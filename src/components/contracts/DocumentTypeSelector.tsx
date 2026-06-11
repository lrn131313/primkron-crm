import { Car, type LucideIcon, User } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { CONTRACT_TYPES } from '@/hooks/useContracts';
import { getDocumentTypeIcon, useDocumentTypes } from '@/hooks/useDocumentTypes';
import { cn } from '@/lib/utils';

interface DocumentTypeSelectorProps {
  selectedType?: string | null;
  /**
   * Receives the selected slug. Typed `string` (not `ContractType`) because
   * the registry can serve per-dealer custom types beyond the built-in 7 —
   * those must be selectable too (extensibility requirement).
   */
  onSelect: (type: string) => void;
}

/** Unified view-model — registry rows and the static fallback render the same card. */
interface DocumentTypeOption {
  value: string;
  label: string;
  description: string;
  icon: LucideIcon;
  requiresCar: boolean;
  requiresCustomer: boolean;
}

const DocumentTypeCard = ({
  type,
  isSelected,
  onClick,
}: {
  type: DocumentTypeOption;
  isSelected: boolean;
  onClick: () => void;
}) => {
  const Icon = type.icon;

  return (
    <Card
      className={cn(
        'cursor-pointer transition-colors hover:border-primary/50',
        isSelected && 'border-primary ring-2 ring-primary/20'
      )}
      onClick={onClick}
    >
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'rounded-md p-2',
              isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted'
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-medium text-sm leading-tight">{type.label}</h4>
            <p className="text-xs text-muted-foreground mt-1">{type.description}</p>
            <div className="flex items-center gap-2 mt-2">
              {type.requiresCar && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Car className="h-3 w-3" />
                  Mașină
                </span>
              )}
              {type.requiresCustomer && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <User className="h-3 w-3" />
                  Client
                </span>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export const DocumentTypeSelector = ({ selectedType, onSelect }: DocumentTypeSelectorProps) => {
  const { data: registryTypes } = useDocumentTypes();

  // Registry rows (active, globals + per-dealer customs) drive the options;
  // the static CONTRACT_TYPES map is the loading/fallback source only.
  // Each row renders from its OWN metadata (label/description/requires
  // flags), so slugs unknown to the compile-time union — legacy rows
  // pre-wipe, per-dealer custom types — display correctly; unknown icon
  // names fall back to FileText via getDocumentTypeIcon.
  //
  // De-dupe by slug, dealer row over global: a dealer-scoped row with the
  // same slug OVERRIDES the global entry (mirrors template resolution)
  // instead of rendering twice — which also keeps `slug` safe as the
  // React key. Map.set on an existing key preserves the original
  // display_order position.
  let options: DocumentTypeOption[];
  if (registryTypes && registryTypes.length > 0) {
    const bySlug = new Map<string, DocumentTypeOption>();
    for (const row of registryTypes) {
      if (bySlug.has(row.slug) && row.dealership_id === null) continue;
      bySlug.set(row.slug, {
        value: row.slug,
        label: row.label,
        description: row.description ?? '',
        icon: getDocumentTypeIcon(row.icon),
        requiresCar: row.requires_car,
        requiresCustomer: row.requires_customer,
      });
    }
    options = [...bySlug.values()];
  } else {
    options = CONTRACT_TYPES;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {options.map((type) => (
        <DocumentTypeCard
          key={type.value}
          type={type}
          isSelected={selectedType === type.value}
          onClick={() => onSelect(type.value)}
        />
      ))}
    </div>
  );
};
