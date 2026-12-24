import { describe, expect, it } from 'vitest';
import { DEFAULT_SUFFIX_TOKENS, specMatchesStem, suggestSpecName } from '../src/specs.js';

const tokens = new Set(DEFAULT_SUFFIX_TOKENS);

describe('specMatchesStem', () => {
  it.each([
    ['user.service.unit.spec.ts', 'user.service', true],
    ['user-card.component.cmp.spec.ts', 'user-card.component', true],
    ['Button.cmp.spec.tsx', 'Button', true],
    ['clamp.test.ts', 'clamp', true],
    ['user.service.unit.spec.ts', 'user', false],
    ['other.unit.spec.ts', 'user', false],
  ])('%s vs stem %s → %s', (spec, stem, expected) => {
    expect(specMatchesStem(`/src/${spec}`, stem, tokens)).toBe(expected);
  });
});

describe('suggestSpecName', () => {
  it('derives the name from the level pattern and keeps the extension', () => {
    expect(suggestSpecName('/src/Button.tsx', { match: '**/*.cmp.spec.{ts,tsx,js,jsx}' })).toBe('/src/Button.cmp.spec.tsx');
    expect(suggestSpecName('/src/a.service.ts', { match: '**/*.unit.spec.{ts,tsx}' })).toBe('/src/a.service.unit.spec.ts');
  });

  it('returns undefined for directory-bound levels', () => {
    expect(suggestSpecName('/src/a.ts', { match: 'e2e/**/*.e2e.ts' })).toBeUndefined();
  });
});
