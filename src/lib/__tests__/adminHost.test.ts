import { describe, expect, it } from 'vitest';
import { isAdminSubdomain, isAppSubdomain } from '@/lib/adminHost';

describe('adminHost', () => {
  describe('isAdminSubdomain', () => {
    it('detects production admin host', () => {
      expect(isAdminSubdomain('admin.primkron.ro')).toBe(true);
    });

    it('detects local dev admin host', () => {
      expect(isAdminSubdomain('admin.localhost')).toBe(true);
    });

    it('rejects dealer hosts', () => {
      expect(isAdminSubdomain('app.primkron.ro')).toBe(false);
      expect(isAdminSubdomain('localhost')).toBe(false);
      expect(isAdminSubdomain('127.0.0.1')).toBe(false);
    });

    it('rejects unrelated hosts', () => {
      expect(isAdminSubdomain('primkron.ro')).toBe(false);
      expect(isAdminSubdomain('admin.example.com')).toBe(false);
      expect(isAdminSubdomain('')).toBe(false);
    });

    it('is case-sensitive (defensive — browsers always lowercase hostname)', () => {
      // window.location.hostname is already lowercased by the browser. We
      // do NOT do our own case-folding so that a misconfigured server-side
      // proxy can't smuggle in `Admin.PrimKron.ro` as a valid admin host.
      expect(isAdminSubdomain('Admin.Primkron.ro')).toBe(false);
    });
  });

  describe('isAppSubdomain', () => {
    it('detects production dealer host', () => {
      expect(isAppSubdomain('app.primkron.ro')).toBe(true);
    });

    it('detects local dev hosts', () => {
      expect(isAppSubdomain('localhost')).toBe(true);
      expect(isAppSubdomain('127.0.0.1')).toBe(true);
    });

    it('rejects admin hosts', () => {
      expect(isAppSubdomain('admin.primkron.ro')).toBe(false);
      expect(isAppSubdomain('admin.localhost')).toBe(false);
    });
  });
});
