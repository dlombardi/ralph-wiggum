/**
 * CLI command: ralph run
 *
 * Resolves config, sets up RALPH_* environment variables,
 * then executes the bash queue processor (ralph-beads.sh).
 *
 * Usage:
 *   ralph run                  # Process bead queue continuously
 *   ralph run --single         # Process one bead and exit
 *   ralph run --bead <id>      # Process a specific bead by ID
 */

import { Command } from 'commander';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveConfig, loadConfig, configToShellVars } from '../config/resolver.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/** Package root (two levels up from dist/cli/) */
const PACKAGE_ROOT = resolve(__dirname, '..', '..');

export const runCommand = new Command('run')
  .description('Run the Ralph Wiggum bead processor')
  .option('--single', 'Process one bead and exit')
  .option('--bead <id>', 'Process a specific bead by ID')
  .option('--project-root <dir>', 'Project root directory', process.cwd())
  .option('--dry-run', 'Print what would be run without executing')
  .action(async (opts: { single?: boolean; bead?: string; projectRoot: string; dryRun?: boolean }) => {
    try {
      // Resolve config to set up env vars
      const config = await loadConfig(opts.projectRoot);
      const shellVars = configToShellVars(config);

      // Parse shell vars into env object
      const env = parseShellVarsToEnv(shellVars);

      // Build command args
      const scriptPath = resolve(PACKAGE_ROOT, 'engine', 'ralph-beads.sh');
      const args: string[] = [];
      if (opts.single) args.push('--single');
      if (opts.bead) args.push('--bead', opts.bead);

      if (opts.dryRun) {
        console.log('Would execute:');
        console.log(`  Script: ${scriptPath}`);
        console.log(`  Args: ${args.join(' ') || '(none)'}`);
        console.log(`  Env vars: ${Object.keys(env).length} RALPH_* variables`);
        return;
      }

      // Ensure config cache is written for bash scripts
      await resolveConfig(opts.projectRoot);

      // Execute the bash script with RALPH_* env vars
      const { execa } = await import('execa');
      const result = await execa(scriptPath, args, {
        stdio: 'inherit',
        env: {
          ...process.env,
          ...env,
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

/**
 * Parse shell variable assignments into a key-value env object.
 * Expects lines like: RALPH_FOO="bar"
 */
function parseShellVarsToEnv(shellVars: string): Record<string, string> {
  const env: Record<string, string> = {};

  for (const line of shellVars.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;

    const key = trimmed.slice(0, eqIndex);
    let value = trimmed.slice(eqIndex + 1);

    // Strip surrounding quotes
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
      // Unescape shell escapes
      value = value
        .replace(/\\"/g, '"')
        .replace(/\\\$/g, '$')
        .replace(/\\`/g, '`')
        .replace(/\\\\/g, '\\');
    }

    env[key] = value;
  }

  return env;
}
