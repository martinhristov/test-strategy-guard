import path from 'node:path';
import ts from 'typescript';
import type { TestCase } from './types.js';
import { unique } from './util.js';

export function scriptKindFor(file: string): ts.ScriptKind {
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

export function parseSource(file: string, source: string): ts.SourceFile {
  return ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, scriptKindFor(file));
}

export function lineOf(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node)?.some((m) => m.kind === kind) ?? false);
}

export function isExported(node: ts.Node): boolean {
  return hasModifier(node, ts.SyntaxKind.ExportKeyword);
}

export function isDefaultExport(node: ts.Node): boolean {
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

export interface ExtractTestCasesOptions {
  /** Functions that declare a test. Default: `it`, `test`. */
  testFunctions?: string[];
  /** Functions that declare a group. Default: `describe`. `test.describe` is always recognised. */
  describeFunctions?: string[];
}

/** Tags like `@critical` in a title. */
export function tagsInTitle(title: string): string[] {
  return title.match(/(?<![\w@])@[\w-]+/g) ?? [];
}

/**
 * Statically lists test cases and their tags (from titles, `{ tag }` options
 * and enclosing describe blocks). Works for Jest, Vitest, Mocha and Playwright style APIs.
 */
export function extractTestCases(
  file: string,
  source: string,
  options: ExtractTestCasesOptions = {},
): TestCase[] {
  const testFns = new Set(options.testFunctions ?? ['it', 'test']);
  const describeFns = new Set(options.describeFunctions ?? ['describe']);
  const sf = parseSource(file, source);
  const cases: TestCase[] = [];

  const kindOf = (call: ts.CallExpression): 'test' | 'describe' | undefined => {
    const chain = calleeChain(call.expression);
    if (!chain || chain.length === 0) return undefined;
    const [head, ...rest] = chain as [string, ...string[]];
    if (!rest.every((part) => MODIFIERS.has(part) || part === 'describe')) return undefined;
    if (describeFns.has(head) || (testFns.has(head) && rest.includes('describe'))) return 'describe';
    if (testFns.has(head)) return 'test';
    return undefined;
  };

  const visit = (node: ts.Node, inherited: string[]): void => {
    if (ts.isCallExpression(node)) {
      const kind = kindOf(node);
      const title = kind ? titleOf(node.arguments[0]) : undefined;
      if (kind && title !== undefined) {
        const tags = unique([...inherited, ...tagsInTitle(title), ...tagsInOptions(node.arguments[1])]);
        if (kind === 'test') {
          cases.push({ title, tags, line: lineOf(sf, node) });
          return;
        }
        for (const arg of node.arguments) visit(arg, tags);
        return;
      }
    }
    ts.forEachChild(node, (child) => visit(child, inherited));
  };

  visit(sf, []);
  return cases;
}

function calleeChain(expr: ts.Expression): string[] | undefined {
  if (ts.isIdentifier(expr)) return [expr.text];
  if (ts.isPropertyAccessExpression(expr)) {
    const base = calleeChain(expr.expression);
    return base ? [...base, expr.name.text] : undefined;
  }
  return undefined;
}

function titleOf(arg: ts.Expression | undefined): string | undefined {
  if (!arg) return undefined;
  if (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) return arg.text;
  if (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg)) return undefined;
  return arg.getText();
}

function tagsInOptions(arg: ts.Expression | undefined): string[] {
  if (!arg || !ts.isObjectLiteralExpression(arg)) return [];
  for (const prop of arg.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const name = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : undefined;
    if (name !== 'tag') continue;
    const init = prop.initializer;
    if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) return [init.text];
    if (ts.isArrayLiteralExpression(init)) {
      return init.elements.filter(ts.isStringLiteralLike).map((e) => e.text);
    }
  }
  return [];
}
