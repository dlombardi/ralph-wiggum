/**
 * Health Check Step - Verify API is responding
 *
 * Step 1 in the QA pipeline.
 * Performs health check with retries before proceeding with tests.
 */

import type { PipelineStep, PipelineContext } from '../types.js';
import { TIMEOUTS } from '../../utils/constants.js';

/**
 * Health check step.
 *
 * Calls /api/health/live endpoint with retry logic.
 * Uses apiUrl if provided, otherwise previewUrl.
 */
export const healthCheckStep: PipelineStep = {
  name: 'Health check',

  async execute(ctx: PipelineContext): Promise<PipelineContext> {
    const healthCheckUrl = ctx.config.apiUrl ?? ctx.config.previewUrl;
    const timeout = ctx.config.timeout ?? TIMEOUTS.HARNESS_DEFAULT;
    const endpoint = ctx.config.healthEndpoint ?? '/api/health/live';

    console.log('[1/6] Health check...');

    const result = await performHealthCheck(healthCheckUrl, endpoint, timeout);

    if (!result.ok) {
      throw new Error(`Health check failed: ${result.error}`);
    }

    console.log(`      OK (${result.duration}ms)\n`);

    return { ...ctx, healthCheck: result };
  },
};

/**
 * Perform health check with retry logic.
 *
 * @param apiUrl - Base API URL
 * @param endpoint - Health check endpoint path
 * @param timeout - Timeout per request in ms
 */
async function performHealthCheck(
  apiUrl: string,
  endpoint: string,
  timeout: number,
): Promise<{ ok: boolean; error?: string; duration: number }> {
  const start = Date.now();
  const healthUrl = `${apiUrl}${endpoint}`;

  const maxRetries = TIMEOUTS.HEALTH_MAX_RETRIES;
  const retryDelay = TIMEOUTS.HEALTH_RETRY_DELAY;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      const response = await fetch(healthUrl, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (response.ok) {
        return { ok: true, duration: Date.now() - start };
      }

      if (attempt < maxRetries) {
        console.log(`      Retry ${attempt}/${maxRetries} in ${retryDelay / 1000}s...`);
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
      }
    } catch (error) {
      if (attempt < maxRetries) {
        console.log(`      Retry ${attempt}/${maxRetries} in ${retryDelay / 1000}s...`);
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
      } else {
        return {
          ok: false,
          error: error instanceof Error ? error.message : String(error),
          duration: Date.now() - start,
        };
      }
    }
  }

  return {
    ok: false,
    error: 'Max retries exceeded',
    duration: Date.now() - start,
  };
}
