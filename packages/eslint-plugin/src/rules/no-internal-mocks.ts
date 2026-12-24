import type { Rule } from 'eslint';
import type * as ESTree from 'estree';
import { memberPath, stringValue } from '../utils.js';

interface Options {
  level?: string;
  /** Regular expressions for internal module specifiers, in addition to relative paths. */
  internal?: string[];
  mockFunctions?: string[];
}

const DEFAULT_INTERNAL = ['^[@~#]/', '^src/'];
const DEFAULT_MOCK_FUNCTIONS = ['vi.mock', 'vi.doMock', 'jest.mock', 'jest.doMock', 'jest.unstable_mockModule'];

export const noInternalMocks: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow module mocks of internal code; mock only at the network boundary.' },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          level: { type: 'string' },
          internal: { type: 'array', items: { type: 'string' } },
          mockFunctions: { type: 'array', items: { type: 'string' } },
        },
      },
    ],
    messages: {
      internal:
        "Do not mock internal module '{{path}}' in {{level}} tests. Use the real implementation and mock only at the network boundary (for example with MSW).",
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const level = options.level ?? 'these';
    const patterns = [...DEFAULT_INTERNAL, ...(options.internal ?? [])].map((p) => new RegExp(p));
    const mockFunctions = new Set(options.mockFunctions ?? DEFAULT_MOCK_FUNCTIONS);

    return {
      CallExpression(node) {
        const callee = memberPath(node.callee as ESTree.Node);
        if (!callee || !mockFunctions.has(callee.join('.'))) return;
        const arg = node.arguments[0] as ESTree.Node | undefined;
        const path = arg?.type === 'ImportExpression' ? stringValue(arg.source) : stringValue(arg);
        if (path === undefined) return;
        if (path.startsWith('.') || path.startsWith('/') || patterns.some((re) => re.test(path))) {
          context.report({ node, messageId: 'internal', data: { path, level } });
        }
      },
    };
  },
};
