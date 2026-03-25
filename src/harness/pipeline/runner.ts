/**
 * Pipeline Runner - Sequential step execution engine
 *
 * Executes pipeline steps in order, handling skip logic and error propagation.
 * Steps that fail throw errors which bubble up for cleanup handling.
 */

import type { PipelineContext, PipelineStep } from './types.js';

/**
 * Run pipeline steps in sequence, stopping on first error.
 *
 * @param ctx - Initial pipeline context
 * @param steps - Array of steps to execute in order
 * @returns Final context after all steps complete
 * @throws Error from any failed step (for cleanup handling)
 */
export async function runPipeline(
  ctx: PipelineContext,
  steps: PipelineStep[],
): Promise<PipelineContext> {
  let currentCtx = ctx;

  for (const step of steps) {
    // Check if step should be skipped
    if (step.shouldSkip?.(currentCtx)) {
      console.log(`  ${step.name}... SKIPPED`);
      continue;
    }

    try {
      currentCtx = await step.execute(currentCtx);
    } catch (error) {
      // Log error and rethrow for caller cleanup
      console.error(`\nError in ${step.name}: ${error instanceof Error ? error.message : String(error)}`);
      throw error;
    }
  }

  return currentCtx;
}
