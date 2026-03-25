/**
 * CLI command: ralph orchestrate
 *
 * Agent SDK execution engine for Ralph phases.
 * Executes phase prompts via the Claude Agent SDK with NDJSON output.
 *
 * Called by the bash engine (ralph-state.sh run_phase) — not typically
 * invoked directly by users.
 *
 * CLI:
 *   ralph orchestrate \
 *     --prompt-file /tmp/ralph-phase-2-bead-abc.md \
 *     --max-turns 80 \
 *     --max-budget 8.00 \
 *     --sandbox-settings '{"sandbox":{...}}' \
 *     [--resume-session <session-id>]
 *
 * Exit codes: 0=success, 1=error, 2=rate-limit/overloaded
 */

import { Command } from 'commander';
import { readFileSync } from 'node:fs';

// ---------------------------------------------------------------------------
// NDJSON event emitters
// ---------------------------------------------------------------------------

interface NdjsonEvent {
  event: string;
  ts: string;
  [key: string]: unknown;
}

function emit(ev: NdjsonEvent): void {
  process.stdout.write(JSON.stringify(ev) + '\n');
}

function emitTool(name: string, inputExcerpt: string): void {
  emit({ event: 'tool', name, input: inputExcerpt, ts: new Date().toISOString() });
}

function emitText(content: string): void {
  emit({ event: 'text', content, ts: new Date().toISOString() });
}

function emitSession(id: string): void {
  emit({ event: 'session', id, ts: new Date().toISOString() });
}

function emitResult(
  status: 'success' | 'error' | 'rate_limit' | 'budget_exceeded' | 'max_turns',
  extra: Record<string, unknown> = {},
): void {
  emit({ event: 'result', status, ...extra, ts: new Date().toISOString() });
}

// ---------------------------------------------------------------------------
// Research spiral detection — tool classification
// ---------------------------------------------------------------------------

/** Tools that only read/search and don't produce implementation progress */
const READ_ONLY_TOOLS = new Set([
  'Read',
  'Glob',
  'Grep',
  'WebSearch',
  'WebFetch',
  'ListMcpResourcesTool',
  'ReadMcpResourceTool',
]);

/** MCP tools from the Ref server are also read-only */
function isReadOnlyTool(name: string): boolean {
  return READ_ONLY_TOOLS.has(name) || name.startsWith('mcp__Ref__');
}

/** Consecutive read-only calls before emitting a spiral warning */
const SPIRAL_THRESHOLD = 12;

function emitSpiralWarning(count: number, lastTool: string): void {
  emit({ event: 'spiral_warning', count, last_tool: lastTool, ts: new Date().toISOString() });
}

function emitHeartbeat(): void {
  emit({ event: 'heartbeat', ts: new Date().toISOString() });
}

// ---------------------------------------------------------------------------
// Truncate helper — keep NDJSON lines manageable
// ---------------------------------------------------------------------------

function truncate(value: unknown, maxLen = 200): string {
  const str = typeof value === 'string' ? value : JSON.stringify(value) ?? '';
  return str.length > maxLen ? str.slice(0, maxLen) + '...' : str;
}

// ---------------------------------------------------------------------------
// Agent SDK execution
// ---------------------------------------------------------------------------

interface OrchestrateOptions {
  promptFile: string;
  maxTurns: number;
  maxBudget: number;
  sandboxSettings: string;
  resumeSession?: string;
}

