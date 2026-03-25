/**
 * CLI command: ralph monitor
 *
 * Launches the Ralph monitoring dashboard using cmux.
 * Resolves config to set up correct paths and ports.
 *
 * Usage:
 *   ralph monitor
 */

import { Command } from 'commander';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveConfig } from '../config/resolver.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/** Package root (two levels up from dist/cli/) */
const PACKAGE_ROOT = resolve(__dirname, '..', '..');

export const monitorCommand = new Command('monitor')
  .description('Launch the Ralph Wiggum monitoring dashboard (requires cmux)')
  .option('--project-root <dir>', 'Project root directory', process.cwd())
  .action(async (opts: { projectRoot: string }) => {
    try {
      // Ensure config is resolved and cached
      await resolveConfig(opts.projectRoot);

      const scriptPath = resolve(PACKAGE_ROOT, 'engine', 'ralph-monitor.sh');

      const { execa } = await import('execa');
      const result = await execa(scriptPath, [], {
        stdio: 'inherit',
        env: {
          ...process.env,
          PROJECT_ROOT: opts.projectRoot,
          RALPH_PACKAGE_ROOT: PACKAGE_ROOT,
        },
        cwd: opts.projectRoot,
      });

      process.exit(result.exitCode ?? 0);
    } catch (err) {
      if (err && typeof err === 'object' && 'exitCode' in err) {
        process.exit((err as { exitCode: number }).exitCode);
      }
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });
