// src/components/admin/__tests__/MonitorWidgets.test.tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EMPTY_WIDGETS, type MonitorWidgetsPayload } from '@/lib/monitorWidgets';
import { MonitorWidgets } from '../MonitorWidgets';

const FULL: MonitorWidgetsPayload = {
  vercel: {
    state: 'READY',
    commitMessage: 'feat(monitorizare): widgets',
    commitSha: 'abc1234',
    createdAt: new Date(Date.now() - 60_000).toISOString(),
  },
  sentry: {
    errors24h: 12,
    topIssues: [{ title: 'TypeError: x is null', count: 7, permalink: null }],
  },
  resend: { sent7d: 4, bounced7d: 1, lastSubject: 'Bun venit', lastAt: new Date().toISOString() },
  uptime: [],
  configured: { vercel: true, sentry: true, resend: true, betterstack: true },
  fetchedAt: new Date().toISOString(),
};

describe('MonitorWidgets', () => {
  it('renders live data for all three widgets', () => {
    render(<MonitorWidgets data={FULL} />);
    expect(screen.getByText('Ready')).toBeInTheDocument();
    expect(screen.getByText(/feat\(monitorizare\): widgets/)).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText(/TypeError: x is null/)).toBeInTheDocument();
    expect(screen.getByText(/1 bounce/)).toBeInTheDocument();
  });

  it('shows Neconfigurat for missing tokens and Indisponibil for upstream failures', () => {
    render(
      <MonitorWidgets
        data={{
          ...EMPTY_WIDGETS,
          configured: { vercel: true, sentry: false, resend: false, betterstack: false },
        }}
      />
    );
    expect(screen.getByText('Indisponibil momentan.')).toBeInTheDocument();
    expect(screen.getAllByText('Neconfigurat — lipsește tokenul API.')).toHaveLength(2);
  });

  it('"Alte console" excludes widgetized services but keeps the rest', () => {
    render(<MonitorWidgets data={EMPTY_WIDGETS} />);
    const console = screen.getByText('Alte console').closest('div')?.parentElement;
    expect(screen.getByRole('link', { name: /Cloudflare/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Better Stack/ })).toBeInTheDocument();
    // widget cards have their own "Deschide" links; the console row must not repeat them
    expect(screen.queryByRole('link', { name: /^Vercel/ })).not.toBeInTheDocument();
    expect(console).toBeTruthy();
  });
});
