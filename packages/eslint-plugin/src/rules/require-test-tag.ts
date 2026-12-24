import type { Rule } from 'eslint';
import type * as ESTree from 'estree';
import { memberPath, stringValue, tagsInOptions, tagsInTitle } from '../utils.js';

interface Options {
  tag: string;
  testFunctions?: string[];
}

const MODIFIERS = new Set(['only', 'skip', 'fixme', 'fail', 'slow']);

export const requireTestTag: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Require every test to carry a tag, in its title, its options or an enclosing describe.' },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        required: ['tag'],
        properties: { tag: { type: 'string' }, testFunctions: { type: 'array', items: { type: 'string' } } },
      },
    ],
    messages: { missing: "Test '{{title}}' must be tagged {{tag}} (in its title or with {tag: '{{tag}}'})." },
  },
  create(context) {
    const options = context.options[0] as Options;
    const tag = options.tag;
    const testFns = new Set(options.testFunctions ?? ['test']);

    const hasTag = (call: ESTree.CallExpression): boolean => {
      const title = stringValue(call.arguments[0] as ESTree.Node | undefined) ?? '';
      return tagsInTitle(title).includes(tag) || tagsInOptions(call.arguments[1] as ESTree.Node | undefined).includes(tag);
    };
    const isDescribe = (call: ESTree.CallExpression): boolean => {
      const path = memberPath(call.callee as ESTree.Node);
      return !!path && (path[0] === 'describe' || (testFns.has(path[0]!) && path.includes('describe')));
    };

    return {
      CallExpression(node) {
        const path = memberPath(node.callee as ESTree.Node);
        if (!path || !testFns.has(path[0]!) || !path.slice(1).every((p) => MODIFIERS.has(p))) return;
        const title = stringValue(node.arguments[0] as ESTree.Node | undefined);
        if (title === undefined || hasTag(node)) return;
        for (const ancestor of context.sourceCode.getAncestors(node)) {
          if (ancestor.type === 'CallExpression' && isDescribe(ancestor) && hasTag(ancestor)) return;
        }
        context.report({ node, messageId: 'missing', data: { title, tag } });
      },
    };
  },
};
