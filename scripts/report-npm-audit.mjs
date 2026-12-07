import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const severities = ['info', 'low', 'moderate', 'high', 'critical'];
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const unavailable = reason => ({ available: false, reason });

export function summarizeAudit(stdout, status) {
  if (status !== 0 && status !== 1) return unavailable('unexpected npm exit status');
  let report;
  try { report = JSON.parse(stdout); } catch { return unavailable('invalid JSON'); }
  if (!object(report) || report.error || report.auditReportVersion !== 2 || !object(report.vulnerabilities)) {
    return unavailable('missing or unsupported audit report');
  }
  const counts = report.metadata?.vulnerabilities;
  if (!object(counts) || [...severities, 'total'].some(key => !Number.isSafeInteger(counts[key]) || counts[key] < 0) ||
      severities.reduce((sum, key) => sum + counts[key], 0) !== counts.total) {
    return unavailable('invalid vulnerability totals');
  }
  const findings = [];
  for (const [name, finding] of Object.entries(report.vulnerabilities)) {
    if (!object(finding) || !severities.includes(finding.severity) || !Array.isArray(finding.via) ||
        finding.via.some(v => typeof v !== 'string' && !object(v))) return unavailable('invalid advisory details');
    const via = finding.via.map(v => typeof v === 'string' ? v : {
      title: v.title, url: v.url, severity: v.severity, range: v.range,
    });
    findings.push({name, severity: finding.severity, direct: finding.isDirect, range: finding.range, via,
      nodes: finding.nodes, fixAvailable: finding.fixAvailable});
  }
  if (findings.length !== counts.total || (status === 1 && counts.total === 0) ||
      severities.some(key => findings.filter(f => f.severity === key).length !== counts[key])) {
    return unavailable('audit totals do not match advisory details');
  }
  return { available: true, counts, findings };
}

export function collectAudit(scope, run = spawnSync) {
  if (scope !== 'all' && scope !== 'production') throw new Error('Unsupported audit scope');
  const args = ['audit', '--json', '--fetch-retries=0', '--fetch-timeout=20000'];
  if (scope === 'production') args.push('--omit=dev');
  const result = run('npm', args, { encoding: 'utf8', timeout: 45000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.signal) return unavailable('npm audit did not finish');
  return summarizeAudit(result.stdout, result.status);
}

// The gate treats an unavailable report as unverified, never as clean.
export function auditGate(reports) {
  return reports.length === 2 && reports.every(report => report.available && report.counts.high === 0 && report.counts.critical === 0);
}

function main() {
  const reports = [];
  for (const scope of ['all', 'production']) {
    const report = collectAudit(scope);
    reports.push(report);
    if (!report.available) {
      console.warn('::warning::' + scope + ' dependency audit unavailable: ' + report.reason);
      continue;
    }
    console.log(scope + ': ' + JSON.stringify(report.counts));
    for (const finding of report.findings) console.log(JSON.stringify(finding));
    if (report.counts.high || report.counts.critical) {
      console.warn('::warning::' + scope + ' dependency audit contains high/critical findings requiring review.');
    }
  }
  if (process.argv.includes('--fail-on-high') && !auditGate(reports)) {
    console.error('::error::Dependency audit release gate failed: unresolved high/critical findings or unavailable reports.');
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
