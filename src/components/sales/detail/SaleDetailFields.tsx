import type { LucideIcon } from 'lucide-react';
import { Check, Copy, ShieldCheck } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';

export const InfoRow = ({
  label,
  value,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) => {
  if (value == null || value === '' || value === '—') return null;
  return (
    <div className="flex items-start justify-between py-1.5 px-2 -mx-2 rounded-md hover:bg-muted/50 transition-colors">
      <span className="text-sm text-muted-foreground shrink-0">{label}</span>
      <span className={cn('text-sm font-medium text-right max-w-[60%]', mono && 'font-mono')}>
        {value}
      </span>
    </div>
  );
};

export const EmptyTabState = ({ icon: Icon, message }: { icon: LucideIcon; message: string }) => (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    <div className="rounded-full bg-muted p-3">
      <Icon className="h-8 w-8 text-muted-foreground" />
    </div>
    <p className="mt-3 text-sm text-muted-foreground">{message}</p>
  </div>
);

export const CopyField = ({ label, value }: { label: string; value: string }) => {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();

  if (!value) return null;

  return (
    <button
      type="button"
      className="text-sm text-muted-foreground font-mono inline-flex items-center gap-1.5 cursor-pointer rounded-md px-2 py-1 -mx-2 hover:bg-muted/50 transition-colors"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          toast.success(`${label} copiat`);
          clearTimeout(timeoutRef.current);
          timeoutRef.current = setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error(`Nu s-a putut copia ${label}`);
        }
      }}
    >
      {label}: {value}
      {copied ? (
        <Check className="h-3.5 w-3.5 text-green-600 ml-1" />
      ) : (
        <Copy className="h-3.5 w-3.5 ml-1 hover:text-foreground" />
      )}
    </button>
  );
};

export const VinCopyField = ({ vin }: { vin: string }) => {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();

  return (
    <button
      type="button"
      className="text-sm text-muted-foreground inline-flex items-center gap-1.5 font-mono cursor-pointer rounded-md hover:bg-muted/50 transition-colors"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(vin);
          setCopied(true);
          toast.success('VIN copiat');
          clearTimeout(timeoutRef.current);
          timeoutRef.current = setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error('Nu s-a putut copia VIN-ul');
        }
      }}
    >
      <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> {vin}
      {copied ? (
        <Check className="h-3.5 w-3.5 text-green-600 ml-1" />
      ) : (
        <Copy className="h-3.5 w-3.5 ml-1 hover:text-foreground" />
      )}
    </button>
  );
};
