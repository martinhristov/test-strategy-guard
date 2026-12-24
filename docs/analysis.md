# Analysis pipeline

Source: [`packages/core/src/analyze.ts`](../packages/core/src/analyze.ts),
[`packages/core/src/workspace.ts`](../packages/core/src/workspace.ts),
[`packages/core/src/specs.ts`](../packages/core/src/specs.ts).

The analysis turns a directory tree into a model: projects, their artifacts, and their test files with assigned levels.
It reports nothing and has no opinion about whether the model is correct; that is the rules' job
([rules-and-reporting.md](rules-and-reporting.md)). Keeping it opinion-free lets `tsg explain`, custom rules and
external tools reuse it.

```ts
interface WorkspaceAnalysis { workspace: string; projects: ProjectAnalysis[] }
interface ProjectAnalysis  { project: Project; frameworks: FrameworkAdapter[]; artifacts: Artifact[]; testFiles: TestFile[] }
```

## 1. Discovering projects

`resolveWorkspaceAdapter` takes the `workspace` setting, expands `'auto'` into the built-in adapters, and uses the
**first adapter whose `detect(rootDir)` returns true**:

```
workspace: [angularCliWorkspace(), 'auto']
        → angular-cli → node-workspaces → single
```

| Adapter | Detects | Discovers |
|---|---|---|
| `angularCliWorkspace()` (Angular adapter package) | `angular.json` exists | Each entry of `projects`, typed from `projectType` |
| `nodeWorkspaces()` | `package.json#workspaces` (array or `{ packages }`) or `pnpm-workspace.yaml` | Every directory matched by the patterns that has a `package.json`, honouring `!negations` |
| `singleProject()` | always | The root directory as one project |

`singleProject` always matches and is also the fallback if nothing in the list detects, so discovery can never come
back empty for a normal repository.

An ordered list of candidates, rather than one adapter, lets a preset say "prefer `angular.json`, otherwise behave
normally" without knowing the user's setup. The Angular preset uses exactly that. Workspace tools that are only
sometimes present (Nx, Turborepo) fit the same scheme.

`pnpm-workspace.yaml` is read with a 20-line parser (`parsePnpmWorkspace`) that understands only the `packages:` list.
A YAML library would be a dependency for a single list, and this file's format is very constrained in practice.

## 2. Typing projects

Several requirements depend on whether a project is an `app` or a `lib`. The type comes from the **first** source
that gives an answer:

1. `projects[name].type` in the config;
2. `package.json#tsg.type` in the project;
3. the workspace adapter (`angular.json` `projectType`);
4. a framework adapter's `inferProjectType` (Angular: `ng-package.json` means library);
5. `package.json`: `exports`, `main` or `module` means `lib`, otherwise `app`.

The order runs from explicit to inferred. Explicit configuration must always win, and the most specific automatic
signal beats the most generic one. The final heuristic is right for most repos, because publishable packages declare
an entry point and apps don't, but it is a heuristic. The explicit options exist for the cases where it is wrong.

Project **tags** (`projects[name].tags`, `package.json#tsg.tags`, or from the workspace adapter) are collected but not
used by built-in rules. They are there for custom requirements: `when: (ctx) => ctx.project.tags.includes('public-api')`.

### Dependencies and framework detection

`project.dependencies` merges the workspace root's `dependencies`, `devDependencies` and `peerDependencies` with the
project's own. In many monorepos the framework is installed only at the root, so a package that imports React might
not list it.

Each framework adapter's `detect(project)` decides whether it applies to a project. If **none** of the configured
adapters detect, all of them are used. A config that lists a framework adapter almost certainly wants it applied, and
silently classifying nothing would be the worst possible outcome. Detection exists to tell frameworks apart in mixed
monorepos, not to second-guess a single-framework config.

### Nested projects

If one project's root contains another (a root `package.json` that is also a project, with `packages/*` inside it),
the inner roots are added to the outer project's ignore globs. Each file therefore belongs to exactly one project, so
nothing is reported twice and no outer project is blamed for an inner one's missing tests.

## 3. Classifying sources into artifacts

Files matching `sources.include` are collected, minus `sources.exclude`, **minus all test patterns** and minus nested
projects. Each file then goes through this precedence chain, stopping at the first step that decides:

```mermaid
flowchart TD
  f[source file] --> o{matches a classify glob?}
  o -- "kind" --> a1[artifact of that kind]
  o -- "'none'" --> skip[not an artifact]
  o -- no --> i{"// tsg-ignore-file?"}
  i -- yes --> skip
  i -- no --> p{"// tsg-kind: X?"}
  p -- "X" --> a2[artifact of kind X]
  p -- "none" --> skip
  p -- no --> fw[each detected framework adapter<br/>with a matching extension,<br/>unless the adapter ignores the file]
  fw --> a3[artifacts with reasons]
```

