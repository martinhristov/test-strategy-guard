import { memberPath } from '../utils.js';
const GROUPS = new Set(['describe', 'it', 'test', 'suite', 'context']);
const FOCUSED = new Set(['fit', 'fdescribe']);
export const noFocusedTests = {
    meta: {
        type: 'problem',
        docs: { description: 'Disallow focused tests (.only, fit, fdescribe), which silently skip the rest of the suite.' },
        schema: [],
        messages: { focused: "Focused test '{{name}}' skips the rest of the suite." },
    },
    create(context) {
        return {
            CallExpression(node) {
                const path = memberPath(node.callee);
                if (!path)
                    return;
                const focused = (path.length === 1 && FOCUSED.has(path[0])) || (GROUPS.has(path[0]) && path.includes('only'));
                if (focused)
                    context.report({ node, messageId: 'focused', data: { name: path.join('.') } });
            },
        };
    },
};
//# sourceMappingURL=no-focused-tests.js.map