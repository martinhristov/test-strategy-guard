import type * as ESTree from 'estree';

/** `a.b.c` → `['a', 'b', 'c']`; undefined for computed or call-based chains. */
export function memberPath(node: ESTree.Node): string[] | undefined {
  if (node.type === 'Identifier') return [node.name];
  if (node.type === 'ThisExpression') return ['this'];
  if (node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier') {
    const base = memberPath(node.object as ESTree.Node);
    return base ? [...base, node.property.name] : undefined;
  }
  return undefined;
}

export function stringValue(node: ESTree.Node | undefined): string | undefined {
  if (!node) return undefined;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0]?.value.cooked ?? undefined;
  return undefined;
}

export function tagsInTitle(title: string): string[] {
  return title.match(/(?<![\w@])@[\w-]+/g) ?? [];
}

export function tagsInOptions(node: ESTree.Node | undefined): string[] {
  if (!node || node.type !== 'ObjectExpression') return [];
  for (const prop of node.properties) {
    if (prop.type !== 'Property') continue;
    const key = prop.key.type === 'Identifier' ? prop.key.name : stringValue(prop.key);
    if (key !== 'tag') continue;
    const single = stringValue(prop.value);
    if (single !== undefined) return [single];
    if (prop.value.type === 'ArrayExpression') {
      return prop.value.elements.map((e) => stringValue(e ?? undefined)).filter((t): t is string => t !== undefined);
    }
  }
  return [];
}
