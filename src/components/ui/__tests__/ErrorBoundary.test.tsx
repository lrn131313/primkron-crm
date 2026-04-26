import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';

// ── Helpers ──────────────────────────────────────────────────────────────────

/** A component that throws on render, useful for triggering ErrorBoundary. */
function ThrowingComponent({ message }: { message?: string }): JSX.Element {
  throw new Error(message ?? 'Test error');
}

// Suppress console.error noise from React and ErrorBoundary during tests
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe('ErrorBoundary', () => {
  it('renders children when no error occurs', () => {
    render(
      <ErrorBoundary>
        <p>Content works</p>
      </ErrorBoundary>
    );

    expect(screen.getByText('Content works')).toBeInTheDocument();
  });

  it('shows error fallback when child throws', () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent />
      </ErrorBoundary>
    );

    expect(screen.getByText('Ceva nu a mers bine')).toBeInTheDocument();
  });

  it('shows the error message in the fallback UI', () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent message="Database connection failed" />
      </ErrorBoundary>
    );

    expect(screen.getByText('Database connection failed')).toBeInTheDocument();
  });

  it('shows default message when error has no message', () => {
    // ThrowingComponent always provides a message, so we test the fallback text exists
    // alongside the error message
    render(
      <ErrorBoundary>
        <ThrowingComponent message="" />
      </ErrorBoundary>
    );

    // Empty message falls through to the fallback text
    expect(screen.getByText('A aparut o eroare neasteptata.')).toBeInTheDocument();
  });

  it('"Incearca din nou" button resets the error state', () => {
    let shouldThrow = true;

    function ConditionalThrower() {
      if (shouldThrow) {
        throw new Error('Temporary error');
      }
      return <p>Recovered successfully</p>;
    }

    render(
      <ErrorBoundary>
        <ConditionalThrower />
      </ErrorBoundary>
    );

    // Error state is active
    expect(screen.getByText('Ceva nu a mers bine')).toBeInTheDocument();

    // Fix the condition before clicking retry
    shouldThrow = false;

    fireEvent.click(screen.getByText('Incearca din nou'));

    // After reset, children re-render successfully
    expect(screen.getByText('Recovered successfully')).toBeInTheDocument();
    expect(screen.queryByText('Ceva nu a mers bine')).not.toBeInTheDocument();
  });

  it('renders custom fallback prop instead of default error UI', () => {
    render(
      <ErrorBoundary fallback={<div>Custom error page</div>}>
        <ThrowingComponent />
      </ErrorBoundary>
    );

    expect(screen.getByText('Custom error page')).toBeInTheDocument();
    // Default UI should NOT be rendered
    expect(screen.queryByText('Ceva nu a mers bine')).not.toBeInTheDocument();
    expect(screen.queryByText('Incearca din nou')).not.toBeInTheDocument();
  });

  it('calls componentDidCatch with error info', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <ThrowingComponent message="Caught error" />
      </ErrorBoundary>
    );

    // ErrorBoundary logs via console.error('ErrorBoundary caught:', ...)
    expect(consoleSpy).toHaveBeenCalledWith(
      'ErrorBoundary caught:',
      expect.any(Error),
      expect.objectContaining({ componentStack: expect.any(String) })
    );
  });
});
