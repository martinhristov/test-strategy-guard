import ts from 'typescript';
import { isDefaultExport, isExported, lineOf, parseSource } from '@test-strategy-guard/core';
export const DEFAULT_REACT_IGNORE = [
    '**/main.{ts,tsx,js,jsx}',
    '**/vite-env.d.ts',
    '**/reportWebVitals.{ts,js}',
    '**/*.stories.{ts,tsx,js,jsx}',
];
const COMPONENT_WRAPPERS = /^(React\.)?(memo|forwardRef|lazy)$/;
const HOOK_NAME = /^use[A-Z0-9]/;
const PASCAL_CASE = /^[A-Z]/;
export function react(options = {}) {
    return {
        name: 'react',
        extensions: ['ts', 'tsx', 'js', 'jsx'],
        ignore: options.ignore ?? DEFAULT_REACT_IGNORE,
        detect: (project) => 'react' in project.dependencies,
        classify: ({ file, source }) => classifyReact(file, source),
        testing: {
            uiImports: [
                { module: '@testing-library/react', names: ['render', 'screen', 'fireEvent', 'within'] },
                { module: '@testing-library/user-event' },
                { module: 'react-dom/client' },
                { module: 'react-dom/test-utils' },
                { module: 'react-test-renderer' },
            ],
        },
    };
}
export default react;
function containsJsx(node) {
    let found = false;
    const walk = (n) => {
        if (found)
            return;
        if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) {
            found = true;
            return;
        }
        if (ts.isCallExpression(n) && /(^|\.)createElement$/.test(n.expression.getText())) {
            found = true;
            return;
        }
        ts.forEachChild(n, walk);
    };
    walk(node);
    return found;
}
/** Local names exported through `export { a, b as c }` or `export default a`. */
function collectExportedNames(sf) {
    const names = new Set();
    for (const stmt of sf.statements) {
        if (ts.isExportDeclaration(stmt) && !stmt.moduleSpecifier && stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
            for (const el of stmt.exportClause.elements)
                names.add((el.propertyName ?? el.name).getText(sf));
        }
        if (ts.isExportAssignment(stmt) && ts.isIdentifier(stmt.expression))
            names.add(stmt.expression.text);
    }
    return names;
}
/**
 * - exported functions/classes rendering JSX, and memo/forwardRef/lazy wrappers → `ui`
 * - exported `use*` hooks → `logic`
 * - other exported functions, in files without components → `util`
 */
export function classifyReact(file, source) {
    const sf = parseSource(file, source);
    const exportedNames = collectExportedNames(sf);
    const found = { ui: [], logic: [], util: [] };
    const fromFunction = (name, fn, line) => {
        if (HOOK_NAME.test(name))
            found.logic.push({ name, line });
        else if ((PASCAL_CASE.test(name) || name === 'default') && containsJsx(fn))
            found.ui.push({ name, line });
        else
            found.util.push({ name, line });
    };
    const fromExpression = (name, expr, line) => {
        if (ts.isArrowFunction(expr) || ts.isFunctionExpression(expr))
            return fromFunction(name, expr, line);
        if (ts.isCallExpression(expr)) {
            if (COMPONENT_WRAPPERS.test(expr.expression.getText(sf)))
                found.ui.push({ name, line });
            else if (HOOK_NAME.test(name))
                found.logic.push({ name, line }); // e.g. zustand `create(...)`
        }
    };
    for (const stmt of sf.statements) {
        const line = lineOf(sf, stmt);
        if (ts.isFunctionDeclaration(stmt) && stmt.body) {
            const name = stmt.name?.text ?? 'default';
            if (isExported(stmt) || exportedNames.has(name))
                fromFunction(isDefaultExport(stmt) && !stmt.name ? 'default' : name, stmt, line);
        }
        else if (ts.isClassDeclaration(stmt)) {
            const name = stmt.name?.text ?? 'default';
            if (!(isExported(stmt) || exportedNames.has(name)))
                continue;
            const extendsComponent = stmt.heritageClauses?.some((h) => h.types.some((t) => /(^|\.)(Pure)?Component$/.test(t.expression.getText(sf))));
            if (extendsComponent)
                found.ui.push({ name, line });
        }
        else if (ts.isVariableStatement(stmt)) {
            const exported = isExported(stmt);
            for (const decl of stmt.declarationList.declarations) {
                if (!ts.isIdentifier(decl.name) || !decl.initializer)
                    continue;
                if (exported || exportedNames.has(decl.name.text))
                    fromExpression(decl.name.text, decl.initializer, line);
            }
        }
        else if (ts.isExportAssignment(stmt) && !ts.isIdentifier(stmt.expression)) {
            fromExpression('default', stmt.expression, line);
        }
    }
    const result = [];
    if (found.ui.length)
        result.push(summarize('ui', found.ui, 'renders JSX'));
    if (found.logic.length)
        result.push(summarize('logic', found.logic, 'is a hook'));
    if (found.util.length && !found.ui.length)
        result.push(summarize('util', found.util, 'is an exported function'));
    return result;
}
function summarize(kind, items, what) {
    const names = items.map((i) => i.name).join(', ');
    return { kind, name: names, line: items[0].line, reason: `${names} ${what}` };
}
//# sourceMappingURL=index.js.map