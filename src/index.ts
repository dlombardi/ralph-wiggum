/**
 * Ralph Wiggum — Autonomous development loop for Claude Code
 *
 * @example
 * ```typescript
 * // ralph.config.ts
 * import { defineConfig } from 'ralph-wiggum';
 *
 * export default defineConfig({
 *   packageManager: 'bun',
 *   ports: { web: 3000, api: 3001 },
 *   commands: {
 *     dev: 'bun run dev',
 *     test: 'bun run test',
 *     typecheck: 'bun run typecheck',
 *   },
 *   infrastructure: { preset: 'supabase' },
 *   taskProvider: 'beads_viewer',
 * });
 * ```
 */

export { RalphConfigSchema } from './config/schema.js';
export type { RalphConfig, RalphConfigInput } from './config/schema.js';
export { applyDefaults, DEFAULT_PHASE_LIMITS, DEFAULT_PATHS } from './config/defaults.js';

import type { RalphConfigInput } from './config/schema.js';

/**
 * Define a Ralph Wiggum configuration with type safety and IDE completion.
 * This is the primary entry point for project configs.
 *
 * @param config - Project-specific Ralph configuration
 * @returns The same config object (identity function for type inference)
 */
export function defineConfig(config: RalphConfigInput): RalphConfigInput {
  return config;
}
