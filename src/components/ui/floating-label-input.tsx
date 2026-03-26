import { cn } from '@/lib/utils';
import { forwardRef } from 'react';

interface FloatingLabelInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export const FloatingLabelInput = forwardRef<HTMLInputElement, FloatingLabelInputProps>(
  ({ label, error, className, id, ...props }, ref) => {
    const inputId = id || `fli-${label.toLowerCase().replace(/\s+/g, '-')}`;
    return (
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          placeholder=" "
          className={cn(
            'peer h-12 w-full rounded-md border border-input bg-background px-3 pb-1 pt-5 text-sm',
            'transition-colors duration-150',
            'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
            error && 'border-destructive focus:ring-destructive/30 focus:border-destructive',
            className,
          )}
          {...props}
        />
        <label
          htmlFor={inputId}
          className={cn(
            'pointer-events-none absolute left-3 text-muted-foreground transition-all duration-150',
            'peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:text-sm',
            'peer-focus:top-[9px] peer-focus:translate-y-0 peer-focus:text-[10px] peer-focus:text-primary peer-focus:font-medium',
            'peer-[&:not(:placeholder-shown)]:top-[9px] peer-[&:not(:placeholder-shown)]:translate-y-0 peer-[&:not(:placeholder-shown)]:text-[10px] peer-[&:not(:placeholder-shown)]:font-medium',
          )}
        >
          {label}
        </label>
        {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
    );
  },
);
FloatingLabelInput.displayName = 'FloatingLabelInput';
