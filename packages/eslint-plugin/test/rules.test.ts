import { RuleTester } from 'eslint';
import { afterAll, describe, it } from 'vitest';
import { rules } from '../src/index.js';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const tester = new RuleTester({ languageOptions: { ecmaVersion: 2022, sourceType: 'module' } });

tester.run('no-restricted-test-apis', rules['no-restricted-test-apis']!, {
  valid: [
    {
      code: "import { TestBed } from '@angular/core/testing'; TestBed.inject(X);",
      options: [{ level: 'unit', imports: [{ module: '@angular/core/testing', names: ['ComponentFixture'] }], members: ['TestBed.createComponent'] }],
    },
    {
      code: "import { renderHook } from '@testing-library/react';",
      options: [{ level: 'unit', imports: [{ module: '@testing-library/react', names: ['render'] }] }],
    },
  ],
  invalid: [
    {
      code: "import { render } from '@testing-library/angular';",
      options: [{ level: 'unit', imports: [{ module: '@testing-library/angular' }] }],
      errors: [{ messageId: 'restrictedModule' }],
    },
    {
      code: "import { ComponentFixture, TestBed } from '@angular/core/testing';",
      options: [{ level: 'unit', imports: [{ module: '@angular/core/testing', names: ['ComponentFixture'] }] }],
      errors: [{ messageId: 'restrictedImport' }],
    },
    {
      code: 'TestBed.createComponent(AppComponent);',
      options: [{ level: 'unit', members: ['TestBed.createComponent'] }],
      errors: [{ messageId: 'restrictedMember' }],
    },
  ],
});

tester.run('no-internal-mocks', rules['no-internal-mocks']!, {
  valid: ["vi.mock('axios');", "jest.mock('@scope/external');", "vi.fn('./not-a-mock');"],
  invalid: [
    { code: "vi.mock('./user.service');", errors: [{ messageId: 'internal' }] },
    { code: "jest.mock('@/api/client');", errors: [{ messageId: 'internal' }] },
    { code: "vi.mock('@org/data-access');", options: [{ internal: ['^@org/'] }], errors: [{ messageId: 'internal' }] },
  ],
});

tester.run('no-network-mocking', rules['no-network-mocking']!, {
  valid: ["await page.goto('/');", "import { test } from '@playwright/test';"],
  invalid: [
    { code: "await page.route('**/api/**', r => r.fulfill({}));", errors: [{ messageId: 'member' }] },
    { code: "await this.page.route('**', r => r.abort());", errors: [{ messageId: 'member' }] },
    { code: "import { http } from 'msw';", errors: [{ messageId: 'module' }] },
  ],
});

tester.run('no-focused-tests', rules['no-focused-tests']!, {
  valid: ["it('a', () => {});", "test.skip('b', () => {});", "describe('c', () => {});"],
  invalid: [
    { code: "it.only('a', () => {});", errors: 1 },
    { code: "test.describe.only('a', () => {});", errors: 1 },
    { code: "fdescribe('a', () => {});", errors: 1 },
  ],
});

tester.run('require-test-tag', rules['require-test-tag']!, {
  valid: [
    { code: "test('login @critical', async () => {});", options: [{ tag: '@critical' }] },
    { code: "test('login', { tag: ['@critical'] }, async () => {});", options: [{ tag: '@critical' }] },
    { code: "test.describe('checkout', { tag: '@critical' }, () => { test('pay', async () => {}); });", options: [{ tag: '@critical' }] },
    { code: "test.beforeEach(async () => {}); test.describe.configure({ mode: 'serial' });", options: [{ tag: '@critical' }] },
  ],
  invalid: [
    { code: "test('login', async () => {});", options: [{ tag: '@critical' }], errors: [{ messageId: 'missing' }] },
    { code: "test.describe('x @smoke', () => { test.skip('y', async () => {}); });", options: [{ tag: '@critical' }], errors: 1 },
  ],
});
