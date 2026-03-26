# Ralph Wiggum

Autonomous development loop for Claude Code. Ralph processes a task queue using a three-phase pipeline — **plan, implement, verify** — running each task through Claude with configurable resource limits, infrastructure hooks, and an optional QA harness.

Drop a `ralph.config.ts` into any project and Ralph handles the rest.

## Quick Start

```bash
# Initialize Ralph in your project
npx ralph-wiggum init

# Create a task
ralph task create T-1 "Add user authentication"

# Run the loop (processes one task)
ralph run --single

# Or run continuously until the queue is empty
ralph run
```

## Configuration

Ralph is configured via a `ralph.config.ts` file at the root of your project. The `defineConfig()` helper provides full type safety and IDE autocompletion.

```typescript
// ralph.config.ts
import { defineConfig } from 'ralph-wiggum';

export default defineConfig({
  packageManager: 'bun',
  ports: { web: 3000, api: 3001 },
  commands: {
    dev: 'bun run dev',
    test: 'bun run test',
    typecheck: 'bun run typecheck',
    lint: 'bun run lint',
    build: 'bun run build',
  },
  healthCheck: { endpoint: '/api/health/live' },
  infrastructure: { preset: 'supabase' },
  taskProvider: 'filesystem',
});
```

### Config Reference

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `projectName` | `string` | from package.json | Human-readable project name |
| `packageManager` | `'bun' \| 'npm' \| 'pnpm' \| 'yarn'` | `'npm'` | Package manager used by the project |
| `ports.web` | `number` | `3000` | Frontend dev server port |
| `ports.api` | `number` | `3001` | API server port |
| `commands.dev` | `string` | **required** | Start dev servers |
| `commands.test` | `string` | **required** | Run test suite |
| `commands.typecheck` | `string` | **required** | Run type checking |
| `commands.lint` | `string` | — | Run linter |
| `commands.build` | `string` | — | Production build |
| `healthCheck.endpoint` | `string` | `'/api/health/live'` | Endpoint returning 200 when ready |
| `infrastructure.preset` | `'supabase' \| 'docker-compose' \| 'none'` | — | Auto-configures start/stop commands |
| `infrastructure.startCommand` | `string` | — | Custom start command |
| `infrastructure.stopCommand` | `string` | — | Custom stop command |
| `qa` | `object \| false` | `{ seedEndpoint: '/api/seed' }` | QA harness config, or `false` to disable |
| `taskProvider` | `'filesystem' \| 'beads_viewer'` | `'filesystem'` | Where task state is stored |
| `maxConsecutiveFailures` | `number` | `3` | Halt after N consecutive failures |
| `maxFixIterations` | `number` | `3` | Max Phase 3 fail → Phase 2 retry cycles |
| `phases` | `Record<string, PhaseConfig>` | see below | Per-phase resource limits |
| `sandbox` | `object` | — | Claude Code sandbox overrides |
| `paths` | `object` | — | Override artifact/command/reference dirs |

### Default Phase Limits

| Phase | Max Turns | Budget | Timeout | Watchdog |
|-------|-----------|--------|---------|----------|
| 1 — Planning | 25 | $2.00 | 30min | 5min |
| 2 — Implementation | 80 | $8.00 | 60min | 10min |
| 3 — Verification | 30 | $3.00 | 15min | 5min |

## CLI Commands

```
ralph init                  Scaffold Ralph into the current project
ralph run [--single]        Run the development loop
ralph monitor               Open the cmux monitoring dashboard
ralph resolve-config        Output resolved RALPH_* shell variables
ralph task ready            List tasks available for processing
ralph task show <id>        Show full task details
ralph task create <id> <t>  Create a new task
ralph task close <id> <r>   Close a task with a reason
ralph task sync             Sync task state with the remote backend
ralph qa run                Run the QA harness against dev servers
ralph infra start           Start local infrastructure
ralph infra stop            Stop local infrastructure
ralph infra status          Check infrastructure health
ralph upgrade-prompts       Diff phase prompts against latest templates
ralph orchestrate           Run the Agent SDK execution engine
```

## How the Loop Works

Ralph processes tasks from a queue. For each task, it runs three phases:

```
Phase 0 — Scaffold
  Create workspace, start infrastructure, boot dev servers

Phase 1 — Planning
  Claude reads the task spec and produces an implementation plan

Phase 2 — Implementation
  Claude executes the plan: writes code, runs tests, fixes issues

Phase 3 — Verification
  QA harness (or test suite) validates the changes end-to-end
  If verification fails, loop back to Phase 2 (up to maxFixIterations)
```

Each phase runs with configurable resource limits (turns, budget, timeout). A watchdog kills stalled phases. A circuit breaker halts the loop after `maxConsecutiveFailures` consecutive failed tasks.

## Task Providers

Ralph abstracts task management behind a `TaskProvider` interface:

- **`filesystem`** (default) — Stores tasks as JSON files in `.ralph/tasks/`. Zero external dependencies. Good for getting started.
- **`beads_viewer`** — Wraps the `bd` CLI. Use this if your team uses beads_viewer for task management.

## QA Harness

The optional QA harness runs Playwright-based end-to-end validation during Phase 3. It:

1. Waits for dev servers to be ready
2. Seeds the database via the configured endpoint
3. Executes a checklist of browser actions
4. Generates a structured pass/fail report

Disable it by setting `qa: false` in your config — Phase 3 will fall back to running `commands.test` and `commands.typecheck`.

## Infrastructure Presets

Ralph can manage your local dev infrastructure. Built-in presets:

**Supabase:**
```typescript
infrastructure: { preset: 'supabase' }
// Resolves to: supabase start / supabase stop / supabase status
```

**Docker Compose:**
```typescript
infrastructure: { preset: 'docker-compose' }
// Resolves to: docker compose up -d / docker compose down / docker compose ps
```

**Custom:**
```typescript
infrastructure: {
  startCommand: 'make services-up',
  stopCommand: 'make services-down',
  healthCommand: 'make services-health',
}
```

## Project Structure

```
ralph-wiggum/
  src/
    index.ts                  defineConfig() + type exports
    config/
      schema.ts               Zod config schema
      defaults.ts             Default values + infrastructure presets
      resolver.ts             Config → RALPH_* shell variables
    cli/                      CLI commands (Commander.js)
    task-providers/
      interface.ts            TaskProvider contract
      filesystem.ts           JSON-file-based provider
      beads-viewer.ts         bd CLI wrapper
    harness/                  QA harness (Playwright-based)
  engine/
    ralph-beads.sh            Queue processor
    ralph-monitor.sh          cmux dashboard
    lib/                      Bash libraries (config, state, infra, logging, tasks)
  templates/                  Handlebars templates for phase prompts
  references/                 QA action syntax + selector guides
```

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Run tests
npm test

# Type check
npm run typecheck

# Watch mode
npm run dev          # TypeScript
npm run test:watch   # Vitest
```

## Requirements

- Node.js >= 18
- `@anthropic-ai/claude-agent-sdk` (peer dependency)
- `@playwright/test` (optional peer dependency — needed for QA harness)

## License

MIT
