# Examples

Projects that conform to the default strategy. They double as fixtures for Test Strategy Guard's own tests
(`packages/cli/test/examples.test.ts`), so their dependencies are not installed in this repository.

| Example | Shows |
|---|---|
| [angular-app](angular-app) | Angular CLI workspace, all four levels, Vitest projects + Playwright + ESLint generated from `tsg.config.ts` |
| [react-lib](react-lib) | React component library: components, a hook and a utility; no integration or e2e tests required |

Run Test Strategy Guard against them from the repository root:

```sh
npm run check:examples
node packages/cli/dist/bin.js explain examples/angular-app/src/app/users/user.service.ts --cwd examples/angular-app
```
