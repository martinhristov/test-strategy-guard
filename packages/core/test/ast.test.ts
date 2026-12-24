import { describe, expect, it } from 'vitest';
import { extractTestCases } from '../src/ast.js';

describe('extractTestCases', () => {
  it('collects tests with tags from titles, options and describe blocks', () => {
    const source = `
      import { test } from '@playwright/test';
      test('login works', { tag: '@critical' }, async () => {});
      test('search @smoke', async () => {});
      test.describe('checkout @critical', () => {
        test('pays by card', async () => {});
        test.skip('pays by invoice', async () => {});
      });
      test.describe.configure({ mode: 'serial' });
      test.beforeEach(async () => {});
      test('settings', { tag: ['@slow', '@critical'] }, async () => {
        await test.step('inner step', async () => {});
      });
    `;
    const cases = extractTestCases('flows.e2e.ts', source, { testFunctions: ['test'], describeFunctions: [] });
    expect(cases.map((c) => [c.title, c.tags])).toEqual([
      ['login works', ['@critical']],
      ['search @smoke', ['@smoke']],
      ['pays by card', ['@critical']],
      ['pays by invoice', ['@critical']],
      ['settings', ['@slow', '@critical']],
    ]);
  });

  it('handles describe/it style', () => {
    const cases = extractTestCases('a.spec.ts', `describe('A', () => { it('one', () => {}); it.only('two', () => {}); });`);
    expect(cases.map((c) => c.title)).toEqual(['one', 'two']);
    expect(cases[0]!.line).toBe(1);
  });
});
