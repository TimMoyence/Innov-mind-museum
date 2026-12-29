import { readFileSync } from 'node:fs';

import { evaluateGithubCondition } from '../../helpers/workflow/github-condition';

const AUDIT_JOB = 'dependency-audit';
const TRIVY = 'uses: aquasecurity/trivy-action@';

interface Job {
  name: string;
  block: string;
}

const jobsOf = (workflow: string): Job[] =>
  workflow
    .slice(workflow.indexOf('\njobs:\n'))
    .split(/^(?= {2}[a-z][a-z0-9-]*:$)/m)
    .slice(1)
    .map((block) => ({ name: block.slice(2, block.indexOf(':')), block }));

const conditionOf = (block: string, indent: number): string => {
  const margin = ' '.repeat(indent);
  const multiline = new RegExp(`^${margin}if: \\|\\n((?:${margin} {2}.*\\n)+)`, 'm').exec(block);
  const inline = new RegExp(`^${margin}if: ([^|\\n].*)$`, 'm').exec(block);
  return (multiline?.[1] ?? inline?.[1] ?? 'true').replace(/\s+/g, ' ');
};

const auditStepsOf = (block: string): string[] =>
  block.split(/^(?= {6}- )/m).filter((step) => step.includes(TRIVY));

const settingsOf = (step: string): string => step.slice(step.indexOf(TRIVY)).trim();

const needsOf = (block: string): string => /^ {4}needs: (.*)$/m.exec(block)?.[1] ?? '';

const APPS = [
  {
    workflow: readFileSync('../.github/workflows/ci-cd-mobile.yml', 'utf8'),
    app: 'museum-frontend',
    events: ['pull_request', 'push', 'workflow_dispatch'],
  },
  {
    workflow: readFileSync('../.github/workflows/ci-cd-backend.yml', 'utf8'),
    app: 'museum-backend',
    events: ['pull_request', 'push', 'workflow_dispatch'],
  },
  {
    workflow: readFileSync('../.github/workflows/ci-cd-web.yml', 'utf8'),
    app: 'museum-web',
    events: ['pull_request', 'push'],
  },
];

describe.each(APPS)('NUIT-AUDIT-1 · $app', ({ workflow, app, events }) => {
  const jobs = jobsOf(workflow);
  const job = (name: string): string => jobs.find((j) => j.name === name)?.block ?? '';
  const quality = job('quality');
  const audit = job(AUDIT_JOB);
  const [gateStep = ''] = auditStepsOf(quality);
  const [nightStep = ''] = auditStepsOf(audit);

  const runs = (block: string, indent: number, event: string): boolean =>
    evaluateGithubCondition(
      conditionOf(block, indent).replace(
        /needs\.changes\.outputs\.[a-z]+/g,
        event === 'schedule' ? "'false'" : "'true'",
      ),
      { event },
    );

  it('NUIT-AUDIT-1 · la nuit, une faille ne saute aucun test', () => {
    expect(auditStepsOf(audit)).toHaveLength(1);
    expect(runs(audit, 4, 'schedule')).toBe(true);
    expect(runs(quality, 4, 'schedule')).toBe(true);
    expect(auditStepsOf(quality)).toHaveLength(1);
    expect(runs(gateStep, 8, 'schedule')).toBe(false);
    expect(jobs.filter(({ block }) => needsOf(block).includes(AUDIT_JOB))).toEqual([]);
  });

  it('NUIT-AUDIT-1 · l’audit de nuit ne dépend de rien et rougit le run', () => {
    expect(audit).toContain(TRIVY);
    expect(audit).not.toContain('needs:');
    expect(audit).not.toContain('continue-on-error');
    expect(conditionOf(nightStep, 8)).toBe('true');
  });

  it.each(events)('NUIT-AUDIT-1 · sur %s, quality joue l’audit et lui seul', (event) => {
    expect(auditStepsOf(audit)).toHaveLength(1);
    expect(runs(audit, 4, event)).toBe(false);
    expect(runs(quality, 4, event)).toBe(true);
    expect(runs(gateStep, 8, event)).toBe(true);
    expect(gateStep).not.toContain('continue-on-error');
  });

  it('NUIT-AUDIT-1 · les deux audits ont les mêmes réglages', () => {
    expect(settingsOf(nightStep)).toBe(settingsOf(gateStep));
    expect(settingsOf(gateStep)).toMatch(/^uses: aquasecurity\/trivy-action@[0-9a-f]{40}/);
    expect(gateStep).toContain(`scan-ref: ${app}\n`);
    expect(gateStep).toContain('scanners: vuln\n');
    expect(gateStep).toContain('severity: HIGH,CRITICAL\n');
    expect(gateStep).toContain("exit-code: '1'\n");
    expect(gateStep).toContain('ignore-unfixed: true\n');
    expect(gateStep).toMatch(/trivyignores: \S*\.trivyignore/);
  });
});
