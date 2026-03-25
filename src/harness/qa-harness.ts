/**
 * QA Harness - Core automation for Phase 3 verification
 *
 * Orchestrates the full verification cycle using a pipeline convention:
 * 0. Wait for local servers (local mode)
 * 1. Health check preview URL
 * 2. Reset database to clean state
 * 3. Seed with test data
 * 4. Run Playwright verification
 * 5. Generate structured report
 * 6. Reset database (cleanup on success)
 */

import type { SeedResult } from './seed-preview.js';
import type { ServersStatus } from './server-checker.js';
import type { ActionResult } from './step-executor.js';
import type { QAReport } from './types.js';
import {
  createInitialContext,
  contextToResult,
  runPipeline,
  waitServersStep,
  healthCheckStep,
  databaseResetStep,
  seedDatabaseStep,
  runVerificationsStep,
  generateReportStep,
  cleanupStep,
} from './pipeline/index.js';

export interface QAHarnessConfig {
  /** Web app URL (localhost in local mode) */
  previewUrl: string;
  /** Path to qa-checklist.json artifact */
  checklistPath: string;
  /** Seed scenario name (optional, uses checklist default if not provided) */
  scenario?: string;
  /** Run browser in headless mode (default: true) */
  headless?: boolean;
  /** Timeout in milliseconds (default: 300000 / 5 min) */
  timeout?: number;
  /** Bead ID for artifact output */
  beadId: string;
  /** Current iteration (1-3) */
  iteration: number;
  /** Skip database seeding (for local testing without DB) */
  skipSeed?: boolean;
  /** Skip database reset (for local testing without linked Supabase project) */
  skipReset?: boolean;
  /** Separate API URL - if not provided, uses previewUrl */
  apiUrl?: string;
  /** Whether running in local mode (affects behavior and defaults) */
  local?: boolean;
  /** Whether to wait for local servers to be ready (default: true) */
  waitForServers?: boolean;
  /** Use local Supabase stack (Docker) instead of linked remote project */
  localSupabase?: boolean;
  /** Health check endpoint path (default: '/api/health/live') */
  healthEndpoint?: string;
  /** Package manager runner for CLI commands like db reset (default: 'npx') */
  packageManagerRunner?: string;
  /** Dev command for error messages (default: 'npm run dev') */
  devCommand?: string;
}

export interface VerificationResult {
  name: string;
  status: 'pass' | 'fail' | 'skip';
  details?: string;
  screenshot?: string;
  duration: number;
}

/** Extended verification result with action-level details for JSON reports */
export interface VerificationResultJSON extends VerificationResult {
  /** Verification ID, e.g., "QA001" */
  id: string;
  /** Detailed results for each action */
  actionResults: ActionResult[];
}

export interface QAHarnessResult {
  success: boolean;
  serverCheck?: { status: ServersStatus; duration: number };
  healthCheck: { ok: boolean; error?: string; duration: number };
  dbReset: { success: boolean; error?: string; duration: number };
  seed: SeedResult;
  verifications: VerificationResultJSON[];
  testSuite: { passed: boolean; output?: string };
  reportPath: string;
  totalDuration: number;
  /** JSON report object for programmatic access */
  report?: QAReport;
}

/**
 * Run the full QA harness verification cycle.
 *
 * Executes a pipeline of discrete steps, each handling one phase
 * of the verification process. Steps manage their own cleanup.
 */
export async function runQAHarness(config: QAHarnessConfig): Promise<QAHarnessResult> {
  console.log('QA Harness v1.2.0');
  console.log('================\n');
  console.log(`Mode: ${config.local ? 'LOCAL' : 'REMOTE'}`);
  console.log(`Preview URL: ${config.previewUrl}`);
  if (config.apiUrl) console.log(`API URL: ${config.apiUrl}`);
  console.log(`Checklist: ${config.checklistPath}`);
  console.log(`Iteration: ${config.iteration}/3\n`);

  // Pipeline steps in execution order
  const steps = [
    waitServersStep,
    healthCheckStep,
    databaseResetStep,
    seedDatabaseStep,
    runVerificationsStep,
    generateReportStep,
    cleanupStep,
  ];

  const ctx = createInitialContext(config);

  try {
    const finalCtx = await runPipeline(ctx, steps);
    return contextToResult(finalCtx);
  } catch (error) {
    console.error(`\nError: ${error instanceof Error ? error.message : String(error)}`);
    // Return partial results on error
    return contextToResult(ctx);
  }
}
