import { createConfig } from '@test-strategy-guard/eslint-plugin';
import tseslint from 'typescript-eslint';

export default [...tseslint.configs.recommended, ...(await createConfig())];
