import type { Rule } from 'eslint';
import type * as ESTree from 'estree';
import { memberPath } from '../utils.js';

interface RestrictedImport {
  module: string;
  names?: string[];
}

interface Options {
  level?: string;
  reason?: string;
  imports?: RestrictedImport[];
  members?: string[];
}

export const noRestrictedTestApis: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow testing APIs that do not belong to this test level.' },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          level: { type: 'string' },
          reason: { type: 'string' },
          imports: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['module'],
              properties: { module: { type: 'string' }, names: { type: 'array', items: { type: 'string' } } },
            },
          },
          members: { type: 'array', items: { type: 'string' } },
        },
      },
    ],
    messages: {
      restrictedModule: "'{{source}}' is not allowed in {{level}} tests{{reason}}.",
      restrictedImport: "'{{name}}' from '{{source}}' is not allowed in {{level}} tests{{reason}}.",
      restrictedMember: "'{{name}}' is not allowed in {{level}} tests{{reason}}.",
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as Options;
    const level = options.level ?? 'these';
    const reason = options.reason ? `: ${options.reason}` : '';
    const imports = options.imports ?? [];
    const members = new Set(options.members ?? []);

    return {
      ImportDeclaration(node) {
        if ((node as { importKind?: string }).importKind === 'type') return;
        const source = String(node.source.value);
        for (const restricted of imports) {
          if (restricted.module !== source) continue;
          if (!restricted.names?.length) {
            context.report({ node, messageId: 'restrictedModule', data: { source, level, reason } });
            continue;
          }
          for (const spec of node.specifiers) {
            if (spec.type !== 'ImportSpecifier' || (spec as { importKind?: string }).importKind === 'type') continue;
            const imported = spec.imported as ESTree.Identifier | ESTree.Literal;
            const name = imported.type === 'Identifier' ? imported.name : String(imported.value);
            if (restricted.names.includes(name)) {
              context.report({ node: spec, messageId: 'restrictedImport', data: { name, source, level, reason } });
            }
          }
        }
      },
      MemberExpression(node) {
        if (members.size === 0) return;
        const path = memberPath(node);
        if (path && members.has(path.join('.'))) {
          context.report({ node, messageId: 'restrictedMember', data: { name: path.join('.'), level, reason } });
        }
      },
    };
  },
};