async function runWithAgentSdk(args: OrchestrateOptions): Promise<number> {
  const { query } = await import('@anthropic-ai/claude-agent-sdk');

  const promptContent = readFileSync(args.promptFile, 'utf-8');

  // Parse sandbox settings to extract sandbox and permissions
  let parsedSettings: Record<string, unknown> = {};
  try {
    parsedSettings = JSON.parse(args.sandboxSettings);
  } catch {
    // If parsing fails, proceed without sandbox settings
  }

  const startTime = Date.now();

  // Spiral detection state — counts consecutive read-only tool calls
  let consecutiveReadOnly = 0;

  const q = query({
    prompt: promptContent,
    options: {
      maxTurns: args.maxTurns,
      maxBudgetUsd: args.maxBudget,
      permissionMode: 'bypassPermissions',
      allowDangerouslySkipPermissions: true,
      // Pass sandbox settings through
      ...(parsedSettings.sandbox ? { sandbox: parsedSettings.sandbox as Record<string, unknown> } : {}),
      // Pass settings if present (contains permissions.allow etc.)
      ...(args.sandboxSettings !== '{}' ? { settings: args.sandboxSettings } : {}),
      // Resume support
      ...(args.resumeSession ? { resume: args.resumeSession } : {}),
      // Hook into tool usage for observability
      hooks: {
        PostToolUse: [
          {
            timeout: 5,
            hooks: [
              async (input: Record<string, unknown>) => {
                const toolInput = (input.tool_input ?? {}) as Record<string, unknown>;
                const toolName = String(input.tool_name ?? '');
                emitTool(
                  toolName,
                  truncate(toolInput.command ?? toolInput.file_path ?? toolInput.pattern ?? toolInput.query ?? ''),
                );

                // Spiral detection: track consecutive read-only tool calls
                if (isReadOnlyTool(toolName)) {
                  consecutiveReadOnly++;
                  if (consecutiveReadOnly >= SPIRAL_THRESHOLD) {
                    emitSpiralWarning(consecutiveReadOnly, toolName);
                  }
                } else {
                  consecutiveReadOnly = 0;
                }

                return { continue: true };
              },
            ],
          },
        ],
      },
    },
  });

  // Heartbeat timer — keeps output file mtime fresh during long thinking phases
  const heartbeatInterval = setInterval(emitHeartbeat, 60_000);

  // Stream messages from the query
  let sessionId = '';
  let turns = 0;
  let cost = 0;
  let exitCode = 1;

  try {
    for await (const msg of q) {
      if (msg.type === 'assistant' && msg.message?.content) {
        // Extract text from assistant messages
        const content = msg.message.content;
        if (typeof content === 'string') {
          emitText(truncate(content, 300));
        } else if (Array.isArray(content)) {
          for (const block of content) {
            if (typeof block === 'object' && block !== null && 'text' in block) {
              emitText(truncate((block as { text: string }).text, 300));
            }
          }
        }
      }

      if (msg.type === 'result') {
        sessionId = msg.session_id ?? '';
        turns = msg.num_turns ?? 0;
        cost = msg.total_cost_usd ?? 0;
        const durationMs = Date.now() - startTime;

        if (sessionId) {
          emitSession(sessionId);
        }

        if (msg.subtype === 'success') {
          emitResult('success', { turns, cost, duration_ms: durationMs });
          exitCode = 0;
          break;
        }

        if (msg.subtype === 'error_max_turns') {
          emitResult('max_turns', { turns, cost, duration_ms: durationMs });
          exitCode = 1;
          break;
        }

        if (msg.subtype === 'error_max_budget_usd') {
          emitResult('budget_exceeded', { turns, cost, duration_ms: durationMs });
          exitCode = 1;
          break;
        }

        // Check for rate limit / overloaded errors
        const errors = (msg as { errors?: string[] }).errors ?? [];
        const isRateLimit = errors.some(
          (e) => /rate.?limit|overloaded_error|hit your limit|resets.*America/i.test(e),
        );
        if (isRateLimit) {
          emitResult('rate_limit', { turns, cost, duration_ms: durationMs, errors });
          exitCode = 2;
          break;
        }

        // Generic error
        emitResult('error', { turns, cost, duration_ms: durationMs, errors });
        exitCode = 1;
        break;
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const isRateLimit = /rate.?limit|overloaded_error|hit your limit/i.test(errMsg);
    emitResult(isRateLimit ? 'rate_limit' : 'error', {
      turns,
      cost,
      duration_ms: Date.now() - startTime,
      errors: [errMsg],
    });
    exitCode = isRateLimit ? 2 : 1;
  } finally {
    clearInterval(heartbeatInterval);
  }

  // If the loop ended without hitting a result message, emit an error
  if (exitCode === 1 && turns === 0) {
    emitResult('error', { turns, cost, duration_ms: Date.now() - startTime, errors: ['unexpected end of query'] });
  }

  return exitCode;
}

// ---------------------------------------------------------------------------
// Commander command
// ---------------------------------------------------------------------------

export const orchestrateCommand = new Command('orchestrate')
  .description('Execute a phase prompt via the Claude Agent SDK (internal)')
  .requiredOption('--prompt-file <path>', 'Path to prompt file')
  .option('--max-turns <n>', 'Maximum conversation turns', '80')
  .option('--max-budget <usd>', 'Maximum budget in USD', '8.00')
  .option('--sandbox-settings <json>', 'Sandbox/permissions JSON string', '{}')
  .option('--resume-session <id>', 'Session ID to resume')
  .action(async (opts: {
    promptFile: string;
    maxTurns: string;
    maxBudget: string;
    sandboxSettings: string;
    resumeSession?: string;
  }) => {
    const exitCode = await runWithAgentSdk({
      promptFile: opts.promptFile,
      maxTurns: parseInt(opts.maxTurns, 10),
      maxBudget: parseFloat(opts.maxBudget),
      sandboxSettings: opts.sandboxSettings,
      resumeSession: opts.resumeSession,
    });
    process.exit(exitCode);
  });
