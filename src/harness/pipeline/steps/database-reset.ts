/**
 * Database Reset Step - Reset database to clean state
 *
 * Step 2 in the QA pipeline.
 * Uses configured package manager runner to execute database reset CLI.
 */

import { spawn } from 'node:child_process';
import type { PipelineStep, PipelineContext } from '../types.js';

/**
 * Database reset step.
 *
 * Runs `<runner> supabase db reset` to restore database to migration state.
 * The runner (e.g., npx, bunx, pnpx) is configurable via QAHarnessConfig.
 * Supports both local Supabase stack and linked remote project.
 */
export const databaseResetStep: PipelineStep = {
  name: 'Database reset',

  shouldSkip(ctx: PipelineContext): boolean {
    return ctx.config.skipReset === true;
  },

  async execute(ctx: PipelineContext): Promise<PipelineContext> {
    console.log('[2/6] Resetting database...');

    const useLocalSupabase = ctx.config.localSupabase ?? false;
    const runner = ctx.config.packageManagerRunner ?? 'npx';
    const result = await resetDatabase(useLocalSupabase, runner);

    if (!result.success) {
      throw new Error(`Database reset failed: ${result.error}`);
    }

    console.log(`      OK (${result.duration}ms)\n`);

    return { ...ctx, dbReset: result };
  },
};

/**
 * Reset the database using Supabase CLI.
 *
 * @param useLocalSupabase - If true, resets local stack (no --linked flag)
 *                          If false, resets the linked remote project
 * @param runner - Package manager runner command (e.g., 'npx', 'bunx', 'pnpx')
 */
async function resetDatabase(
  useLocalSupabase: boolean,
  runner: string = 'npx',
): Promise<{ success: boolean; duration: number; error?: string }> {
  const start = Date.now();

  return new Promise((resolve) => {
    // Build command args based on target
    // --linked targets the linked remote project
    // Without --linked, it targets the local Supabase stack
    const args = useLocalSupabase
      ? ['supabase', 'db', 'reset', '--yes']
      : ['supabase', 'db', 'reset', '--linked', '--yes'];

    console.log(`  Using ${useLocalSupabase ? 'local' : 'linked remote'} Supabase stack`);

    const proc = spawn(runner, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      cwd: process.cwd(),
    });

    let stdout = '';
    let stderr = '';

    proc.stdout?.on('data', (data: Buffer) => {
      stdout += data.toString();
    });

    proc.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    proc.on('close', (code: number | null) => {
      const duration = Date.now() - start;
      if (code === 0) {
        resolve({ success: true, duration });
      } else {
        resolve({
          success: false,
          duration,
          error: stderr || stdout || `Exit code: ${code}`,
        });
      }
    });

    proc.on('error', (err: Error) => {
      resolve({
        success: false,
        duration: Date.now() - start,
        error: err.message,
      });
    });
  });
}

/**
 * Exported for reuse in cleanup step.
 */
export { resetDatabase };
