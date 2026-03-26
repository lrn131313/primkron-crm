import { Building2, User } from 'lucide-react';

interface CustomerTypePreStepProps {
  onTypeSelect: (type: 'individual' | 'business') => void;
  preStepChoice: 'individual' | 'business' | null;
}

export const CustomerTypePreStep = ({ onTypeSelect, preStepChoice }: CustomerTypePreStepProps) => {
  return (
    <div className="flex flex-col items-center justify-center py-12 space-y-8">
      <div className="text-center space-y-2">
        <h2 className="text-xl font-semibold">Ce tip de client adaugi?</h2>
        <p className="text-sm text-muted-foreground">Selectează tipul pentru a continua</p>
      </div>
      <div className="grid grid-cols-2 gap-6 w-full max-w-md">
        <button
          type="button"
          aria-pressed={preStepChoice === 'individual'}
          onClick={() => onTypeSelect('individual')}
          className="flex flex-col items-center gap-3 rounded-md border p-6 transition-colors hover:border-primary/40 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <User className="h-10 w-10 text-muted-foreground" />
          <span className="text-sm font-medium">Persoană Fizică</span>
        </button>
        <button
          type="button"
          aria-pressed={preStepChoice === 'business'}
          onClick={() => onTypeSelect('business')}
          className="flex flex-col items-center gap-3 rounded-md border p-6 transition-colors hover:border-primary/40 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Building2 className="h-10 w-10 text-muted-foreground" />
          <span className="text-sm font-medium">Persoană Juridică</span>
        </button>
      </div>
    </div>
  );
};
