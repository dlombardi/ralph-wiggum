/**
 * Pipeline Module - Barrel export for QA Harness pipeline convention
 *
 * Exports all pipeline components from a single entry point:
 * - Types and factory functions
 * - Pipeline runner
 * - All pipeline steps
 */

// Types and utilities
export {
  type PipelineContext,
  type PipelineStep,
  createInitialContext,
  contextToResult,
} from './types.js';

// Pipeline runner
export { runPipeline } from './runner.js';

// Pipeline steps (in execution order)
export { waitServersStep } from './steps/wait-servers.js';
export { healthCheckStep } from './steps/health-check.js';
export { databaseResetStep } from './steps/database-reset.js';
export { seedDatabaseStep } from './steps/seed-database.js';
export { runVerificationsStep } from './steps/run-verifications.js';
export { generateReportStep } from './steps/generate-report.js';
export { cleanupStep } from './steps/cleanup.js';
