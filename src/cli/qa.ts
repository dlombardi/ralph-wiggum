/**
 * CLI command: ralph qa
 *
 * Wraps the QA harness CLI with config-resolved defaults.
 * Reads ralph.config.ts to set health endpoint, ports, package manager, etc.
 *
 * Usage:
 *   ralph qa run --local --checklist=<path> --bead-id=<id>
 */

import { Command } from 'commander';
import { loadConfig } from '../config/resolver.js';
import { runHarnessCli } from '../harness/cli.js';

export const qaCommand = new Command('qa')
  .description('QA harness for automated verification')
  .option('--project-root <dir>', 'Project root directory', process.cwd());

qaCommand
  .command('run')
  .description('Run QA verification against local dev servers')
  .allowUnknownOption(true)
  .action(async (_opts: unknown, cmd: Command) => {
    const parentOpts = qaCommand.opts();
    const projectRoot = parentOpts.projectRoot;

    try {
      // Load config to set env vars for the harness
      const config = await loadConfig(projectRoot);

      // Map package manager to runner (npx, bunx, pnpx)
      const runnerMap: Record<string, string> = {
        npm: 'npx',
        bun: 'bunx',
        pnpm: 'pnpx',
        yarn: 'npx',
      };

      // Set config-driven env vars that the harness CLI reads
      process.env.RALPH_HEALTH_ENDPOINT = config.healthCheck.endpoint;
      process.env.RALPH_PKG_MANAGER_RUNNER = runnerMap[config.packageManager] ?? 'npx';
      process.env.RALPH_DEV_CMD = config.commands.dev;

      // Forward all args after "qa run" to the harness CLI
      const harnessArgs = cmd.parent?.args.slice(1) ?? [];
      await runHarnessCli(harnessArgs);
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });
