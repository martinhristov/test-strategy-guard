import type { Rule } from 'eslint';
import type * as ESTree from 'estree';
import { memberPath } from '../utils.js';

interface Options {
  level?: string;
  members?: string[];
  modules?: string[];
}

const DEFAULT_MEMBERS = [
  'page.route',
  'page.routeFromHAR',
  'page.routeWebSocket',
  'context.route',
  'context.routeFromHAR',
  'context.routeWebSocket',
  'cy.intercept',
];
const DEFAULT_MODULES = ['msw', 'msw/node', 'msw/browser', 'nock', 'fetch-mock', 'axios-mock-adapter'];

export const noNetworkMocking: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow network mocking in tests that run against a live backend.' },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          level: { type: 'string' },
          members: { type: 'array', items: { type: 'string' } },
          modules: { type: 'array', items: { type: 'string' } },
        },
      },
    ],
    messages: {
      member: "'{{name}}' mocks the network. {{level}} tests run against the live backend.",
      module: "'{{name}}' mocks the network. {{level}} tests run against the live backend.",
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const level = options.level ?? 'These';
    const members = new Set(options.members ?? DEFAULT_MEMBERS);
    const modules = new Set(options.modules ?? DEFAULT_MODULES);

    return {
      CallExpression(node) {
        const path = memberPath(node.callee as ESTree.Node);
        if (!path || path.length < 2) return;
        const name = path.slice(-2).join('.'); // also matches this.page.route(...)
        if (members.has(name)) context.report({ node, messageId: 'member', data: { name, level } });
      },
      ImportDeclaration(node) {
        const name = String(node.source.value);
        if (modules.has(name)) context.report({ node, messageId: 'module', data: { name, level } });
      },
    };
  },
};
