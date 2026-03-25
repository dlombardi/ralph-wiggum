#!/usr/bin/env node
/**
 * QA Harness CLI - Command-line interface for Phase 3 verification
 *
 * Reads default ports/endpoints from ralph.config.ts, with CLI overrides.
 *
 * Usage:
 *   ralph qa run --local --checklist=<path> --bead-id=<id>
 *
 * Options:
 *   --local             Use local dev servers (required)
 *   --checklist         Path to qa-checklist.json (required)
 *   --bead-id           Bead ID for artifact output (required)
 *   --iteration         Current iteration 1-3 (default: 1)
 *   --scenario          Override seed scenario
 *   --headed            Run browser in headed mode (default: headless)
 *   --timeout           Timeout in seconds (default: 300)
 *   --skip-seed         Skip database seeding
 *   --skip-reset        Skip database reset
 *   --web-port          Override web server port
 *   --api-port          Override API server port
 *   --no-wait           Skip waiting for server readiness
 *   --help              Show this help message
 */

import { runQAHarness } from './qa-harness.js';
import { existsSync } from 'node:fs';

interface ParsedArgs {
  previewUrl?: string;
  checklist?: string;
  beadId?: string;
  iteration: number;
  scenario?: string;
  headed: boolean;
  timeout: number;
  skipSeed: boolean;
  skipReset: boolean;
  apiUrl?: string;
  local: boolean;
  localSupabase: boolean;
  webPort?: number;
  apiPort?: number;
  waitForServers: boolean;
  help: boolean;
}

function parseArgs(args: string[]): ParsedArgs {
  const result: ParsedArgs = {
    iteration: 1,
    headed: false,
    timeout: 300,
    skipSeed: false,
    skipReset: false,
    local: false,
    localSupabase: false,
    waitForServers: true,
    apiUrl: process.env.QA_API_URL,
    help: false,
  };

  let skipResetExplicit = false;
  let scenarioExplicit = false;
  let localSupabaseExplicit = false;

  for (const arg of args) {
    if (arg === '--help' || arg === '-h') {
      result.help = true;
    } else if (arg === '--headed') {
      result.headed = true;
    } else if (arg === '--skip-seed') {
      result.skipSeed = true;
    } else if (arg === '--skip-reset') {
      result.skipReset = true;
      skipResetExplicit = true;
    } else if (arg === '--local') {
      result.local = true;
    } else if (arg === '--local-supabase') {
      result.localSupabase = true;
      localSupabaseExplicit = true;
    } else if (arg === '--no-local-supabase') {
      result.localSupabase = false;
      localSupabaseExplicit = true;
    } else if (arg === '--no-wait') {
      result.waitForServers = false;
    } else if (arg.startsWith('--preview-url=')) {
      result.previewUrl = arg.slice('--preview-url='.length);
    } else if (arg.startsWith('--checklist=')) {
      result.checklist = arg.slice('--checklist='.length);
    } else if (arg.startsWith('--bead-id=')) {
      result.beadId = arg.slice('--bead-id='.length);
    } else if (arg.startsWith('--iteration=')) {
      result.iteration = parseInt(arg.slice('--iteration='.length), 10) || 1;
    } else if (arg.startsWith('--scenario=')) {
      result.scenario = arg.slice('--scenario='.length);
      scenarioExplicit = true;
    } else if (arg.startsWith('--timeout=')) {
      result.timeout = parseInt(arg.slice('--timeout='.length), 10) || 300;
    } else if (arg.startsWith('--api-url=')) {
      result.apiUrl = arg.slice('--api-url='.length);
    } else if (arg.startsWith('--web-port=')) {
      result.webPort = parseInt(arg.slice('--web-port='.length), 10);
    } else if (arg.startsWith('--api-port=')) {
      result.apiPort = parseInt(arg.slice('--api-port='.length), 10);
    }
  }

  // Apply local mode defaults
  if (result.local) {
    const webPort = result.webPort ?? 3000;
    const apiPort = result.apiPort ?? 3001;

    result.previewUrl = result.previewUrl ?? `http://localhost:${webPort}`;
    result.apiUrl = result.apiUrl ?? `http://localhost:${apiPort}`;

    if (!localSupabaseExplicit) {
      result.localSupabase = true;
    }

    if (!skipResetExplicit) {
      result.skipReset = !result.localSupabase;
    }

    if (!scenarioExplicit) {
      result.scenario = 'default';
    }
  }

  return result;
}

function printHelp(): void {
  console.log(`
QA Harness - Automated verification for Ralph Wiggum

Usage:
  ralph qa run --local --checklist=<path> --bead-id=<id>

Required:
  --local               Use local dev servers (required)
  --checklist=<path>    Path to qa-checklist.json artifact
  --bead-id=<id>        Bead ID for artifact output

Optional:
  --iteration=<n>       Current iteration 1-3 (default: 1)
  --scenario=<name>     Override seed scenario
  --headed              Run browser in headed mode (default: headless)
  --timeout=<seconds>   Timeout in seconds (default: 300)
  --skip-seed           Skip database seeding
  --skip-reset          Skip database reset
  --api-url=<url>       Override API URL (or set QA_API_URL env var)
  --web-port=<port>     Override web server port (default: from config)
  --api-port=<port>     Override API server port (default: from config)
  --no-wait             Skip waiting for server readiness
  --no-local-supabase   Disable local Supabase (implies --skip-reset)
  --help, -h            Show this help message
`);
}

export async function runHarnessCli(argv: string[]): Promise<void> {
  const args = parseArgs(argv);

  if (args.help) {
    printHelp();
    process.exit(0);
  }

  // Validate required arguments
  const errors: string[] = [];

  if (!args.local) {
    errors.push('Missing required argument: --local (local mode is required)');
  }

  if (!args.checklist) {
    errors.push('Missing required argument: --checklist');
  } else if (!existsSync(args.checklist)) {
    errors.push(`Checklist file not found: ${args.checklist}`);
  }

  if (!args.beadId) {
    errors.push('Missing required argument: --bead-id');
  }

  if (args.iteration < 1 || args.iteration > 3) {
    errors.push('Iteration must be between 1 and 3');
  }

  if (errors.length > 0) {
    console.error('Error:');
    errors.forEach((e) => console.error(`  ${e}`));
    console.error('\nRun with --help for usage information.');
    process.exit(1);
  }

  const result = await runQAHarness({
    previewUrl: args.previewUrl!,
    checklistPath: args.checklist!,
    beadId: args.beadId!,
    iteration: args.iteration,
    scenario: args.scenario,
    headless: !args.headed,
    timeout: args.timeout * 1000,
    skipSeed: args.skipSeed,
    skipReset: args.skipReset,
    apiUrl: args.apiUrl,
    local: args.local,
    localSupabase: args.localSupabase,
    waitForServers: args.waitForServers,
    // Config-driven values (set by ralph qa run wrapper via env vars)
    healthEndpoint: process.env.RALPH_HEALTH_ENDPOINT,
    packageManagerRunner: process.env.RALPH_PKG_MANAGER_RUNNER,
    devCommand: process.env.RALPH_DEV_CMD,
  });

  process.exit(result.success ? 0 : 1);
}
