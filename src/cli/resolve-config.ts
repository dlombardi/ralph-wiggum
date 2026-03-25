/**
 * CLI command: ralph resolve-config
 *
 * Evaluates ralph.config.ts and outputs shell-sourceable RALPH_* variables.
 * Used by bash engine scripts to read configuration.
 *
 * Usage:
 *   ralph resolve-config           # Output to stdout (cached)
 *   ralph resolve-config --force   # Force re-resolution
 *   ralph resolve-config --json    # Output as JSON instead of shell vars
 */

import { Command } from 'commander';
import { resolveConfig, loadConfig } from '../config/resolver.js';

export const resolveConfigCommand = new Command('resolve-config')
  .description('Resolve ralph.config.ts and output shell-sourceable variables')
  .option('--force', 'Force re-resolution even if cache is fresh')
  .option('--json', 'Output as JSON instead of shell variables')
  .option('--project-root <dir>', 'Project root directory', process.cwd())
  .action(async (opts: { force?: boolean; json?: boolean; projectRoot: string }) => {
    try {
      if (opts.json) {
        // JSON mode: load config and output as JSON
        const config = await loadConfig(opts.projectRoot);
        process.stdout.write(JSON.stringify(config, null, 2) + '\n');
      } else {
        // Shell vars mode: resolve with caching
        const output = await resolveConfig(opts.projectRoot, opts.force);
        process.stdout.write(output);
      }
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });
