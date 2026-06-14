import { describe, expect, it } from 'vitest';
import {
  buildPlaceholderLogoImg,
  buildPlaceholderLogoSvg,
  dealershipInitials,
  placeholderColor,
} from '../logoPlaceholder.js';

// The server placeholder mirrors src/lib/logoPlaceholder.ts. These tests
// pin the same behavior so the two can't silently drift.
describe('server dealershipInitials', () => {
  it('matches the client rules', () => {
    expect(dealershipInitials('Gold Test SRL')).toBe('GT');
    expect(dealershipInitials('Primkron')).toBe('PR');
    expect(dealershipInitials('Țiriac Auto')).toBe('ȚA');
    expect(dealershipInitials('')).toBe('?');
  });
});

describe('placeholderColor', () => {
  it('returns a palette hex and is deterministic', () => {
    expect(placeholderColor('Gold Test SRL')).toMatch(/^#[0-9a-f]{6}$/);
    expect(placeholderColor('Gold Test SRL')).toBe(placeholderColor('Gold Test SRL'));
  });
});

describe('buildPlaceholderLogoSvg', () => {
  it('embeds the initials and the fill color', () => {
    const svg = buildPlaceholderLogoSvg('Gold Test SRL');
    expect(svg).toContain('viewBox="0 0 64 64"');
    expect(svg).toContain('>GT</text>');
    expect(svg).toContain(`fill="${placeholderColor('Gold Test SRL')}"`);
  });

  it('escapes angle brackets in derived initials', () => {
    // A pathological name whose initials include markup chars must not break
    // out of the SVG text node — "<b >x" → initials "<>" → escaped.
    const svg = buildPlaceholderLogoSvg('<b >x');
    expect(svg).toContain('>&lt;&gt;</text>');
  });
});

describe('buildPlaceholderLogoImg', () => {
  it('produces a sized data-URI SVG image', () => {
    const img = buildPlaceholderLogoImg('Primkron', 36);
    expect(img).toContain('src="data:image/svg+xml;base64,');
    expect(img).toContain('height:36px;width:36px;');
    const base64 = img.match(/base64,([^"]+)/)?.[1] ?? '';
    expect(Buffer.from(base64, 'base64').toString('utf8')).toContain('<svg');
  });
});
