import { existsSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { isExported, lineOf, parseSource, readJson, } from '@test-strategy-guard/core';
export const DEFAULT_ANGULAR_IGNORE = [
    '**/main.ts',
    '**/main.server.ts',
    '**/server.ts',
    '**/polyfills.ts',
    '**/*.routes.ts',
    '**/*.routes.server.ts',
    '**/app.config.ts',
    '**/app.config.*.ts',
    '**/*.module.ts',
    '**/environment*.ts',
    '**/environments/**',
    '**/public-api.ts',
    '**/public_api.ts',
];
const UI_DECORATORS = new Set(['Component', 'Directive']);
const LOGIC_DECORATORS = new Set(['Injectable', 'Pipe']);
const FUNCTIONAL_DI_TYPES = /\b(CanActivateFn|CanActivateChildFn|CanDeactivateFn|CanMatchFn|ResolveFn|HttpInterceptorFn)\b/;
const FUNCTIONAL_DI_NAMES = /(Guard|Interceptor|Resolver)$/;
const STORE_FACTORIES = new Set(['signalStore', 'createInjectable']);
export function angular(options = {}) {
    return {
        name: 'angular',
        extensions: ['ts'],
        ignore: options.ignore ?? DEFAULT_ANGULAR_IGNORE,
        detect: (project) => '@angular/core' in project.dependencies,
        inferProjectType: (project) => (existsSync(path.join(project.root, 'ng-package.json')) ? 'lib' : undefined),
        classify: ({ file, source }) => classifyAngular(file, source),
        testing: {
            uiImports: [
                { module: '@testing-library/angular' },
                { module: '@angular/core/testing', names: ['ComponentFixture', 'ComponentFixtureAutoDetect'] },
            ],
            uiMembers: ['TestBed.createComponent'],
            isolationImports: [{ module: '@angular/common/http', names: ['provideHttpClient', 'HttpClientModule'] }],
        },
    };
}
export default angular;
function decoratorName(decorator) {
    const expr = decorator.expression;
    const target = ts.isCallExpression(expr) ? expr.expression : expr;
    if (ts.isIdentifier(target))
        return target.text;
    if (ts.isPropertyAccessExpression(target))
        return target.name.text;
    return '';
}
/**
 * - `@Component` / `@Directive` classes → `ui`
 * - `@Injectable` / `@Pipe` classes, functional guards/interceptors/resolvers, signal stores → `logic`
 * - other exported functions, in files without decorated classes → `util`
 */
export function classifyAngular(file, source) {
    const sf = parseSource(file, source);
    const ui = [];
    const logic = [];
    const functions = [];
    let hasDecoratedClass = false;
    for (const stmt of sf.statements) {
        if (ts.isClassDeclaration(stmt)) {
            const decorators = ts.canHaveDecorators(stmt) ? (ts.getDecorators(stmt) ?? []) : [];
            const className = stmt.name?.text ?? 'default';
            for (const decorator of decorators) {
                const name = decoratorName(decorator);
                const entry = { name: className, line: lineOf(sf, stmt), reason: `class ${className} has @${name}` };
                if (UI_DECORATORS.has(name))
                    ui.push({ ...entry, kind: 'ui' });
                else if (LOGIC_DECORATORS.has(name))
                    logic.push({ ...entry, kind: 'logic' });
                if (name)
                    hasDecoratedClass = true;
            }
            continue;
        }
        if (!isExported(stmt))
            continue;
        if (ts.isFunctionDeclaration(stmt) && stmt.body) {
            functions.push({ name: stmt.name?.text ?? 'default', type: '', line: lineOf(sf, stmt) });
        }
        else if (ts.isVariableStatement(stmt)) {
            for (const decl of stmt.declarationList.declarations) {
                const init = decl.initializer;
                if (!init || !ts.isIdentifier(decl.name))
                    continue;
                const name = decl.name.text;
                if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) {
                    functions.push({ name, type: decl.type?.getText(sf) ?? '', line: lineOf(sf, stmt) });
                }
                else if (ts.isCallExpression(init) && STORE_FACTORIES.has(init.expression.getText(sf))) {
                    logic.push({ kind: 'logic', name, line: lineOf(sf, stmt), reason: `${name} is created with ${init.expression.getText(sf)}()` });
                }
            }
        }
    }
    const util = [];
    for (const fn of functions) {
        if (FUNCTIONAL_DI_TYPES.test(fn.type) || FUNCTIONAL_DI_NAMES.test(fn.name)) {
            logic.push({
                kind: 'logic',
                name: fn.name,
                line: fn.line,
                reason: fn.type ? `${fn.name} is typed as ${fn.type}` : `${fn.name} is a functional guard, interceptor or resolver`,
            });
        }
        else if (!hasDecoratedClass) {
            util.push(fn);
        }
    }
    return [
        ...merge('ui', ui),
        ...merge('logic', logic),
        ...(util.length
            ? [
                {
                    kind: 'util',
                    name: util.map((f) => f.name).join(', '),
                    line: util[0].line,
                    reason: `it exports function${util.length > 1 ? 's' : ''} ${util.map((f) => f.name).join(', ')}`,
                },
            ]
            : []),
    ];
}
function merge(kind, items) {
    if (items.length === 0)
        return [];
    return [
        {
            kind,
            name: items.map((i) => i.name).join(', '),
            line: items[0].line,
            reason: items.map((i) => i.reason).join('; '),
        },
    ];
}
/** Projects from angular.json (Angular CLI multi-project workspaces). */
export function angularCliWorkspace() {
    return {
        name: 'angular-cli',
        detect: (rootDir) => existsSync(path.join(rootDir, 'angular.json')),
        async discover(rootDir) {
            const workspace = await readJson(path.join(rootDir, 'angular.json'));
            return Object.entries(workspace?.projects ?? {}).map(([name, project]) => ({
                name,
                root: path.resolve(rootDir, project.root ?? ''),
                type: project.projectType === 'library' ? 'lib' : 'app',
            }));
        },
    };
}
//# sourceMappingURL=index.js.map