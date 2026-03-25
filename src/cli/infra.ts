/**
 * CLI command: ralph infra
 *
 * Manages local development infrastructure (start/stop/status).
 * Uses the configured infrastructure commands from ralph.config.ts.
 *
 * Usage:
 *   ralph infra start   # Start local infrastructure
 *   ralph infra stop    # Stop local infrastructure
 *   ralph infra status  # Check infrastructure health
 */

import { Command } from 'commander';
import { loadConfig } from '../config/resolver.js';

export const infraCommand = new Command('infra')
  .description('Manage local development infrastructure')
  .option('--project-root <dir>', 'Project root directory', process.cwd());

infraCommand
  .command('start')
  .description('Start local development infrastructure')
  .action(async () => {
    const opts = infraCommand.opts();
    const config = await loadConfig(opts.projectRoot);

    const startCmd = config.infrastructure?.startCommand;
    if (!startCmd) {
      console.error('No infrastructure start command configured.');
      console.error('Set infrastructure.startCommand in ralph.config.ts');
      process.exit(1);
    }

    console.log(`Starting infrastructure: ${startCmd}`);
    const { execa } = await import('execa');
    try {
      await execa(startCmd, { stdio: 'inherit', shell: true, cwd: opts.projectRoot });
      console.log('Infrastructure started.');
    } catch (err) {
      console.error('Failed to start infrastructure:', err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });

infraCommand
  .command('stop')
  .description('Stop local development infrastructure')
  .action(async () => {
    const opts = infraCommand.opts();
    const config = await loadConfig(opts.projectRoot);

    const stopCmd = config.infrastructure?.stopCommand;
    if (!stopCmd) {
      console.error('No infrastructure stop command configured.');
      console.error('Set infrastructure.stopCommand in ralph.config.ts');
      process.exit(1);
    }

    console.log(`Stopping infrastructure: ${stopCmd}`);
    const { execa } = await import('execa');
    try {
      await execa(stopCmd, { stdio: 'inherit', shell: true, cwd: opts.projectRoot });
      console.log('Infrastructure stopped.');
    } catch (err) {
      console.error('Failed to stop infrastructure:', err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });

infraCommand
  .command('status')
  .description('Check infrastructure health')
  .action(async () => {
    const opts = infraCommand.opts();
    const config = await loadConfig(opts.projectRoot);

    const healthCmd = config.infrastructure?.healthCommand;
    if (!healthCmd) {
      console.error('No infrastructure health command configured.');
      console.error('Set infrastructure.healthCommand in ralph.config.ts');
      process.exit(1);
    }

    const { execa } = await import('execa');
    try {
      const result = await execa(healthCmd, { shell: true, cwd: opts.projectRoot });
      console.log('Infrastructure status: healthy');
      if (result.stdout) console.log(result.stdout);
    } catch {
      console.log('Infrastructure status: unhealthy or not running');
      process.exit(1);
    }
  });
