# Design decisions

The important architectural decisions, each with its context, the alternatives considered and the consequences. Other
documents link here. When a decision changes, update its entry and note why, rather than deleting it.

## 1. Enforce the strategy in four layers

**Context.** A test strategy covers which tests exist (cross-file), what each test does (per file), what it does at
runtime, and how much code is exercised overall. No single tool observes all four.

**Decision.** Split enforcement into structure (`tsg check`), static (ESLint plugin), runtime (network guard) and
coverage (`tsg coverage`), all driven by one config.

**Alternatives.** A single analyzer that does everything would duplicate ESLint's infrastructure, couldn't observe
runtime behaviour, and would give no editor feedback. Runtime-only enforcement (instrumenting the runner) can't see
missing tests and requires running the full suite to learn anything.

**Consequences.** Each layer is simple and uses the right tool. Users must wire up to four integration points, so the
CLI's `init` prints the steps and presets keep the wiring to a few lines.

## 2. Framework-free core, everything else in adapters

**Context.** Frontend ecosystems differ in frameworks, workspace tools and runners, and they change often.

**Decision.** Core defines concepts and mechanisms only. Framework, runner and framework-specific workspace knowledge
lives in separate adapter packages behind three small interfaces.

**Alternatives.** A monolith with built-in Angular/React/Vitest support would be easier to start with, but every new
framework would grow core, pull in every user's dependencies, and couple release cycles.

**Consequences.** Adding Vue, Svelte, Nx or Cypress is a new package, with no change to core. Core stays small and
testable without any framework installed. The cost is more packages to version and publish, kept manageable by a
single monorepo with lock-step `0.x` versions.

## 3. Static analysis, never executing user code

**Context.** Classification and test listing could be done by importing modules or asking runners (`vitest list`).

**Decision.** Parse source with the TypeScript compiler API (parse only, no type-check, no import resolution).

**Alternatives.** Executing code gives exact results but needs dependencies installed, a working build, browsers for
Playwright, and is slow and unsafe in CI before build. A full TypeScript `Program` gives types but needs `tsconfig`
resolution and `node_modules` and costs seconds or minutes.

**Consequences.** `tsg check` is fast, deterministic, needs no build, and can run as the first CI step. The repository's
own examples are analyzed without installed dependencies. Classification is heuristic (syntax and naming
conventions), so every decision carries a `reason`, and pragmas and `classify` globs exist for corrections. Dynamically
generated tests aren't counted.

## 4. Identify levels by file name

**Context.** Every test file must belong to exactly one level, and the level must be easy to recognise.

**Decision.** Levels are defined by glob patterns. The default uses infixes: `.unit.spec`, `.cmp.spec`, `.int.spec`,
plus a directory for e2e.

**Alternatives.** Directories per level (`tests/unit/…`) separate tests from their subjects and make co-location
impossible. Annotations inside files (`// @level unit`) are invisible in file trees and in runner configs, and runners
can't select by them.

**Consequences.** The level is visible everywhere a file name is: editor tabs, review diffs, stack traces, runner
output. Runners can select levels with plain globs, which is what makes config generation possible (decision 6). Since
levels are just patterns, teams with other conventions configure their own. The `test-file-level` rule catches
patterns that overlap or leave files unmatched.

## 5. Match tests to artifacts by co-location and name

**Context.** "Each component has a component test" requires linking tests to source files.

**Decision.** A test belongs to an artifact if it is in the same directory or a sibling `__tests__` directory and its
name is the artifact's stem followed only by test tokens.

**Alternatives.** Import-graph analysis would need full module resolution (aliases, barrels, bundler rules), and
imports don't express intent: an integration test importing ten components is not their component test.

**Consequences.** Matching is predictable, explainable and fast, and the tool can suggest the exact file name to
create. It encodes the dominant convention of the Angular CLI and most React setups. Mirrored `test/` trees aren't
supported by the default matcher.

## 6. Generate runner and lint config from the levels

**Context.** Level patterns, environments and network policies appear in four places: the policy, Vitest/Jest config,
Playwright config and ESLint config. When copied by hand, they drift. A test can then satisfy the policy by name but
run without the policy's environment or guard.

**Decision.** Provide `vitestProjects()`, `jestProjects()`, `playwrightTests()` and `createConfig()`, which derive
runner and lint configuration from `tsg.config`.

**Alternatives.** Reading the runners' configs and validating them against the policy would be read-only, but it is
much harder (arbitrary JS configs) and only reports drift instead of preventing it.

**Consequences.** One source of truth: change a pattern once. Runner configs become async (they load `tsg.config`),
and escape-hatch options are needed so generation never blocks runner features it doesn't model.

## 7. Requirements depend on what a project contains

**Context.** The same strategy must work for apps and libraries, for projects with and without their own components.

