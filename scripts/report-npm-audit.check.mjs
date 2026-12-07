import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditGate, collectAudit, summarizeAudit } from './report-npm-audit.mjs';

const empty = () => ({ auditReportVersion: 2, vulnerabilities: {}, metadata: { vulnerabilities: {
  info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0,
} } });
const affected = () => {
  const report = empty();
  report.vulnerabilities['example-package'] = {
    severity: 'critical', isDirect: false, range: '<1.2.3', via: [
      { title: 'Synthetic advisory', url: 'https://example.invalid/advisory', severity: 'critical', range: '<1.2.3' },
    ], nodes: ['node_modules/example-package'], fixAvailable: true,
  };
  report.metadata.vulnerabilities.critical = 1;
  report.metadata.vulnerabilities.total = 1;
  return report;
};

test('valid clean audit is explicitly available', () => {
  assert.deepEqual(summarizeAudit(JSON.stringify(empty()), 0), {available: true, counts: empty().metadata.vulnerabilities, findings: []});
});
test('nonzero npm exit still preserves real critical advisory identities', () => {
  const report = summarizeAudit(JSON.stringify(affected()), 1);
  assert.equal(report.available, true);
  assert.equal(report.counts.critical, 1);
  assert.equal(report.findings[0].name, 'example-package');
  assert.equal(report.findings[0].via[0].url, 'https://example.invalid/advisory');
});
test('registry failure, null, malformed and unsupported reports are not clean results', () => {
  for (const value of ['not JSON', 'null', '[]', '{}', JSON.stringify({error:{code:'EAI_AGAIN'}}), JSON.stringify({...empty(), auditReportVersion: 1})]) {
    assert.equal(summarizeAudit(value, 1).available, false);
  }
});
test('inconsistent counts or malformed advisory details are not trusted', () => {
  const wrong = affected(); wrong.metadata.vulnerabilities.total = 2;
  const wrongSeverity = affected(); wrongSeverity.metadata.vulnerabilities.critical = 0; wrongSeverity.metadata.vulnerabilities.high = 1;
  const wrongDetail = affected(); wrongDetail.vulnerabilities['example-package'].via = [null];
  for (const report of [wrong, wrongSeverity, wrongDetail]) assert.equal(summarizeAudit(JSON.stringify(report), 1).available, false);
  assert.equal(summarizeAudit(JSON.stringify(empty()), 1).available, false);
  assert.equal(summarizeAudit(JSON.stringify(empty()), 2).available, false);
});
test('audit scope uses bounded fixed arguments and omits dev only in production', () => {
  const calls = [];
  const run = (command, args, options) => { calls.push({command, args, options}); return {status:0, stdout:JSON.stringify(empty())}; };
  assert.equal(collectAudit('all', run).available, true);
  assert.equal(collectAudit('production', run).available, true);
  assert.deepEqual(calls.map(c => c.command), ['npm','npm']);
  assert.equal(calls[0].args.includes('--omit=dev'), false);
  assert.equal(calls[1].args.includes('--omit=dev'), true);
  assert.equal(calls[1].options.timeout, 45000);
  assert.throws(() => collectAudit('unknown', run), /Unsupported/);
});
test('timeout or spawn failure is reported as unavailable', () => {
  assert.equal(collectAudit('all', () => ({error:new Error('timeout')})).available, false);
  assert.equal(collectAudit('all', () => ({signal:'SIGTERM'})).available, false);
});

test('release gate requires both available scopes and zero high/critical findings', () => {
  const clean = summarizeAudit(JSON.stringify(empty()), 0);
  const critical = summarizeAudit(JSON.stringify(affected()), 1);
  const high = {...critical, counts: {...critical.counts, high: 1, critical: 0}};
  const moderate = {...clean, counts: {...clean.counts, moderate: 1, total: 1}};
  assert.equal(auditGate([clean, moderate]), true);
  assert.equal(auditGate([clean, critical]), false);
  assert.equal(auditGate([high, clean]), false);
  assert.equal(auditGate([clean, {available: false, reason: 'offline'}]), false);
  assert.equal(auditGate([clean]), false);
});
