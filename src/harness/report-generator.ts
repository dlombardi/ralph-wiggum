/**
 * Report Generator - Create structured reports from verification results
 *
 * Supports both Markdown (legacy) and JSON (Ralph v2) formats.
 */

import { writeFile } from 'node:fs/promises';
import type { VerificationResult } from './qa-harness.js';
import type { SeedResult } from './seed-preview.js';
import type { QAReport, QAChecklist, CheckResult } from './types.js';
import type { ActionResult } from './step-executor.js';
import { formatAction } from './step-executor.js';

export interface ReportConfig {
  outputPath: string;
  beadId: string;
  previewUrl: string;
  iteration: number;
  healthCheck: { ok: boolean; error?: string; duration: number };
  seed: SeedResult;
  verifications: VerificationResult[];
  testSuite: { passed: boolean; output?: string };
}

/**
 * Generate qa-report.md from verification results
 */
export async function generateReport(config: ReportConfig): Promise<void> {
  const now = new Date();
  const timestamp = now.toISOString().replace('T', ' ').slice(0, 16);

  const passedCount = config.verifications.filter((v) => v.status === 'pass').length;
  const totalCount = config.verifications.length;
  const allPassed = passedCount === totalCount;
  const overallStatus = allPassed ? 'PASS' : 'FAIL';

  const report = `# QA Report: ${config.beadId}

**Bead ID:** ${config.beadId}
**Report Date:** ${timestamp}
**Iteration:** ${config.iteration}/3
**Preview URL:** ${config.previewUrl}

---

## Summary

| Category | Status | Details |
|----------|--------|---------|
| **Overall** | ${overallStatus} | ${passedCount}/${totalCount} verifications passed |
| **Health Check** | ${config.healthCheck.ok ? 'PASS' : 'FAIL'} | ${config.healthCheck.ok ? `${config.healthCheck.duration}ms` : config.healthCheck.error} |
| **Seed** | ${config.seed.success ? 'PASS' : 'FAIL'} | Scenario: ${config.seed.scenario} |
| **Test Suite** | ${config.testSuite.passed ? 'PASS' : 'PENDING'} | ${config.testSuite.output ?? 'Not run'} |

---

## Verification Results

${config.verifications.map((v) => formatVerificationResult(v)).join('\n\n')}

---

## Environment Details

- **Preview URL:** ${config.previewUrl}
- **Seed Scenario:** ${config.seed.scenario}
- **Browser:** Chromium (Playwright)
- **Timestamp:** ${now.toISOString()}

---

## Conclusion

${generateConclusion(config, allPassed)}

---

## Next Steps

${generateNextSteps(config.beadId, config.iteration, allPassed)}
`;

  await writeFile(config.outputPath, report, 'utf-8');
}

function formatVerificationResult(v: VerificationResult): string {
  const statusBadge = v.status === 'pass' ? 'PASS' : 'FAIL';
  let result = `### ${v.name}

**Status:** ${statusBadge}
**Duration:** ${v.duration}ms`;

  if (v.details) {
    result += `

**Details:**
${v.details}`;
  }

  if (v.screenshot) {
    result += `

**Screenshot:** \`${v.screenshot}\``;
  }

  return result;
}

function generateConclusion(config: ReportConfig, allPassed: boolean): string {
  if (allPassed) {
    return 'All verifications passed. Ready for merge.';
  }

  const failures = config.verifications.filter((v) => v.status === 'fail');
  const failureList = failures.map((f) => `- ${f.name}: ${f.details ?? 'Failed'}`).join('\n');

  return `**Issues Found:**
${failureList}

**Recommended Actions:**
- Review the failed verifications above
- Check the screenshots for visual context
- Fix the identified issues and re-run QA`;
}

