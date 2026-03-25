/**
 * Zod schema for ralph.config.ts
 *
 * Defines the contract that projects use to configure Ralph Wiggum.
 * Validated at config load time — invalid configs fail fast with clear errors.
 */

import { z } from 'zod';

/**
 * Phase configuration: per-phase resource limits.
 * Each phase gets its own turn count, budget, timeout, and watchdog threshold.
 */
const PhaseConfigSchema = z.object({
  /** Maximum conversation turns before stopping */
  maxTurns: z.number().int().positive(),
  /** Maximum spend in USD */
  budget: z.number().positive(),
  /** Hard timeout in seconds */
  timeout: z.number().int().positive(),
  /** Seconds of no output before watchdog kills the phase */
  watchdog: z.number().int().positive(),
});

/**
 * QA harness configuration.
 * Set to `false` to disable the QA harness entirely (Phase 3 falls back to
 * running commands.test + commands.typecheck).
 */
const QAConfigSchema = z.union([
  z.literal(false),
  z.object({
    /** API endpoint for seeding test data */
    seedEndpoint: z.string().default('/api/seed'),
    /** Default seed scenario name */
    defaultScenario: z.string().default('default'),
    /** API endpoint for creating authenticated test sessions */
    sessionEndpoint: z.string().optional(),
  }),
]);

/**
 * Infrastructure configuration for the project's local dev environment.
 * Ralph will use these commands to start/stop/check services.
 */
const InfrastructureConfigSchema = z.object({
  /** Well-known infrastructure preset (provides sensible defaults) */
  preset: z.enum(['supabase', 'docker-compose', 'none']).optional(),
  /** Shell command to start infrastructure (e.g., "docker compose up -d") */
  startCommand: z.string().optional(),
  /** Shell command to stop infrastructure */
  stopCommand: z.string().optional(),
  /** Shell command to check if infrastructure is healthy */
  healthCommand: z.string().optional(),
}).optional();

/**
 * Sandbox settings for Claude Code execution.
 * Controls which commands can run unsandboxed and which domains can be fetched.
 */
const SandboxConfigSchema = z.object({
  /** Commands excluded from sandbox restrictions (e.g., package managers, test runners) */
  excludedCommands: z.array(z.string()).default([]),
  /** Domains allowed for WebFetch during sandboxed execution */
  webFetchAllowlist: z.array(z.string()).default(['registry.npmjs.org', 'github.com']),
}).optional();

/**
 * Path configuration — where Ralph stores its artifacts and reads commands.
 */
const PathsConfigSchema = z.object({
  /** Directory for bead artifacts (state, reports, logs) */
  artifacts: z.string().default('.beads/artifacts'),
  /** Directory containing phase prompt files */
  commands: z.string().default('.claude/commands'),
  /** Directory containing reference documents */
  references: z.string().default('.claude/references'),
}).optional();

/**
 * Main Ralph configuration schema.
 * Projects create a `ralph.config.ts` that exports `defineConfig({ ... })`.
 */
export const RalphConfigSchema = z.object({
  /** Human-readable project name (defaults to package.json name) */
  projectName: z.string().optional(),

  /** Package manager used by the project */
  packageManager: z.enum(['bun', 'npm', 'pnpm', 'yarn']).default('npm'),

  /** Port configuration for local dev servers */
  ports: z.object({
    /** Web/frontend server port */
    web: z.number().int().positive().default(3000),
    /** API/backend server port */
    api: z.number().int().positive().default(3001),
  }).default({}),

  /** Shell commands for project operations */
  commands: z.object({
    /** Start development servers (e.g., "bun run dev") */
    dev: z.string(),
    /** Run test suite (e.g., "bun run test") */
    test: z.string(),
    /** Run type checking (e.g., "bun run typecheck") */
    typecheck: z.string(),
    /** Run linter (optional) */
    lint: z.string().optional(),
    /** Build for production (optional) */
    build: z.string().optional(),
  }),

  /** Health check configuration for dev server readiness */
  healthCheck: z.object({
    /** HTTP endpoint that returns 200 when the server is ready */
    endpoint: z.string().default('/api/health/live'),
  }).default({}),

  /** Local infrastructure configuration */
  infrastructure: InfrastructureConfigSchema,

  /** QA harness configuration (set to false to disable) */
  qa: QAConfigSchema.default({}),

  /** Sandbox settings for Claude Code execution */
  sandbox: SandboxConfigSchema,

  /** Per-phase resource limits (keyed by phase number as string) */
  phases: z.record(z.coerce.string(), PhaseConfigSchema).optional(),

  /** Path configuration */
  paths: PathsConfigSchema,

  /** Task provider: where Ralph reads/writes task state */
  taskProvider: z.enum(['beads_viewer', 'filesystem']).default('filesystem'),

  /** Circuit breaker: max consecutive bead failures before halting */
  maxConsecutiveFailures: z.number().int().positive().default(3),

  /** Max fix iterations (Phase 3 fail → Phase 2 fix → retry) */
  maxFixIterations: z.number().int().positive().default(3),
});

/** Inferred TypeScript type from the Zod schema */
export type RalphConfig = z.infer<typeof RalphConfigSchema>;

/** Input type (before defaults are applied) */
export type RalphConfigInput = z.input<typeof RalphConfigSchema>;
