import { describe, expect, it } from 'vitest';
import { DEEP_LINKS, MONITORED_SERVICES } from '@/lib/monitorLinks';

describe('monitorLinks registry', () => {
  it('every deep-link has a unique key and an https URL', () => {
    const keys = DEEP_LINKS.map((l) => `${l.group}:${l.key}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const l of DEEP_LINKS) {
      expect(l.url).toMatch(/^https:\/\//);
      expect(['operational', 'servicii']).toContain(l.group);
    }
  });

  it('has the 4 operational + 5 servicii deep-links', () => {
    expect(DEEP_LINKS.filter((l) => l.group === 'operational')).toHaveLength(4);
    expect(DEEP_LINKS.filter((l) => l.group === 'servicii')).toHaveLength(5);
  });

  it('every monitored service has a matchUrl and a dashboard URL', () => {
    expect(MONITORED_SERVICES.length).toBeGreaterThanOrEqual(3);
    for (const s of MONITORED_SERVICES) {
      expect(s.matchUrl.length).toBeGreaterThan(0);
      expect(s.dashboardUrl).toMatch(/^https:\/\//);
    }
  });

  it('every monitored service has a unique key', () => {
    const keys = MONITORED_SERVICES.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
