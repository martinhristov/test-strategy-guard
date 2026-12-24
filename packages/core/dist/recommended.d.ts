/**
 * The default four-level strategy:
 * - unit: services and utilities in isolation, no UI, no network
 * - component: one UI component in isolation, no network
 * - integration: component trees with real services, network mocked at the boundary only
 * - e2e: critical flows against a live backend, tagged and budgeted
 */
export declare const recommended: import("./types.js").TestStrategyGuardPreset;
//# sourceMappingURL=recommended.d.ts.map