**Decision.** Requirements are either per artifact ("each `ui` artifact has a component test") or per project gated by
a `when(ctx)` predicate ("apps have integration tests"), with an optional `forbidOtherwise`.

**Alternatives.** Fixed per-project-type rule sets would need a new concept for each variation. A declarative
condition language would grow without end.

**Consequences.** An app without its own components naturally needs no component tests. `when` can use any project
property (type, tags, dependencies) because the config is TypeScript. Requirements can't be expressed in JSON, which
nothing requires.

## 8. Framework-neutral artifact kinds

**Context.** Requirements should be written once and work for every framework.

**Decision.** Adapters map constructs onto open-ended kinds: `ui`, `logic`, `util`, or custom strings.

**Alternatives.** Framework-specific kinds (`angular-service`, `react-hook`) would force framework-specific requirements
and presets, duplicating policy.

**Consequences.** `recommended` works unchanged with Angular and React. Angular services and React hooks are both
`logic`, because they play the same role in the strategy. Custom kinds remain possible for teams with extra categories.

## 9. One requirement per level

**Context.** Users need to change or remove an inherited requirement without copying the whole preset.

**Decision.** Requirements are merged by `level`; a later requirement for a level replaces the earlier one.

**Alternatives.** Concatenation with removal syntax (`{ level: 'e2e', remove: true }`) or ids per requirement. Both add
concepts for a rare need.

**Consequences.** Overriding is one line. A level can't carry two independent requirements, so complex conditions go
into one `when` and multiple kinds into one `artifacts` list.

## 10. Baseline by fingerprint without line numbers; dated exemptions with reasons

**Context.** Adoption on existing codebases must be possible on day one without hiding new problems. Intentional
gaps must not become permanent.

**Decision.** Two separate mechanisms. A tool-written baseline of fingerprints (`rule|project|file|message`, no line),
and person-written exemptions that require a `reason` and may carry an `expires` date, after which they fail the check.

**Alternatives.** Only exemptions: too coarse for adoption, because a glob hides future violations too. Only a baseline:
documents nothing and never expires. Fingerprints with lines: invalidated by every unrelated edit.

**Consequences.** Teams can adopt immediately and see only new problems. Moving or renaming files, or rewording rule
messages, makes baselined violations reappear. Message wording is therefore part of the public contract.

## 11. Runtime guard below the mocking libraries

**Context.** `mock-only` must allow MSW/nock-mocked requests and block everything else, without integrating with every
mocking library.

**Decision.** Patch transport primitives (`fetch`, XHR, WebSocket, `node:http(s)`), install the guard before any
mocking library, and fail each test with an `afterEach` assertion on recorded blocks.

**Alternatives.** Integrating with MSW's lifecycle events would support only MSW. Blocking without recording would let
tests pass when app code swallows the network error.

**Consequences.** Works with any HTTP client and any mocking library that wraps `fetch`/`http`. Correctness depends on
setup-file order, which the generated runner configs guarantee. Some transports (raw sockets, undici's API) aren't
covered.

## 12. The runtime is CommonJS with no dependencies

**Context.** The guard is loaded into every test worker, including by Jest, whose ESM support needs experimental flags.

**Decision.** Compile `@test-strategy-guard/runtime` to CommonJS and depend on Node built-ins only. All other packages
are ESM.

**Consequences.** Jest loads it directly; Vitest loads it fine as CommonJS. No transitive code runs in test workers. The
runtime can't reuse helpers from core, and its `NetworkPolicy` type is duplicated rather than imported.

## 13. Combined coverage thresholds

**Context.** Coverage per level or per runner pushes teams to write redundant tests to move one number.

**Decision.** Merge Istanbul reports from all levels and apply thresholds once to the combined total.

**Consequences.** Coverage answers "is the code exercised?" while the structural rules answer "does each artifact have
the right kind of test?". The two concerns stay separate. Requires all reports to use the same file paths, and only
Istanbul JSON is read.

## 14. Every message says what to do; new checks start as warnings

**Context.** A policy tool that only says "wrong" is quickly resented and disabled. A tool that breaks builds on
upgrade is quickly pinned.

**Decision.** Every diagnostic has a message (the problem) and a hint (the fix and the evidence). New checks ship as
`warn` and become `error` only in the next major release.

**Consequences.** Output is longer, but actionable without reading docs. Rule authors carry the cost of writing good
hints. Upgrades within a major version never turn a green build red because of a new check.

## 15. Configuration in TypeScript, loaded with jiti

**Context.** Configs contain functions (`when`), adapter instances and presets, and benefit from types.

**Decision.** The config is a TS/JS module, loaded with jiti, so TypeScript works without a build step.

**Alternatives.** JSON/YAML can't hold functions or adapter instances. Requiring compiled JS loses types and adds a
build step.

**Consequences.** Full autocomplete and type-checking in the config; presets are ordinary imports. Configs are code, so
they can't be edited safely by tools, and loading one executes it.
