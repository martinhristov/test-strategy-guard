import { relPosix, type CheckResult, type Diagnostic } from '@test-strategy-guard/core';
import pc from 'picocolors';

export type ReporterName = 'pretty' | 'json' | 'github';
export const REPORTERS: ReporterName[] = ['pretty', 'json', 'github'];

export function format(result: CheckResult, reporter: ReporterName): string {
  switch (reporter) {
    case 'json':
      return formatJson(result);
    case 'github':
      return formatGithub(result);
    default:
      return formatPretty(result);
  }
}

function counts(diagnostics: Diagnostic[]) {
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  return { errors, warnings: diagnostics.length - errors };
}

function stats(result: CheckResult) {
  const projects = result.analysis.projects;
  return {
    projects: projects.length,
    artifacts: projects.reduce((n, p) => n + p.artifacts.length, 0),
    testFiles: projects.reduce((n, p) => n + p.testFiles.length, 0),
  };
}

export function formatPretty(result: CheckResult): string {
  const { config, diagnostics, suppressed } = result;
  const lines: string[] = [];
  const groups = new Map<string, Diagnostic[]>();
  for (const d of diagnostics) {
    const key = d.file ? relPosix(config.rootDir, d.file) : `project ${d.project ?? '(workspace)'}`;
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  for (const [key, group] of groups) {
    lines.push(pc.underline(key));
    for (const d of group) {
      const location = pc.dim(String(d.line ?? '').padEnd(5));
      const severity = d.severity === 'error' ? pc.red('error') : pc.yellow('warn ');
      lines.push(`  ${location} ${severity}  ${d.message}  ${pc.dim(d.ruleId)}`);
      if (d.hint) lines.push(`  ${' '.repeat(5)} ${' '.repeat(5)}  ${pc.dim(d.hint)}`);
    }
    lines.push('');
  }

  const { errors, warnings } = counts(diagnostics);
  const s = stats(result);
  const scanned = `${s.projects} project${s.projects === 1 ? '' : 's'}, ${s.artifacts} artifacts, ${s.testFiles} test files`;
  const hidden: string[] = [];
  if (suppressed.exempted) hidden.push(`${suppressed.exempted} exempted`);
  if (suppressed.baselined) hidden.push(`${suppressed.baselined} in baseline`);
  const hiddenNote = hidden.length ? pc.dim(` (${hidden.join(', ')})`) : '';

  if (diagnostics.length === 0) {
    lines.push(`${pc.green('✔')} tsg: no problems in ${scanned}${hiddenNote}`);
  } else {
    const summary = `${diagnostics.length} problem${diagnostics.length === 1 ? '' : 's'} (${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'})`;
    lines.push(`${errors ? pc.red('✖') : pc.yellow('!')} tsg: ${summary} in ${scanned}${hiddenNote}`);
  }
  return `${lines.join('\n')}\n`;
}

export function formatJson(result: CheckResult): string {
  const { config, diagnostics, suppressed } = result;
  return `${JSON.stringify(
    {
      summary: { ...counts(diagnostics), ...stats(result), suppressed },
      diagnostics: diagnostics.map((d) => ({ ...d, file: d.file ? relPosix(config.rootDir, d.file) : undefined })),
    },
    null,
    2,
  )}\n`;
}

const escapeData = (s: string) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escapeProperty = (s: string) => escapeData(s).replace(/:/g, '%3A').replace(/,/g, '%2C');

/** GitHub Actions workflow commands: inline annotations on the pull request. */
export function formatGithub(result: CheckResult): string {
  const { config, diagnostics } = result;
  const lines = diagnostics.map((d) => {
    const props = [
      d.file ? `file=${escapeProperty(relPosix(config.rootDir, d.file))}` : undefined,
      d.line ? `line=${d.line}` : undefined,
      `title=${escapeProperty(`tsg ${d.ruleId}`)}`,
    ].filter(Boolean);
    const message = d.hint ? `${d.message}\n${d.hint}` : d.message;
    return `::${d.severity === 'error' ? 'error' : 'warning'} ${props.join(',')}::${escapeData(message)}`;
  });
  return lines.length ? `${lines.join('\n')}\n` : '';
}
