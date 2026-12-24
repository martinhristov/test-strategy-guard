import { react } from '@test-strategy-guard/adapter-framework-react';
import { jest } from '@test-strategy-guard/adapter-runner-jest';
import { playwright } from '@test-strategy-guard/adapter-runner-playwright';
import { vitest } from '@test-strategy-guard/adapter-runner-vitest';
import { definePreset, recommended } from '@test-strategy-guard/core';
export const reactPreset = definePreset({
    name: '@test-strategy-guard/preset-react',
    extends: [recommended],
    frameworks: [react()],
    runners: [vitest(), jest(), playwright()],
    levels: {
        // Hooks are unit-tested with renderHook, which needs a DOM. `render`/`screen`
        // stay forbidden at this level through the ESLint plugin.
        unit: { env: 'dom' },
    },
    classify: {
        // The root component is covered by integration tests.
        '**/App.{tsx,jsx}': 'none',
    },
});
export default reactPreset;
//# sourceMappingURL=index.js.map