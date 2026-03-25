/**
 * Tests for the defineConfig() entry point.
 */

import { describe, it, expect } from 'vitest';
import { defineConfig } from '../src/index.js';

describe('defineConfig', () => {
  it('returns the same config object (identity function)', () => {
    const config = {
      packageManager: 'bun' as const,
      commands: {
        dev: 'bun run dev',
        test: 'bun run test',
        typecheck: 'bun run typecheck',
      },
    };

    const result = defineConfig(config);
    expect(result).toBe(config);
  });

  it('accepts a full config with all options', () => {
    const config = defineConfig({
      projectName: 'my-app',
      packageManager: 'pnpm',
      ports: { web: 8080, api: 8081 },
      commands: {
        dev: 'pnpm run dev',
        test: 'pnpm run test',
        typecheck: 'pnpm run typecheck',
        lint: 'pnpm run lint',
        build: 'pnpm run build',
      },
      healthCheck: { endpoint: '/health' },
      infrastructure: { preset: 'docker-compose' },
      qa: { seedEndpoint: '/api/seed', defaultScenario: 'test' },
      taskProvider: 'beads_viewer',
    });

    expect(config.projectName).toBe('my-app');
    expect(config.packageManager).toBe('pnpm');
    expect(config.taskProvider).toBe('beads_viewer');
  });

  it('accepts qa: false to disable QA', () => {
    const config = defineConfig({
      commands: {
        dev: 'npm run dev',
        test: 'npm run test',
        typecheck: 'npm run typecheck',
      },
      qa: false,
    });

    expect(config.qa).toBe(false);
  });
});
