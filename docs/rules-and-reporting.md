# Rules, exemptions and reporting

Source: [`packages/core/src/rules.ts`](../packages/core/src/rules.ts),
[`packages/core/src/engine.ts`](../packages/core/src/engine.ts),
[`packages/cli/src/reporters.ts`](../packages/cli/src/reporters.ts),
[`packages/cli/src/commands/check.ts`](../packages/cli/src/commands/check.ts).

## The rule interface

```ts
interface Rule {
  id: string;
  meta: { description: string; defaultSeverity: 'warn' | 'error' };
  check(ctx: RuleContext): void | Promise<void>;
}
```

A rule is an object with an id and a `check` function. Built-in rules and user plugins have exactly the same shape
and go through the same loop. `defineRule` is an identity function for type inference, like `defineConfig`.

Rules run **once per project**. Every built-in rule is a statement about one project ("this project has no
integration tests", "this artifact in this project has no spec"), and scoping by project means a rule never needs to
filter by project itself. Diagnostics are tagged with the project name automatically.

Rules are run in sequence, not in parallel. The only slow operation is reading test files to list tests, which is
cached in the context (see below). Sequential execution keeps diagnostic collection simple and deterministic.

### The rule context

```ts
interface ProjectContext {
  config: ResolvedConfig;
  project: Project;
  artifacts: Artifact[];
  testFiles: TestFile[];
  artifactsOf(...kinds): Artifact[];
  testFilesOf(level): TestFile[];
  findSpecs(artifact, level?): TestFile[];
  runnerFor(level): RunnerAdapter | undefined;
  listTests(file): Promise<TestCase[]>;
  relative(file): string;
}
interface RuleContext extends ProjectContext { report(d: ReportDescriptor): void }
```

The context exposes the analysis with a few query helpers, so rules stay short and declarative. Two choices in it
are worth noting:

- **`listTests` is lazy and cached per file.** Most rules never look inside a test file. Only `level-budget` does,
  and only for levels with a budget. Listing requires reading and parsing the file, so it's done on demand, once,
  through the level's runner adapter. The cache stores the promise, so concurrent calls share one read.
- **`report` takes no severity.** The engine attaches the configured severity. A rule says *what* is wrong, and the
  config says *how much it matters*. One rule can't be an error in one place and a warning in another by accident.

`createProjectContext` is exported because `tsg explain` builds one to answer "which specs does this artifact have"
with exactly the logic the rules use. Using the same code path means `explain` can't disagree with `check`.

## The requirement model

Requirements are the policy. Rules are the mechanism that checks them.

```ts
interface Requirement {
  level: string;
  artifacts?: ArtifactKind[];          // per-artifact requirement
  when?: (ctx: ProjectContext) => boolean;
  forbidOtherwise?: boolean;
  description?: string;
}
```

One structure expresses the three shapes of requirement the default strategy needs:

| Shape | Example | Checked by |
|---|---|---|
| Each artifact of a kind has a co-located test at a level | `{ level: 'unit', artifacts: ['logic', 'util'] }` | `artifact-spec` |
| The project has at least one test at a level | `{ level: 'integration', when: isApp }` | `required-level` |
| The level is not allowed in this project | `{ level: 'e2e', when: isApp, forbidOtherwise: true }` | `forbidden-level` |

`when` is a function, not a declarative filter such as `{ projectType: 'app' }`. A function can express anything
(project type, tags, dependencies, presence of certain artifacts) without the config schema growing a mini-language,
and the config file is already TypeScript. The cost is that requirements can't be serialised to JSON, which
nothing needs.

Because requirements are driven by **what a project contains**, an app with no components of its own gets no
component-test requirement. Nothing extra is needed for that case: "every `ui` artifact has a test" is vacuously true
when there are none.

## Built-in rules

| Id | Default | Reports | Location |
|---|---|---|---|
| `test-file-level` | error | A test file that matches no level, or several | The test file |
| `artifact-spec` | error | An artifact without a co-located test at the required level | The artifact, at the line of its declaration |
| `required-level` | error | A project missing a level it requires | The project (no file) |
| `forbidden-level` | error | A test file at a level the project's type forbids | The test file |
| `level-budget` | error | A level over `maxTests`; a test missing `requireTag`; a budgeted level with no runner able to list tests | The test file and line, or the project |
| `exemption-expired` | error | An exemption past its `expires` date | The config file |

Design notes:

- **Each rule checks one thing.** `required-level` and `forbidden-level` read the same requirement but are separate
  rules, so a team can relax one without the other, and the rule id in the output says exactly which policy fired.
- **`level-budget` refuses to guess.** If a level has a budget but no runner adapter that can list its tests, the
  rule reports that it can't check, instead of passing silently. A budget that is never checked is worse than no
  budget, because people believe it is enforced.
- **Budgets are per project.** `maxTests: 20` means 20 e2e tests per app, matching the idea that each app keeps its
  own critical-flow suite.
- **`exemption-expired` is not in `builtinRules`.** It is about the config, not about a project, so it runs once in
  the engine after the per-project loop. It still honours `rules: { 'exemption-expired': … }` for severity.
- **Messages and hints are separate fields.** The message states the problem in one line, short enough for an
  annotation title. The hint states the fix and, for classifications, the evidence (`Classified because …`). Reporters
  can then lay them out differently, as dim second lines in the terminal and as a second paragraph in GitHub
  annotations.

## Exemptions

```ts
{ path: 'src/legacy/**', reason: 'TICKET-123', expires: '2027-03-01', rules: ['artifact-spec'] }
```

An exemption hides diagnostics that match **all** of its given filters: `rules` (rule ids), `project`, and `path` (a
glob against the workspace-relative file). A diagnostic without a file (such as `required-level`) can't match a
`path` exemption. It can only be exempted by `project`.

Exemptions are for **known, intentional, temporary** debt:

- `reason` is required, so every exemption carries a ticket or an explanation.
- `expires` makes them temporary. After the date, the exemption stops applying, its diagnostics reappear, and an
  `exemption-expired` error points at the config. The debt then has to be paid or explicitly renewed in review.
  Without an expiry date, "temporary" exemptions tend to become permanent.
- Dates are compared as `YYYY-MM-DD` strings against today's date in UTC. `runCheck({ today })` overrides "today"
  so tests are deterministic.

Diagnostics hidden by exemptions are counted (`suppressed.exempted`) and the count is shown in the summary, so a
clean result never hides how much is exempted.

## The baseline

Adopting a policy tool on a large existing codebase usually means hundreds of violations on day one, so the tool is
either never turned on or turned on as warnings that everyone ignores. The baseline solves this: record what exists
today, fail only on what is new.

```sh
tsg check --update-baseline   # writes .tsg-baseline.json
tsg check                     # reports only violations not in the file
```

### Fingerprints

Each diagnostic is identified by:

```
ruleId | project | workspace-relative file | message
```

**The line number is deliberately left out.** Adding an import at the top of a file would otherwise move every line
and make every baselined violation "new". The message is included because it carries the identity of what is wrong
(the artifact name, the level, the missing tag). Two different missing tests in one file therefore stay distinct.

Consequences of this choice:

- Renaming or moving a file makes its violations new. That is acceptable: touching a file is a reasonable moment to
  add its tests.
- Rewording a rule's message invalidates baselines for that rule. Message changes should be treated as potentially
  breaking and called out in release notes.
- Fixed violations simply stop matching. The file shrinks the next time someone runs `--update-baseline`. Stale entries
  do no harm because they can never hide a different violation.

The baseline file is `{ version: 1, fingerprints: [...] }`, sorted and deduplicated, with a trailing newline, so it
diffs cleanly in review. The `version` field allows the fingerprint format to change later with a migration.

### Baseline or exemption?

| | Baseline | Exemption |
|---|---|---|
| Scope | Exact existing violations | A glob, project or rule, including future violations there |
| Written by | The tool | A person, in the config, in review |
| Documents why | No | `reason` required |
| Expires | No (shrinks as things are fixed) | Optional `expires` |
| Use for | Adopting the tool on existing code | Deliberate, known gaps, e.g. a legacy module scheduled for deletion |

Exemptions are applied **before** the baseline, so `--update-baseline` never records exempted violations. When an
exemption expires, those violations are reported as new. Expiry would mean little if they were hidden in the
baseline.

## Ordering

Diagnostics are sorted by project, file, line and rule id. Output is identical across runs and machines regardless of
glob order, and grouping in the pretty reporter follows the sort.

## Reporters

| Reporter | For | Format |
|---|---|---|
| `pretty` (default) | Humans in a terminal | Grouped by file (or by project when there is no file), line, severity, message, dimmed rule id, dimmed hint, then a summary with counts and how many were exempted or baselined |
| `json` | Scripts and dashboards | `{ summary: { errors, warnings, projects, artifacts, testFiles, suppressed }, diagnostics: [...] }`, file paths workspace-relative |
| `github` | GitHub Actions | `::error file=…,line=…,title=tsg <rule>::message` workflow commands, which GitHub shows as inline annotations on the pull request |

The GitHub reporter escapes `%`, CR and LF in data, and additionally `:` and `,` in properties, as the workflow-command
format requires. Paths are workspace-relative because GitHub resolves annotation paths against the repository
checkout.

Formatting lives in the CLI, not in core. Core returns structured `Diagnostic` objects, and presenting them is a CLI
concern. Programmatic users get data, not strings.

## Exit codes

| Code | When |
|---|---|
| `0` | No errors, and warnings within `--max-warnings` (unlimited by default) |
| `1` | Policy failures: errors, too many warnings, coverage under a threshold |
| `2` | The tool couldn't run correctly: bad arguments, unknown reporter or preset, missing or invalid config, unexpected exceptions |

Separating "your code violates the policy" (1) from "the tool couldn't run" (2) lets CI scripts and wrappers tell a
red build from a broken pipeline. `--update-baseline` always exits `0`: recording the current state is not a failure.
