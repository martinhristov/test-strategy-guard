import { angular, angularCliWorkspace } from '@test-strategy-guard/adapter-framework-angular';
import { jest } from '@test-strategy-guard/adapter-runner-jest';
import { playwright } from '@test-strategy-guard/adapter-runner-playwright';
import { vitest } from '@test-strategy-guard/adapter-runner-vitest';
import { definePreset, recommended } from '@test-strategy-guard/core';
export const angularPreset = definePreset({
    name: '@test-strategy-guard/preset-angular',
    extends: [recommended],
    workspace: [angularCliWorkspace(), 'auto'],
    frameworks: [angular()],
    runners: [vitest(), jest(), playwright()],
    levels: {
        // TestBed needs a DOM even for services. Unit tests still may not render UI:
        // the ESLint plugin forbids the rendering APIs at this level.
        unit: { env: 'dom' },
    },
    classify: {
        // The app shell is covered by integration tests.
        '**/app.component.ts': 'none',
        '**/app.ts': 'none',
    },
});
export default angularPreset;
//# sourceMappingURL=index.js.map