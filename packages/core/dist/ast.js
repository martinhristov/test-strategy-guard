import path from 'node:path';
import ts from 'typescript';
import { unique } from './util.js';
export function scriptKindFor(file) {
    switch (path.extname(file).toLowerCase()) {
        case '.tsx':
            return ts.ScriptKind.TSX;
        case '.jsx':
            return ts.ScriptKind.JSX;
        case '.js':
        case '.mjs':
        case '.cjs':
            return ts.ScriptKind.JS;
        default:
            return ts.ScriptKind.TS;
    }
}
export function parseSource(file, source) {
    return ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, scriptKindFor(file));
}
export function lineOf(sf, node) {
    return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}
function hasModifier(node, kind) {
    return ts.canHaveModifiers(node) && (ts.getModifiers(node)?.some((m) => m.kind === kind) ?? false);
}
export function isExported(node) {
    return hasModifier(node, ts.SyntaxKind.ExportKeyword);
}
export function isDefaultExport(node) {
    return isExported(node) && hasModifier(node, ts.SyntaxKind.DefaultKeyword);
}
const MODIFIERS = new Set([
    'only',
    'skip',
    'fixme',
    'fail',
    'failing',
    'slow',
    'todo',
    'concurrent',
    'sequential',
    'serial',
    'parallel',
]);
/** Tags like `@critical` in a title. */
export function tagsInTitle(title) {
    return title.match(/(?<![\w@])@[\w-]+/g) ?? [];
}
/**
 * Statically lists test cases and their tags (from titles, `{ tag }` options
 * and enclosing describe blocks). Works for Jest, Vitest, Mocha and Playwright style APIs.
 */
export function extractTestCases(file, source, options = {}) {
    const testFns = new Set(options.testFunctions ?? ['it', 'test']);
    const describeFns = new Set(options.describeFunctions ?? ['describe']);
    const sf = parseSource(file, source);
    const cases = [];
    const kindOf = (call) => {
        const chain = calleeChain(call.expression);
        if (!chain || chain.length === 0)
            return undefined;
        const [head, ...rest] = chain;
        if (!rest.every((part) => MODIFIERS.has(part) || part === 'describe'))
            return undefined;
        if (describeFns.has(head) || (testFns.has(head) && rest.includes('describe')))
            return 'describe';
        if (testFns.has(head))
            return 'test';
        return undefined;
    };
    const visit = (node, inherited) => {
        if (ts.isCallExpression(node)) {
            const kind = kindOf(node);
            const title = kind ? titleOf(node.arguments[0]) : undefined;
            if (kind && title !== undefined) {
                const tags = unique([...inherited, ...tagsInTitle(title), ...tagsInOptions(node.arguments[1])]);
                if (kind === 'test') {
                    cases.push({ title, tags, line: lineOf(sf, node) });
                    return;
                }
                for (const arg of node.arguments)
                    visit(arg, tags);
                return;
            }
        }
        ts.forEachChild(node, (child) => visit(child, inherited));
    };
    visit(sf, []);
    return cases;
}
function calleeChain(expr) {
    if (ts.isIdentifier(expr))
        return [expr.text];
    if (ts.isPropertyAccessExpression(expr)) {
        const base = calleeChain(expr.expression);
        return base ? [...base, expr.name.text] : undefined;
    }
    return undefined;
}
function titleOf(arg) {
    if (!arg)
        return undefined;
    if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))
        return arg.text;
    if (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg))
        return undefined;
    return arg.getText();
}
function tagsInOptions(arg) {
    if (!arg || !ts.isObjectLiteralExpression(arg))
        return [];
    for (const prop of arg.properties) {
        if (!ts.isPropertyAssignment(prop))
            continue;
        const name = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : undefined;
        if (name !== 'tag')
            continue;
        const init = prop.initializer;
        if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init))
            return [init.text];
        if (ts.isArrayLiteralExpression(init)) {
            return init.elements.filter(ts.isStringLiteralLike).map((e) => e.text);
        }
    }
    return [];
}
//# sourceMappingURL=ast.js.map