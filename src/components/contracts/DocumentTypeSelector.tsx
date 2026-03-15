import { Car, User } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { CONTRACT_TYPES, type ContractType, type ContractTypeInfo } from '@/hooks/useContracts';
import { cn } from '@/lib/utils';

interface DocumentTypeSelectorProps {
  selectedType: ContractType | null;
  onSelect: (type: ContractType) => void;
}

const DocumentTypeCard = ({
  type,
  isSelected,
  onClick,
}: {
  type: ContractTypeInfo;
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
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {CONTRACT_TYPES.map((type) => (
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
