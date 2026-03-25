/**
 * Tests for the config schema validation and defaults.
 */

import { describe, it, expect } from 'vitest';
import { RalphConfigSchema } from '../src/config/schema.js';
import { applyDefaults, DEFAULT_PHASE_LIMITS } from '../src/config/defaults.js';

describe('RalphConfigSchema', () => {
  const minimalConfig = {
    commands: {
      dev: 'npm run dev',
      test: 'npm run test',
      typecheck: 'npm run typecheck',
    },
  };

  it('validates a minimal config with required fields', () => {
    const result = RalphConfigSchema.safeParse(minimalConfig);
    expect(result.success).toBe(true);
  });

  it('applies defaults for omitted optional fields', () => {
    const result = RalphConfigSchema.parse(minimalConfig);

    expect(result.packageManager).toBe('npm');
    expect(result.ports.web).toBe(3000);
    expect(result.ports.api).toBe(3001);
    expect(result.healthCheck.endpoint).toBe('/api/health/live');
    expect(result.taskProvider).toBe('filesystem');
    expect(result.maxConsecutiveFailures).toBe(3);
    expect(result.maxFixIterations).toBe(3);
  });

  it('rejects config missing required commands', () => {
    const result = RalphConfigSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it('accepts qa: false to disable QA harness', () => {
    const result = RalphConfigSchema.parse({ ...minimalConfig, qa: false });
    expect(result.qa).toBe(false);
  });

  it('applies QA defaults when qa is an empty object', () => {
    const result = RalphConfigSchema.parse(minimalConfig);
    // qa defaults to an object with seedEndpoint and defaultScenario
    expect(result.qa).not.toBe(false);
    if (result.qa !== false) {
      expect(result.qa.seedEndpoint).toBe('/api/seed');
      expect(result.qa.defaultScenario).toBe('default');
    }
  });

  it('validates infrastructure presets', () => {
    const withSupabase = RalphConfigSchema.parse({
      ...minimalConfig,
      infrastructure: { preset: 'supabase' },
    });
    expect(withSupabase.infrastructure?.preset).toBe('supabase');

    const withDocker = RalphConfigSchema.parse({
      ...minimalConfig,
      infrastructure: { preset: 'docker-compose' },
    });
    expect(withDocker.infrastructure?.preset).toBe('docker-compose');
  });

  it('validates custom port configuration', () => {
    const result = RalphConfigSchema.parse({
      ...minimalConfig,
      ports: { web: 8080, api: 8081 },
    });
    expect(result.ports.web).toBe(8080);
    expect(result.ports.api).toBe(8081);
  });

  it('validates all package manager options', () => {
    for (const pm of ['bun', 'npm', 'pnpm', 'yarn'] as const) {
      const result = RalphConfigSchema.parse({ ...minimalConfig, packageManager: pm });
      expect(result.packageManager).toBe(pm);
    }
  });
});

describe('applyDefaults', () => {
  it('adds default phase limits when none provided', () => {
    const parsed = RalphConfigSchema.parse({
      commands: { dev: 'npm run dev', test: 'npm run test', typecheck: 'npm run typecheck' },
    });
    const config = applyDefaults(parsed);

    // applyDefaults fills in phase limits from DEFAULT_PHASE_LIMITS
    expect(config.phases).toBeDefined();
    expect(config.phases!['1']).toEqual(DEFAULT_PHASE_LIMITS['1']);
    expect(config.phases!['2']).toEqual(DEFAULT_PHASE_LIMITS['2']);
    expect(config.phases!['3']).toEqual(DEFAULT_PHASE_LIMITS['3']);
  });

  it('resolves supabase infrastructure preset', () => {
    const parsed = RalphConfigSchema.parse({
      commands: { dev: 'npm run dev', test: 'npm run test', typecheck: 'npm run typecheck' },
      infrastructure: { preset: 'supabase' },
    });
    const config = applyDefaults(parsed);

    expect(config.infrastructure?.startCommand).toContain('supabase');
    expect(config.infrastructure?.stopCommand).toContain('supabase');
  });
});
