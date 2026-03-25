/**
 * Cleanup Step - Reset database after successful verification
 *
 * Step 6 in the QA pipeline.
 * Resets database to clean state after tests pass.
 * Skipped on failure to preserve state for debugging.
 */

import type { PipelineStep, PipelineContext } from '../types.js';
import { resetDatabase } from './database-reset.js';

/**
 * Cleanup step.
 *
 * Resets database after successful test run.
 * Skipped if tests failed (preserves state for debugging) or if skipReset is set.
 */
export const cleanupStep: PipelineStep = {
  name: 'Cleanup reset',

  shouldSkip(ctx: PipelineContext): boolean {
    // Skip if skipReset is configured
    if (ctx.config.skipReset) {
      return true;
    }

    // Skip if tests failed (preserve state for debugging)
    const passedCount = ctx.verifications.filter((v) => v.status === 'pass').length;
    const totalCount = ctx.verifications.length;
    const testsPassed = passedCount === totalCount;

    if (!testsPassed) {
      console.log('\n[6/6] Cleanup database reset... SKIPPED (tests failed, preserving state for debugging)');
      return true;
    }

    return false;
  },

  async execute(ctx: PipelineContext): Promise<PipelineContext> {
    console.log('\n[6/6] Cleanup database reset...');

    const useLocalSupabase = ctx.config.localSupabase ?? false;
    const cleanup = await resetDatabase(useLocalSupabase);

    if (cleanup.success) {
      console.log(`      OK (${cleanup.duration}ms)`);
    } else {
      // Warn but don't fail - cleanup is best-effort
      console.log(`      Warning: cleanup failed - ${cleanup.error}`);
    }

    // Return context unchanged - cleanup doesn't affect results
    return ctx;
  },
};
