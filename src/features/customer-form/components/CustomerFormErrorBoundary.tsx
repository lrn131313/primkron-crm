import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';

interface CustomerFormErrorBoundaryProps {
  children: ReactNode;
}

interface CustomerFormErrorBoundaryState {
  error: Error | null;
}

/**
 * Catches render/commit errors from the customer-form tree (zod
 * throws, mapper edge cases, shape drift from edge functions, etc.)
 * and shows a recoverable card instead of crashing the whole app
 * shell. Retry resets the boundary; the outer page remounts the form.
 */
export class CustomerFormErrorBoundary extends Component<
  CustomerFormErrorBoundaryProps,
  CustomerFormErrorBoundaryState
> {
  state: CustomerFormErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): CustomerFormErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // React error boundaries intercept errors inside componentDidCatch,
    // so the error never bubbles to window.onerror — meaning the
    // CDN-loaded Sentry global handler (js-de.sentry-cdn.com) never
    // sees it. Capture it explicitly. Optional chaining handles the
    // race where the CDN bundle hasn't finished loading yet; in that
    // case the error falls back to the console log below.
    (
      window as unknown as {
        Sentry?: { captureException: (err: unknown, ctx?: unknown) => void };
      }
    ).Sentry?.captureException(error, {
      contexts: { react: { componentStack: info.componentStack } },
    });
    console.error('[CustomerFormErrorBoundary]', error, info.componentStack);
  }

  handleRetry = () => this.setState({ error: null });

  render() {
    if (this.state.error) {
      return (
        <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-destructive/40 bg-destructive/5 p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10">
            <AlertTriangle className="h-6 w-6 text-destructive" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">Ceva n-a mers bine la încărcarea formularului</h3>
            <p className="text-xs text-muted-foreground max-w-md">
              A apărut o eroare neașteptată. Poți reîncerca sau reîncărca pagina. Dacă problema
              persistă, contactează suportul.
            </p>
            {import.meta.env.DEV && (
              <p className="text-xs text-destructive/80 font-mono mt-2">
                {this.state.error.message}
              </p>
            )}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={this.handleRetry}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Reîncearcă
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
