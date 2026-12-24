import { definePreset } from './config.js';
/**
 * The default four-level strategy:
 * - unit: services and utilities in isolation, no UI, no network
 * - component: one UI component in isolation, no network
 * - integration: component trees with real services, network mocked at the boundary only
 * - e2e: critical flows against a live backend, tagged and budgeted
 */
export const recommended = definePreset({
    name: 'test-strategy-guard:recommended',
    levels: {
        unit: {
            match: '**/*.unit.spec.{ts,tsx,js,jsx}',
            runner: 'vitest',
            env: 'node',
            network: 'deny',
            ui: 'forbid',
        },
        component: {
            match: '**/*.cmp.spec.{ts,tsx,js,jsx}',
            runner: 'vitest',
            env: 'dom',
            network: 'deny',
            isolate: true,
        },
        integration: {
            match: '**/*.int.spec.{ts,tsx,js,jsx}',
            runner: 'vitest',
            env: 'dom',
            network: 'mock-only',
            mocks: 'boundary-only',
        },
        e2e: {
            match: 'e2e/**/*.e2e.{ts,js}',
            runner: 'playwright',
            network: 'live',
            budget: { maxTests: 20, requireTag: '@critical' },
        },
    },
    requirements: [
        { level: 'unit', artifacts: ['logic', 'util'], description: 'Services and utilities need unit tests' },
        { level: 'component', artifacts: ['ui'], description: 'UI components need component tests' },
        {
            level: 'integration',
            when: (ctx) => ctx.project.type === 'app',
            description: 'Apps need integration tests of their component trees',
        },
        {
            level: 'e2e',
            when: (ctx) => ctx.project.type === 'app',
            forbidOtherwise: true,
            description: 'Only apps run end-to-end tests against a live backend',
        },
    ],
});
//# sourceMappingURL=recommended.js.map