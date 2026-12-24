# @test-strategy-guard/adapter-framework-react

The React adapter for [Test Strategy Guard](../../README.md). It tells components, hooks and utilities apart so
Test Strategy Guard knows which test each file needs.

Most projects get this adapter through [`@test-strategy-guard/preset-react`](../preset-react).
Install it directly when you build your own config or preset.

```sh
npm i -D @test-strategy-guard/adapter-framework-react
```

Requires Node.js 20 or later and TypeScript 5 or later (a peer dependency, used to parse your sources).

## Usage

```ts
// tsg.config.ts
import { defineConfig, recommended } from 'test-strategy-guard';
import { react } from '@test-strategy-guard/adapter-framework-react';
import { vitest } from '@test-strategy-guard/adapter-runner-vitest';

export default defineConfig({
  extends: [recommended],
  frameworks: [react()],
  runners: [vitest()],
});
```

## Classification

`.ts`, `.tsx`, `.js` and `.jsx` files are classified. Only exported top-level declarations count, whether exported
inline, through `export { … }` or as `export default`.

| Construct | Kind |
|---|---|
| PascalCase (or default-exported) function that returns JSX or calls `createElement` | `ui` |
| `memo(...)`, `forwardRef(...)`, `lazy(...)` (also as `React.memo` etc.) | `ui` |
| Class extending `Component` or `PureComponent` | `ui` |
| Function or call result named `use*` (`useCart`, or a zustand `useStore = create(...)`) | `logic` |
| Other exported functions, in a file without components | `util` |

With the recommended strategy, `ui` needs a `*.cmp.spec.tsx` and `logic`/`util` need a `*.unit.spec.ts` next to
the file (or in a sibling `__tests__` directory).

### Ignored files

By default the adapter never classifies:

```
**/main.{ts,tsx,js,jsx}  **/vite-env.d.ts  **/reportWebVitals.{ts,js}  **/*.stories.{ts,tsx,js,jsx}
```

Pass `ignore` to replace this list (it does not extend it). The defaults are exported as `DEFAULT_REACT_IGNORE`:

```ts
import { react, DEFAULT_REACT_IGNORE } from '@test-strategy-guard/adapter-framework-react';

react({ ignore: [...DEFAULT_REACT_IGNORE, '**/routes.tsx'] });
```

To override a single file, add `// tsg-kind: util` (or `none`) to it, or use `classify` in the config.

## Project detection

The adapter applies to projects that depend on `react` (the project's or the workspace root's dependencies).
It doesn't infer the project type; core falls back to `package.json` (`exports`, `main` or `module` mean a library).
Set `"tsg": { "type": "app" }` in `package.json`, or `projects` in the config, to be explicit.

## Testing APIs for the ESLint plugin

Where a level has `ui: 'forbid'` (unit tests in the recommended strategy),
[`@test-strategy-guard/eslint-plugin`](../eslint-plugin) forbids:

- `render`, `screen`, `fireEvent` and `within` from `@testing-library/react`
- `@testing-library/user-event`
- `react-dom/client`, `react-dom/test-utils`
- `react-test-renderer`

`renderHook` stays allowed, so hooks can be unit-tested.

## API

| Export | Description |
|---|---|
| `react(options?)` (also the default export) | The framework adapter. Options: `ignore` |
| `classifyReact(file, source)` | The classifier on its own, returning `Classification[]` |
| `DEFAULT_REACT_IGNORE` | The default ignore globs |

## License

MIT
