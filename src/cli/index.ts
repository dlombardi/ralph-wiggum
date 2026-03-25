/**
 * Ralph Wiggum CLI — main entry point
 *
 * Registers all subcommands and parses argv.
 * Invoked via `bin/ralph.js` → `dist/cli/index.js`.
 */

import { Command } from 'commander';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { initCommand } from './init.js';
import { runCommand } from './run.js';
import { monitorCommand } from './monitor.js';
import { resolveConfigCommand } from './resolve-config.js';
import { taskCommand } from './task.js';
import { qaCommand } from './qa.js';
import { infraCommand } from './infra.js';
import { upgradePromptsCommand } from './upgrade-prompts.js';
import { orchestrateCommand } from './orchestrate.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Read version from package.json
let version = '0.0.0';
try {
  const pkgPath = resolve(__dirname, '..', '..', 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
  version = pkg.version;
} catch {
  // Fallback version if package.json can't be read
}

const program = new Command()
  .name('ralph')
  .description('Ralph Wiggum — autonomous development loop for any project')
  .version(version);

// Register all subcommands
program.addCommand(initCommand);
program.addCommand(runCommand);
program.addCommand(monitorCommand);
program.addCommand(resolveConfigCommand);
program.addCommand(taskCommand);
program.addCommand(qaCommand);
program.addCommand(infraCommand);
program.addCommand(upgradePromptsCommand);
program.addCommand(orchestrateCommand);

// Parse and execute
program.parseAsync(process.argv).catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
