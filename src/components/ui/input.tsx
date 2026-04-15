import * as React from 'react';

import { cn } from '@/lib/utils';

// Browsers accept "e", "E", "+", "-" inside <input type="number"> by default
// (scientific notation / signed numbers). None of our forms need that, and
// it lets users produce values like "1e3" that the DB accepts but surprises
// accountants reading reports. Block at keydown + sanitize on paste.
const BLOCKED_NUMBER_CHARS = new Set(['e', 'E', '+', '-']);

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(
  ({ className, type, onKeyDown, onPaste, ...props }, ref) => {
    const handleKeyDown = React.useCallback(
      (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (type === 'number' && BLOCKED_NUMBER_CHARS.has(event.key)) {
          event.preventDefault();
        }
        onKeyDown?.(event);
      },
      [type, onKeyDown]
    );

    const handlePaste = React.useCallback(
      (event: React.ClipboardEvent<HTMLInputElement>) => {
        if (type === 'number') {
          const pasted = event.clipboardData.getData('text');
          if (/[eE+\-]/.test(pasted)) {
            event.preventDefault();
            const cleaned = pasted.replace(/[eE+\-]/g, '');
            if (cleaned) {
              const target = event.currentTarget;
              const start = target.selectionStart ?? target.value.length;
              const end = target.selectionEnd ?? target.value.length;
              const next = target.value.slice(0, start) + cleaned + target.value.slice(end);
              const setter = Object.getOwnPropertyDescriptor(
                window.HTMLInputElement.prototype,
                'value'
              )?.set;
              setter?.call(target, next);
              target.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }
        }
        onPaste?.(event);
      },
      [type, onPaste]
    );

    return (
      <input
        type={type}
        className={cn(
          'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm',
          className
        )}
        ref={ref}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export { Input };
