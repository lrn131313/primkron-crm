import { describe, expect, it } from 'vitest';
import { bindUptime, EMPTY_WIDGETS, type UptimeEntry } from '@/lib/monitorWidgets';

const uptime: UptimeEntry[] = [
  { url: 'https://app.primkron.ro', availability: 99.98, lastResponseMs: 231 },
  {
    url: 'https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health',
    availability: 100,
    lastResponseMs: 89,
  },
];

describe('bindUptime', () => {
  it('maps Better Stack monitor URLs onto service keys', () => {
    const out = bindUptime(uptime);
    expect(out.app).toEqual({ availability: 99.98, lastResponseMs: 231 });
    expect(out.supabase).toEqual({ availability: 100, lastResponseMs: 89 });
  });

  it('omits services without a matching monitor', () => {
    // Supply only the app uptime entry → supabase has no matching monitor and
    // must be omitted from the map (Documenso, the former example, is gone).
    expect(bindUptime([uptime[0]]).supabase).toBeUndefined();
    expect(bindUptime([])).toEqual({});
  });
});

describe('EMPTY_WIDGETS', () => {
  it('is fully unconfigured and empty', () => {
    expect(EMPTY_WIDGETS.vercel).toBeNull();
    expect(EMPTY_WIDGETS.uptime).toEqual([]);
    expect(EMPTY_WIDGETS.configured).toEqual({
      vercel: false,
      sentry: false,
      resend: false,
      betterstack: false,
    });
  });
});
