export type Severity = 'off' | 'warn' | 'error';
export type ActiveSeverity = Exclude<Severity, 'off'>;

/** What a source file is. Frameworks map their constructs onto these kinds. */
export type ArtifactKind = 'ui' | 'logic' | 'util' | (string & {});
export type ProjectType = 'app' | 'lib';
export type NetworkPolicy = 'deny' | 'mock-only' | 'live';
export type TestEnvironment = 'node' | 'dom';
export type CoverageMetric = 'lines' | 'branches' | 'functions' | 'statements';

export interface PackageJson {
  name?: string;
  version?: string;
  private?: boolean;
  main?: string;
  module?: string;
  types?: string;
  exports?: unknown;
  bin?: unknown;
  workspaces?: string[] | { packages?: string[] };
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  tsg?: { type?: ProjectType; tags?: string[] };
}

// ---------------------------------------------------------------------------
// Discovered model
// ---------------------------------------------------------------------------

export interface ProjectInfo {
  name: string;
  /** Absolute, or relative to the workspace root. */
  root: string;
  type?: ProjectType;
  tags?: string[];
}

export interface Project {
  name: string;
  /** Absolute path. */
  root: string;
  type: ProjectType;
  tags: string[];
  packageJson?: PackageJson;
  /** Dependencies of the project merged with those of the workspace root. */
  dependencies: Record<string, string>;
}

export interface Classification {
  kind: ArtifactKind;
  name?: string;
  /** Human-readable explanation, shown by `tsg explain`. */
  reason: string;
  line?: number;
}

export interface Artifact extends Classification {
  file: string;
  project: string;
  framework?: string;
}

export interface TestCase {
  title: string;
  tags: string[];
  line: number;
}

