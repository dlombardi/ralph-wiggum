/**
 * Pipeline convention types for QA Harness
 *
 * Defines core abstractions for the step-based pipeline execution:
 * - PipelineContext: Accumulated state passed through all steps
 * - PipelineStep: Interface for discrete, testable pipeline steps
 */

import type { Browser, Page } from '@playwright/test';
import type { QAHarnessConfig, QAHarnessResult, VerificationResultJSON } from '../qa-harness.js';
import type { ServersStatus } from '../server-checker.js';
import type { SeedResult } from '../seed-preview.js';
import type { TestSessionResponse } from '../session-injector.js';
import type { QAChecklist, QAReport } from '../types.js';

/**
 * Pipeline execution context - passed through all steps.
 *
 * Each step receives the context and returns an updated copy.
 * Context accumulates results and resources throughout pipeline execution.
 */
export interface PipelineContext {
  /** Original configuration */
  config: QAHarnessConfig;

  /** Pipeline start timestamp for duration tracking */
  startTime: number;

  // Results accumulated through steps
  serverCheck?: { status: ServersStatus; duration: number };
  healthCheck: { ok: boolean; error?: string; duration: number };
  dbReset: { success: boolean; error?: string; duration: number };
  seed: SeedResult;
  verifications: VerificationResultJSON[];
  reportPath: string;
  report?: QAReport;

  // Resources acquired during pipeline (managed by steps)
  browser?: Browser;
  page?: Page;
  testSession?: TestSessionResponse | null;
  rawChecklist?: QAChecklist;
}

/**
 * A discrete pipeline step.
 *
 * Steps are executed in sequence by the pipeline runner.
 * Each step takes context and returns updated context.
 */
export interface PipelineStep {
  /** Human-readable step name for logging */
  name: string;

  /** Execute the step, returning updated context */
  execute(ctx: PipelineContext): Promise<PipelineContext>;

  /** Optional: check if step should be skipped based on context/config */
  shouldSkip?(ctx: PipelineContext): boolean;
}

/**
 * Convert final pipeline context to QAHarnessResult.
 *
 * This function transforms the accumulated context into the
 * result format expected by callers of runQAHarness().
 */
export function contextToResult(ctx: PipelineContext): QAHarnessResult {
  const passedCount = ctx.verifications.filter((v) => v.status === 'pass').length;
  const totalCount = ctx.verifications.length;

  return {
    success: passedCount === totalCount,
    serverCheck: ctx.serverCheck,
    healthCheck: ctx.healthCheck,
    dbReset: ctx.dbReset,
    seed: ctx.seed,
    verifications: ctx.verifications,
    testSuite: { passed: passedCount === totalCount },
    reportPath: ctx.reportPath,
    totalDuration: Date.now() - ctx.startTime,
    report: ctx.report,
  };
}

/**
 * Create initial pipeline context from configuration.
 *
 * Initializes all result fields with default values.
 * Steps will populate these as the pipeline executes.
 */
export function createInitialContext(config: QAHarnessConfig): PipelineContext {
  return {
    config,
    startTime: Date.now(),
    healthCheck: { ok: false, duration: 0 },
    dbReset: { success: false, duration: 0 },
    seed: { success: false, scenario: '', duration: 0 },
    verifications: [],
    reportPath: '',
  };
}
