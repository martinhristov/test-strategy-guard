# Test Strategy Guard: architecture and technical documentation

These documents explain how Test Strategy Guard is built and why it is built that way. They are written for
contributors, maintainers, and anyone writing adapters, presets or custom rules. For installing and using the
tool, start with the [root README](../README.md) and the README of each package in [`packages/`](../packages).

## Reading order

| Document | Covers |
|---|---|
| [Architecture overview](architecture.md) | The problem, the four enforcement layers, the package map and dependency graph, the end-to-end data flow, and the principles everything else follows |
| [Configuration](configuration.md) | The config model, how a config file is loaded, how `extends` and presets merge, defaults and validation |
| [Analysis pipeline](analysis.md) | Workspace discovery, project typing, source classification, assigning test files to levels, and matching tests to the files they test |
| [Rules, exemptions and reporting](rules-and-reporting.md) | The rule interface, the requirement model, the built-in rules, exemptions, the baseline, reporters and exit codes |
| [Adapters](adapters.md) | The three adapter interfaces, how the Angular and React classifiers work, static test listing, and runner config generation |
| [Static and runtime enforcement](enforcement.md) | How the ESLint plugin is generated from the config, how the network guard works inside a test process, and how combined coverage is computed |
| [Design decisions](decisions.md) | The important decisions in one place, each with its context, the alternatives considered, and the consequences |
| [Development guide](development.md) | Repository layout, build, tests, and how to add a rule, an adapter or a package |

## Vocabulary

| Term | Meaning |
|---|---|
| **Workspace** | The directory that contains `tsg.config.*`. Everything is resolved relative to it |
| **Project** | One app or library inside the workspace. A single-package repo is a workspace with one project |
| **Project type** | `app` or `lib`. Several requirements depend on it |
| **Artifact** | A source file, or a part of one, that needs tests: a component, a service, a utility. Each has a **kind** |
| **Kind** | What an artifact is: `ui`, `logic`, `util`, or a custom string. Frameworks map their constructs onto kinds |
| **Level** | A category of test (`unit`, `component`, `integration`, `e2e`, …) with its own file pattern and policy |
| **Policy** | A level's rules: environment, network access, whether UI may be rendered, which mocks are allowed, a test budget |
| **Requirement** | A statement such as "every `ui` artifact needs a `component` test" or "every app needs an `integration` test" |
| **Adapter** | A plug-in that teaches core about a workspace layout, a framework or a test runner |
| **Preset** | A reusable partial config: levels, requirements, adapters and overrides |
| **Diagnostic** | One reported problem, with a rule id, a severity, a location and a hint |