export interface TestFile {
  file: string;
  project: string;
  /** Every level whose pattern matches. Valid test files match exactly one. */
  levels: string[];
  /** Set when exactly one level matches. */
  level?: string;
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export interface LevelConfig {
  /** Globs, relative to each project root. */
  match: string | string[];
  /** Name of the runner adapter that executes this level. */
  runner?: string;
  env?: TestEnvironment;
  network?: NetworkPolicy;
  /** `forbid`: UI rendering APIs are not allowed (enforced by the ESLint plugin). */
  ui?: 'allow' | 'forbid';
  /** `boundary-only`: module mocks of internal code are not allowed, only network-level mocks. */
  mocks?: 'any' | 'boundary-only';
  /** Disallow imports that wire real infrastructure (for example a real HTTP client). */
  isolate?: boolean;
  budget?: { maxTests?: number; requireTag?: string };
}

export interface Requirement {
  level: string;
  /** Each artifact of these kinds must have a co-located test at this level. */
  artifacts?: ArtifactKind[];
  /** Gate for the requirement. Without `artifacts`, the project needs at least one test at this level. */
  when?: (ctx: ProjectContext) => boolean;
  /** When `when` is false, tests at this level are reported as not allowed. */
  forbidOtherwise?: boolean;
  description?: string;
}

export interface Exemption {
  /** Glob relative to the workspace root. */
  path?: string;
  project?: string;
  reason: string;
  /** ISO date (YYYY-MM-DD). The exemption stops applying after this date. */
  expires?: string;
  /** Limit the exemption to these rule ids. */
  rules?: string[];
}

export interface CoverageConfig {
  /** Globs of Istanbul `coverage-final.json` files, relative to the workspace root. */
  input?: string[];
  thresholds?: Partial<Record<CoverageMetric, number>>;
}

export interface RestrictedImport {
  module: string;
  /** Restrict only these named imports. Omit to restrict the whole module. */
  names?: string[];
}

export interface FrameworkTestingApis {
  /** Imports that render UI. Forbidden where `ui: 'forbid'`. */
  uiImports?: RestrictedImport[];
  /** Member expressions that render UI, e.g. `TestBed.createComponent`. */
  uiMembers?: string[];
  /** Imports that wire real infrastructure. Forbidden where `isolate: true`. */
  isolationImports?: RestrictedImport[];
}

// ---------------------------------------------------------------------------
// Adapters
// ---------------------------------------------------------------------------

export interface WorkspaceAdapter {
  name: string;
  detect(rootDir: string): boolean | Promise<boolean>;
  discover(rootDir: string): Promise<ProjectInfo[]>;
}

export interface FrameworkAdapter {
  name: string;
  /** File extensions without the dot, e.g. `['ts', 'tsx']`. */
  extensions: string[];
  /** Project-relative globs this adapter never classifies (bootstrap files, route tables, …). */
  ignore?: string[];
  detect?(project: Project): boolean;
  inferProjectType?(project: Project): ProjectType | undefined;
  classify(input: { file: string; source: string; project: Project }): Classification[];
  testing?: FrameworkTestingApis;
}

export interface RunnerAdapter {
  name: string;
  listTests?(input: { file: string; source: string }): TestCase[];
}

export type WorkspaceSetting = 'auto' | WorkspaceAdapter | Array<'auto' | WorkspaceAdapter>;

export interface TestStrategyGuardConfig {
  extends?: TestStrategyGuardPreset[];
  workspace?: WorkspaceSetting;
  frameworks?: FrameworkAdapter[];
  runners?: RunnerAdapter[];
  plugins?: Rule[];
  levels?: Record<string, Partial<LevelConfig>>;
  /** One requirement per level; later configs replace earlier ones for the same level. */
  requirements?: Requirement[];
  rules?: Record<string, Severity>;
  sources?: { include?: string[]; exclude?: string[] };
  tests?: { include?: string[]; exclude?: string[]; suffixTokens?: string[] };
  /** Project-relative glob → kind. `none` excludes the file from classification. */
  classify?: Record<string, ArtifactKind | 'none'>;
  projects?: Record<string, { type?: ProjectType; tags?: string[] }>;
  exemptions?: Exemption[];
  coverage?: CoverageConfig;
  /** Baseline file, relative to the config file. */
  baseline?: string;
}

export interface TestStrategyGuardPreset extends TestStrategyGuardConfig {
  name?: string;
}

export interface ResolvedConfig {
  rootDir: string;
  configFile?: string;
  workspace: WorkspaceSetting;
  frameworks: FrameworkAdapter[];
  runners: RunnerAdapter[];
  plugins: Rule[];
  levels: Record<string, LevelConfig>;
  requirements: Requirement[];
  rules: Record<string, Severity>;
  sources: { include: string[]; exclude: string[] };
  tests: { include: string[]; exclude: string[]; suffixTokens: string[] };
  classify: Record<string, ArtifactKind | 'none'>;
  projects: Record<string, { type?: ProjectType; tags?: string[] }>;
  exemptions: Exemption[];
  coverage: { input: string[]; thresholds: Partial<Record<CoverageMetric, number>> };
  baseline: string;
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export interface Diagnostic {
  ruleId: string;
  severity: ActiveSeverity;
  message: string;
  project?: string;
  file?: string;
  line?: number;
  hint?: string;
}

export interface ReportDescriptor {
  message: string;
  file?: string;
  line?: number;
  hint?: string;
}

export interface ProjectContext {
  config: ResolvedConfig;
  project: Project;
  artifacts: Artifact[];
  testFiles: TestFile[];
  artifactsOf(...kinds: ArtifactKind[]): Artifact[];
  testFilesOf(level: string): TestFile[];
  findSpecs(artifact: Artifact, level?: string): TestFile[];
  runnerFor(level: string): RunnerAdapter | undefined;
  listTests(file: TestFile): Promise<TestCase[]>;
  relative(file: string): string;
}

export interface RuleContext extends ProjectContext {
  report(descriptor: ReportDescriptor): void;
}

export interface Rule {
  id: string;
  meta: { description: string; defaultSeverity: ActiveSeverity };
  check(ctx: RuleContext): void | Promise<void>;
}
