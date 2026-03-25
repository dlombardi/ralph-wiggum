/**
 * Generate Report Step - Create JSON report of verification results
 *
 * Step 5 in the QA pipeline.
 * Generates structured JSON report and logs summary statistics.
 */

import { mkdir } from 'node:fs/promises';
import type { PipelineStep, PipelineContext } from '../types.js';
import type { QAReport } from '../../types.js';
import { generateJSONReport } from '../../report-generator.js';

/**
 * Generate report step.
 *
 * Creates artifact directory and generates JSON report with all
 * verification results. Logs pass/fail summary.
 */
export const generateReportStep: PipelineStep = {
  name: 'Generate report',

  async execute(ctx: PipelineContext): Promise<PipelineContext> {
    console.log('\n[5/6] Generating report...');

    // Ensure artifact directory exists
    const artifactDir = `.beads/artifacts/${ctx.config.beadId}`;
    await mkdir(artifactDir, { recursive: true });

    const reportPath = `${artifactDir}/qa-report.json`;

    // Generate structured JSON report
    const report = await generateJSONReport({
      outputPath: reportPath,
      beadId: ctx.config.beadId,
      previewUrl: ctx.config.previewUrl,
      apiUrl: ctx.config.apiUrl,
      iteration: ctx.config.iteration,
      healthCheck: ctx.healthCheck,
      seed: {
        success: ctx.seed.success,
        scenario: ctx.seed.scenario,
        duration: ctx.seed.duration,
        error: ctx.seed.error,
      },
      verifications: ctx.verifications,
      localMode: ctx.config.local ?? false,
      inputChecklist: ctx.rawChecklist!,
    });

    // Calculate and log summary
    const passedCount = ctx.verifications.filter((v) => v.status === 'pass').length;
    const totalCount = ctx.verifications.length;

    console.log(`\nSummary: ${passedCount}/${totalCount} passed`);
    console.log(`Report: ${reportPath}`);

    return {
      ...ctx,
      reportPath,
      // Type assertion needed: generateJSONReport and PipelineContext both use
      // z.infer<typeof QAReportSchema> but TS sees them as separate nominal types
      report: report as unknown as QAReport,
    };
  },
};