function generateNextSteps(beadId: string, iteration: number, allPassed: boolean): string {
  if (allPassed) {
    return `\`\`\`bash
bd close ${beadId} --reason "QA passed - all verifications successful"
bd label add ${beadId} qa:passed
\`\`\``;
  }

  if (iteration >= 3) {
    return `Max iterations reached. Escalating to human review.

\`\`\`bash
bd label add ${beadId} needs-human
bd update ${beadId} --note "Max iterations (3) reached, escalating to human review"
\`\`\``;
  }

  return `Return to Phase 2 for iteration ${iteration + 1}:

\`\`\`
HANDOFF TO: <original-builder-skill>
PHASE: 2 (Implementation - Iteration ${iteration + 1})
BEAD: ${beadId}
CONTEXT: QA failed on iteration ${iteration}, see qa-report.md
TASK: Fix issues identified in this report
FILES: .beads/artifacts/${beadId}/qa-report.md
\`\`\``;
}

// ============================================
// JSON REPORT GENERATOR (Ralph v2)
// ============================================

/**
 * Extended verification result with action-level details for JSON reports
 */
export interface VerificationResultWithActions extends VerificationResult {
  /** Verification ID, e.g., "QA001" */
  id: string;
  /** Detailed results for each action */
  actionResults: ActionResult[];
}

/**
 * Configuration for JSON report generation
 */
export interface JSONReportConfig {
  /** Output path for qa-report.json */
  outputPath: string;
  /** Bead ID */
  beadId: string;
  /** Web app URL */
  previewUrl: string;
  /** API URL (if separate from web) */
  apiUrl?: string;
  /** Iteration number (1-3) */
  iteration: number;
  /** Health check result */
  healthCheck: { ok: boolean; error?: string; duration: number };
  /** Seed result */
  seed: { success: boolean; scenario: string; error?: string; duration: number };
  /** Verification results with action details */
  verifications: VerificationResultWithActions[];
  /** Whether running in local mode */
  localMode: boolean;
  /** Original checklist for status updates */
  inputChecklist: QAChecklist;
}

/**
 * Generate qa-report.json from verification results
 */
export async function generateJSONReport(config: JSONReportConfig): Promise<QAReport> {
  const passedCount = config.verifications.filter((v) => v.status === 'pass').length;
  const failedCount = config.verifications.filter((v) => v.status === 'fail').length;
  const totalDuration = config.verifications.reduce((sum, v) => sum + v.duration, 0);

  // Convert verification results to CheckResult format
  const results: CheckResult[] = config.verifications.map((v) => ({
    id: v.id,
    description: v.name,
    status: v.status === 'pass' ? 'passed' : v.status === 'fail' ? 'failed' : 'skipped',
    duration_ms: v.duration,
    actions_executed: v.actionResults.length,
    actions_passed: v.actionResults.filter((a) => a.success).length,
    action_results: v.actionResults.map((a) => ({
      action: formatAction(a.action),
      success: a.success,
      error: a.error,
      duration_ms: a.duration,
    })),
    error: v.status === 'fail' ? v.details : undefined,
    screenshot: v.screenshot,
  }));

  // Build updated checklist with status changes
  const updatedChecklist: QAChecklist = {
    ...config.inputChecklist,
    checklist: config.inputChecklist.checklist.map((item) => {
      const result = config.verifications.find((v) => v.id === item.id);
      return {
        ...item,
        status: result
          ? result.status === 'pass'
            ? 'passed'
            : 'failed'
          : item.status,
      };
    }),
  };

  const report: QAReport = {
    bead_id: config.beadId,
    created_at: new Date().toISOString(),
    iteration: config.iteration,
    status: passedCount === config.verifications.length ? 'passed' : 'failed',
    summary: {
      total_checks: config.verifications.length,
      passed_checks: passedCount,
      failed_checks: failedCount,
      total_duration_ms: totalDuration,
    },
    health_check: {
      status: config.healthCheck.ok ? 'passed' : 'failed',
      duration_ms: config.healthCheck.duration,
      error: config.healthCheck.error,
    },
    seed: {
      status: config.seed.success ? 'passed' : 'failed',
      scenario: config.seed.scenario,
      duration_ms: config.seed.duration,
      error: config.seed.error,
    },
    results,
    environment: {
      preview_url: config.previewUrl,
      api_url: config.apiUrl,
      scenario: config.seed.scenario,
      local_mode: config.localMode,
    },
    updated_checklist: updatedChecklist,
  };

  await writeFile(config.outputPath, JSON.stringify(report, null, 2), 'utf-8');
  return report;
}
