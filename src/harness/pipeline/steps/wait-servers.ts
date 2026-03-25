/**
 * Wait Servers Step - Wait for local development servers to be ready
 *
 * Step 0 in the QA pipeline (local mode only).
 * Polls web and API servers until they respond or timeout.
 */

import type { PipelineStep, PipelineContext } from '../types.js';
import { waitForServers } from '../../server-checker.js';
import { TIMEOUTS } from '../../utils/constants.js';

/**
 * Wait for local servers step.
 *
 * Only executes in local mode when waitForServers is not explicitly disabled.
 * Polls both web and API servers until ready or timeout.
 */
export const waitServersStep: PipelineStep = {
  name: 'Wait for servers',

  shouldSkip(ctx: PipelineContext): boolean {
    // Skip if not in local mode or explicitly disabled
    return !ctx.config.local || ctx.config.waitForServers === false;
  },

  async execute(ctx: PipelineContext): Promise<PipelineContext> {
    console.log('[0/6] Waiting for local servers...');
    const start = Date.now();

    const apiUrl = ctx.config.apiUrl ?? ctx.config.previewUrl;
    const devCommand = ctx.config.devCommand ?? 'npm run dev';
    const serverStatus = await waitForServers(ctx.config.previewUrl, apiUrl, {
      timeout: TIMEOUTS.SERVER_READY,
      interval: TIMEOUTS.SERVER_POLL,
      verbose: true,
      healthEndpoint: ctx.config.healthEndpoint,
    });

    const duration = Date.now() - start;

    if (!serverStatus.allReady) {
      const errors: string[] = [];
      if (!serverStatus.web.ready) errors.push(`Web: ${serverStatus.web.error}`);
      if (!serverStatus.api.ready) errors.push(`API: ${serverStatus.api.error}`);
      throw new Error(`Local servers not ready. Run: ${devCommand}\n  ${errors.join('\n  ')}`);
    }

    console.log(`      OK (${duration}ms)\n`);

    return {
      ...ctx,
      serverCheck: { status: serverStatus, duration },
    };
  },
};
