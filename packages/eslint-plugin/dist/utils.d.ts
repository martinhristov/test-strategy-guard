import type * as ESTree from 'estree';
/** `a.b.c` → `['a', 'b', 'c']`; undefined for computed or call-based chains. */
export declare function memberPath(node: ESTree.Node): string[] | undefined;
export declare function stringValue(node: ESTree.Node | undefined): string | undefined;
export declare function tagsInTitle(title: string): string[];
export declare function tagsInOptions(node: ESTree.Node | undefined): string[];
//# sourceMappingURL=utils.d.ts.map