The order is deliberate:

- **Config overrides first.** A glob in `tsg.config` is the team's decision, made in review, and visible in one
  place. It must win over anything in a file.
- **Pragmas second.** A comment in the file is a local, self-documenting override for one-off cases. It sits next to
  the code it describes, so it moves and gets deleted together with the code.
- **Adapters last.** Inference is the default for everything nobody had an opinion about.

The config override is checked before the file is read, so files excluded by glob are never opened.

### What an artifact is

```ts
interface Classification { kind: string; name?: string; reason: string; line?: number }
interface Artifact extends Classification { file: string; project: string; framework?: string }
```

- **`kind`** is an open string. `ui`, `logic` and `util` are the defaults, but an adapter or override may introduce
  `store` or `worker`, and a requirement may target it. Core doesn't need a list of kinds.
- **`reason`** is mandatory. It is shown in every `artifact-spec` hint and in `tsg explain`. A classifier that can't say
  why it made a decision is hard to trust and hard to debug.
- **One artifact per kind per file.** If a file contains two components and a hook, it yields one `ui` artifact (named
  after both components) and one `logic` artifact. Requirements are about files having tests, so two components in
  one file need one component test file, not two. The `seen` set in `classifyProject` enforces this across adapters
  too, so two adapters can't produce the same kind for the same file.

Kinds are framework-neutral on purpose. "Angular service" and "React hook" are both `logic` because they play the same
role in the test strategy: business logic that should be unit-tested without rendering. Requirements are written once,
against kinds, and work for every framework.

How the Angular and React adapters classify is described in [adapters.md](adapters.md#framework-adapters).

## 4. Assigning test files to levels

Test files are found by globbing `tests.include` **and** every level pattern, minus `tests.exclude` and nested projects.
Each file's project-relative path is matched against every level's `match`:

```ts
interface TestFile { file: string; project: string; levels: string[]; level?: string }
```

`levels` lists every match, and `level` is set only when there is exactly one. The analysis records the ambiguity
rather than resolving it, and the `test-file-level` rule then reports zero matches ("rename it") and multiple matches
("make your patterns mutually exclusive"). Picking the first match silently would hide a config mistake, and the file
would run under the wrong policy.

Level patterns are **relative to each project root**, not the workspace root. `e2e/**/*.e2e.ts` means "the `e2e`
directory of each app", so one config works in a monorepo with any number of projects.

## Matching tests to artifacts

A requirement such as "every `ui` artifact has a `component` test" needs to know which test belongs to which
artifact. Test Strategy Guard uses **co-location by name**:

> A test belongs to an artifact when it is in the same directory, or in a sibling `__tests__` directory, and its file
> name is the artifact's name followed only by test tokens.

```
user.service.ts
user.service.unit.spec.ts      ✔  stem "user.service" + tokens "unit", "spec"
__tests__/user.service.spec.ts ✔  sibling __tests__
user.spec.ts                   ✖  stem "user" ≠ "user.service"
user.service.helpers.spec.ts   ✖  "helpers" is not a test token
```

`specMatchesStem` removes the extension, then removes trailing segments one at a time while they are test tokens,
and checks after each step whether what is left equals the artifact's stem. Requiring every removed segment to be a
known token is what rejects `user.service.helpers.spec.ts`: otherwise any longer name with the same prefix would
count.

### Why name-based co-location and not the import graph

Resolving which source files a test imports would be more precise in theory. It was rejected because:

- **Imports don't express intent.** An integration test of a page imports a dozen components. That doesn't make it
  their component test. A component test that imports a shared helper doesn't test the helper.
- **Module resolution is the hard part of every JS tool.** Path aliases, `tsconfig` paths, bundler-specific resolution,
  barrels and re-exports would all have to be replicated correctly, for every setup, without running the bundler.
- **Co-location is already the convention** in Angular CLI schematics, Create React App, Vite templates, and most style
  guides. The rule encodes what teams already do.
- **It is predictable and explainable.** The tool can tell you exactly which file name it expected
  (`suggestSpecName`), and you can see whether a test counts without running anything.

The cost is rigidity: a team that keeps tests in a mirrored `test/` tree doesn't fit the default. `__tests__` is
supported as the most common alternative. Other layouts would need a custom rule or a future option.

### Suggested file names

`suggestSpecName` derives a suggestion from the level's first pattern: `**/*.cmp.spec.{ts,tsx,js,jsx}` and
`user-card.component.ts` give `user-card.component.cmp.spec.ts`. Inside a `{…}` group it picks the artifact's own
extension if listed, otherwise the first option. It returns nothing for patterns bound to a directory (such as
`e2e/**`) or not starting with `*`, because no sensible co-located name exists for those. The hint then shows only the
classification reason.
