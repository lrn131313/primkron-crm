import { Phone } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { WhatsAppPhoneNumberRow } from '@/types/whatsapp';

interface PhoneNumberSwitcherProps {
  numbers: WhatsAppPhoneNumberRow[];
  value: string | null;
  onChange: (phoneNumberId: string) => void;
}

export const PhoneNumberSwitcher = ({ numbers, value, onChange }: PhoneNumberSwitcherProps) => {
  if (numbers.length <= 1) return null;

  return (
    <Select value={value ?? undefined} onValueChange={onChange}>
      <SelectTrigger className="h-8 w-[260px] gap-2 text-xs">
        <Phone className="h-3.5 w-3.5 text-muted-foreground" />
        <SelectValue placeholder="Selectează număr" />
      </SelectTrigger>
      <SelectContent>
        {numbers.map((n) => (
          <SelectItem key={n.id} value={n.id} className="text-xs">
            <span className="font-medium">{n.verified_name}</span>
            <span className="ml-2 text-muted-foreground">{n.display_phone_number}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
