/**
 * Default configuration values for Ralph Wiggum.
 *
 * These are the fallback values when a project's ralph.config.ts
 * doesn't specify certain fields. Tuned from production experience
 * with the full-stack-template.
 */

import type { RalphConfig } from './schema.js';

/**
 * Default per-phase resource limits.
 * Keys are phase numbers (1 = planning, 2 = implementation, 3 = verification).
 * Phase 0 (scaffolding) is deterministic bash and has no LLM limits.
 */
export const DEFAULT_PHASE_LIMITS: Record<string, { maxTurns: number; budget: number; timeout: number; watchdog: number }> = {
  '1': { maxTurns: 25, budget: 2.00, timeout: 1800, watchdog: 300 },
  '2': { maxTurns: 80, budget: 8.00, timeout: 3600, watchdog: 600 },
  '3': { maxTurns: 30, budget: 3.00, timeout: 900,  watchdog: 300 },
};

/** Default paths for Ralph artifacts and commands */
export const DEFAULT_PATHS = {
  artifacts: '.beads/artifacts',
  commands: '.claude/commands',
  references: '.claude/references',
} as const;

/**
 * Resolve infrastructure commands from a preset name.
 * Returns start/stop/health commands for well-known infrastructure stacks.
 */
export function resolveInfraPreset(
  preset: string,
  packageManager: string,
): { startCommand?: string; stopCommand?: string; healthCommand?: string } {
  const pmx = packageManager === 'bun' ? 'bunx' :
               packageManager === 'pnpm' ? 'pnpx' :
               'npx';

  switch (preset) {
    case 'supabase':
      return {
        startCommand: `${pmx} supabase start`,
        stopCommand: `${pmx} supabase stop`,
        healthCommand: `${pmx} supabase status`,
      };
    case 'docker-compose':
      return {
        startCommand: 'docker compose up -d',
        stopCommand: 'docker compose down',
        healthCommand: 'docker compose ps --filter status=running',
      };
    case 'none':
    default:
      return {};
  }
}

/**
 * Apply defaults to a parsed config, filling in phase limits and paths.
 * Called after Zod validation to ensure all fields have values.
 */
export function applyDefaults(config: RalphConfig): RalphConfig {
  // Apply default phase limits if not specified
  const phases = config.phases ?? { ...DEFAULT_PHASE_LIMITS };

  // Ensure all three phases have limits
  for (const p of ['1', '2', '3']) {
    if (!phases[p]) {
      phases[p] = DEFAULT_PHASE_LIMITS[p];
    }
  }

  // Apply default paths
  const paths = {
    artifacts: config.paths?.artifacts ?? DEFAULT_PATHS.artifacts,
    commands: config.paths?.commands ?? DEFAULT_PATHS.commands,
    references: config.paths?.references ?? DEFAULT_PATHS.references,
  };

  // Resolve infrastructure preset into commands
  let infrastructure = config.infrastructure;
  if (infrastructure?.preset && !infrastructure.startCommand) {
    const presetCommands = resolveInfraPreset(infrastructure.preset, config.packageManager);
    infrastructure = {
      ...infrastructure,
      startCommand: infrastructure.startCommand ?? presetCommands.startCommand,
      stopCommand: infrastructure.stopCommand ?? presetCommands.stopCommand,
      healthCommand: infrastructure.healthCommand ?? presetCommands.healthCommand,
    };
  }

  return {
    ...config,
    phases,
    paths,
    infrastructure,
  };
}
