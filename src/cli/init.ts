/**
 * CLI command: ralph init
 *
 * Scaffolds Ralph Wiggum into an existing project:
 * 1. Detects package manager from lockfile
 * 2. Detects framework hints from package.json
 * 3. Generates ralph.config.ts with detected/prompted values
 * 4. Renders phase prompts from templates into .claude/commands/
 * 5. Copies references into .claude/references/
 * 6. Creates AGENTS.md template
 * 7. Creates .beads/ and .ralph/ directories
 * 8. Adds npm scripts to package.json
 */

import { Command } from 'commander';
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import Handlebars from 'handlebars';
import { RalphConfigSchema, type RalphConfigInput } from '../config/schema.js';
import { applyDefaults } from '../config/defaults.js';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/** Package root (two levels up from dist/cli/) */
const PACKAGE_ROOT = resolve(__dirname, '..', '..');

/**
 * Detect the package manager from lockfiles in the project root.
 */
function detectPackageManager(projectRoot: string): string {
  if (existsSync(join(projectRoot, 'bun.lockb')) || existsSync(join(projectRoot, 'bun.lock'))) return 'bun';
  if (existsSync(join(projectRoot, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(join(projectRoot, 'yarn.lock'))) return 'yarn';
  return 'npm';
}

/**
 * Detect framework and infrastructure hints from package.json dependencies.
 */
function detectProjectHints(projectRoot: string): {
  frameworks: string[];
  hasSupabase: boolean;
  hasDocker: boolean;
  devCommand?: string;
  testCommand?: string;
  typecheckCommand?: string;
} {
  const pkgPath = join(projectRoot, 'package.json');
  if (!existsSync(pkgPath)) {
    return { frameworks: [], hasSupabase: false, hasDocker: false };
  }

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
  const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
  const scripts = pkg.scripts ?? {};

  const frameworks: string[] = [];
  if (allDeps['next']) frameworks.push('next');
  if (allDeps['vite']) frameworks.push('vite');
  if (allDeps['hono']) frameworks.push('hono');
  if (allDeps['express']) frameworks.push('express');
  if (allDeps['fastify']) frameworks.push('fastify');
  if (allDeps['react']) frameworks.push('react');
  if (allDeps['vue']) frameworks.push('vue');
  if (allDeps['svelte']) frameworks.push('svelte');

  return {
    frameworks,
    hasSupabase: !!allDeps['supabase'] || !!allDeps['@supabase/supabase-js'],
    hasDocker: existsSync(join(projectRoot, 'docker-compose.yml')) || existsSync(join(projectRoot, 'docker-compose.yaml')),
    devCommand: scripts.dev ? `${detectPackageManager(projectRoot)} run dev` : undefined,
    testCommand: scripts.test ? `${detectPackageManager(projectRoot)} run test` : undefined,
    typecheckCommand: scripts.typecheck ? `${detectPackageManager(projectRoot)} run typecheck` : undefined,
  };
}

/**
 * Render a Handlebars template file with the given context.
 */
function renderTemplate(templatePath: string, context: Record<string, unknown>): string {
  const template = readFileSync(templatePath, 'utf-8');
  const compiled = Handlebars.compile(template, { noEscape: true });
  return compiled(context);
}

/**
 * Ensure a directory exists, creating it recursively if needed.
 */
function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
}

/**
 * Write a file only if it doesn't already exist (don't overwrite user customizations).
 */
function writeIfNotExists(filePath: string, content: string): boolean {
  if (existsSync(filePath)) {
    console.log(`  SKIP ${filePath} (already exists)`);
    return false;
  }
  ensureDir(dirname(filePath));
  writeFileSync(filePath, content, 'utf-8');
  console.log(`  CREATE ${filePath}`);
  return true;
}

export const initCommand = new Command('init')
  .description('Initialize Ralph Wiggum in the current project')
  .option('--project-root <dir>', 'Project root directory', process.cwd())
  .option('--force', 'Overwrite existing files')
  .action(async (opts: { projectRoot: string; force?: boolean }) => {
    const projectRoot = resolve(opts.projectRoot);

    console.log('Ralph Wiggum - Project Initialization');
    console.log('=====================================\n');

    // Check for existing config
    if (existsSync(join(projectRoot, 'ralph.config.ts')) && !opts.force) {
      console.log('ralph.config.ts already exists. Use --force to overwrite.');
      console.log('To regenerate prompts from templates, run: ralph upgrade-prompts');
      process.exit(1);
    }

    // Detect project characteristics
    const pm = detectPackageManager(projectRoot);
    const hints = detectProjectHints(projectRoot);

    console.log(`Detected package manager: ${pm}`);
    if (hints.frameworks.length > 0) {
      console.log(`Detected frameworks: ${hints.frameworks.join(', ')}`);
    }
    if (hints.hasSupabase) console.log('Detected: Supabase');
    if (hints.hasDocker) console.log('Detected: Docker Compose');
    console.log('');

    // Build config from detected values
    const pmRun = pm === 'npm' ? 'npm run' : pm;
    const configInput: RalphConfigInput = {
      packageManager: pm as 'bun' | 'npm' | 'pnpm' | 'yarn',
      ports: { web: 3000, api: 3001 },
      commands: {
        dev: hints.devCommand ?? `${pmRun} dev`,
        test: hints.testCommand ?? `${pmRun} test`,
        typecheck: hints.typecheckCommand ?? `${pmRun} typecheck`,
      },
      healthCheck: { endpoint: '/api/health/live' },
      taskProvider: 'filesystem',
    };

    // Auto-detect infrastructure
    if (hints.hasSupabase) {
      configInput.infrastructure = { preset: 'supabase' };
    } else if (hints.hasDocker) {
      configInput.infrastructure = { preset: 'docker-compose' };
    }

    // Build sandbox exclusions based on package manager
    const excludedCmds = [pm];
    if (pm === 'bun') excludedCmds.push('bunx');
    if (pm === 'npm') excludedCmds.push('npx');
    if (pm === 'pnpm') excludedCmds.push('pnpx');
    configInput.sandbox = {
      excludedCommands: excludedCmds,
      webFetchAllowlist: ['registry.npmjs.org', 'github.com'],
    };

    // Validate and apply defaults
    const parsed = RalphConfigSchema.parse(configInput);
    const config = applyDefaults(parsed);

    // Template context (flat + nested for Handlebars)
    const ctx = {
      ...config,
      qa: config.qa !== false ? config.qa : false,
    };

    console.log('Scaffolding project files...\n');

    // 1. Generate ralph.config.ts
    const configTemplate = join(PACKAGE_ROOT, 'templates', 'ralph.config.ts.hbs');
    if (existsSync(configTemplate)) {
      const configContent = renderTemplate(configTemplate, ctx);
      writeIfNotExists(join(projectRoot, 'ralph.config.ts'), configContent);
    }

    // 2. Render phase prompts into .claude/commands/
    const commandsDir = join(projectRoot, config.paths?.commands ?? '.claude/commands');
    ensureDir(commandsDir);

    for (const phase of ['phase-1-planning', 'phase-2-impl', 'phase-3-verify']) {
      const templatePath = join(PACKAGE_ROOT, 'templates', `${phase}.md.hbs`);
      if (existsSync(templatePath)) {
        const rendered = renderTemplate(templatePath, ctx);
        writeIfNotExists(join(commandsDir, `${phase}.md`), rendered);
      }
    }

    // 3. Copy references
    const refsDir = join(projectRoot, config.paths?.references ?? '.claude/references');
    ensureDir(refsDir);

    for (const ref of ['qa-action-syntax.md', 'selector-fix-guide.md']) {
      const srcPath = join(PACKAGE_ROOT, 'references', ref);
      const destPath = join(refsDir, ref);
      if (existsSync(srcPath) && !existsSync(destPath)) {
        copyFileSync(srcPath, destPath);
        console.log(`  CREATE ${destPath}`);
      }
    }

    // 4. Create AGENTS.md
    const agentsTemplate = join(PACKAGE_ROOT, 'templates', 'AGENTS.md.hbs');
    if (existsSync(agentsTemplate)) {
      const agentsContent = renderTemplate(agentsTemplate, ctx);
      writeIfNotExists(join(projectRoot, 'AGENTS.md'), agentsContent);
    }

    // 5. Create directories
    ensureDir(join(projectRoot, '.beads', 'artifacts'));
    ensureDir(join(projectRoot, '.ralph'));

    // 6. Add npm scripts to package.json
    const pkgPath = join(projectRoot, 'package.json');
    if (existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));
        pkg.scripts = pkg.scripts ?? {};

        let modified = false;
        const scriptAdditions: Record<string, string> = {
          'ralph': 'ralph run',
          'ralph:single': 'ralph run --single',
          'ralph:monitor': 'ralph monitor',
        };

        for (const [name, cmd] of Object.entries(scriptAdditions)) {
          if (!pkg.scripts[name]) {
            pkg.scripts[name] = cmd;
            modified = true;
          }
        }

        if (modified) {
          writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf-8');
          console.log(`  UPDATE ${pkgPath} (added ralph scripts)`);
        }
      } catch {
        console.log('  WARN: Could not update package.json scripts');
      }
    }

    // 7. Add .ralph/ and .beads/ to .gitignore if not already there
    const gitignorePath = join(projectRoot, '.gitignore');
    if (existsSync(gitignorePath)) {
      let gitignore = readFileSync(gitignorePath, 'utf-8');
      let modified = false;

      if (!gitignore.includes('.ralph/')) {
        gitignore += '\n# Ralph Wiggum runtime\n.ralph/\n';
        modified = true;
      }

      if (modified) {
        writeFileSync(gitignorePath, gitignore, 'utf-8');
        console.log(`  UPDATE ${gitignorePath}`);
      }
    }

    console.log('\n=====================================');
    console.log('Ralph Wiggum initialized successfully!\n');
    console.log('Next steps:');
    console.log(`  1. Review and customize ralph.config.ts`);
    console.log(`  2. Review the phase prompts in ${config.paths?.commands ?? '.claude/commands'}/`);
    console.log(`  3. Create tasks: ralph task create <id> <title>`);
    console.log(`  4. Run: ${pmRun} ralph:single`);
    console.log('');
  });
