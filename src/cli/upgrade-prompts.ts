/**
 * CLI command: ralph upgrade-prompts
 *
 * Re-renders phase prompt templates from the current package version
 * using the project's ralph.config.ts values, then shows a diff
 * against the existing prompts.
 *
 * Usage:
 *   ralph upgrade-prompts          # Show diff of template changes
 *   ralph upgrade-prompts --apply  # Apply changes (overwrite prompts)
 */

import { Command } from 'commander';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Handlebars from 'handlebars';
import { loadConfig } from '../config/resolver.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/** Package root (two levels up from dist/cli/) */
const PACKAGE_ROOT = resolve(__dirname, '..', '..');

const TEMPLATES = [
  'phase-1-planning.md',
  'phase-2-impl.md',
  'phase-3-verify.md',
];

export const upgradePromptsCommand = new Command('upgrade-prompts')
  .description('Show diff between current prompts and latest templates')
  .option('--apply', 'Apply changes (overwrite existing prompts)')
  .option('--project-root <dir>', 'Project root directory', process.cwd())
  .action(async (opts: { apply?: boolean; projectRoot: string }) => {
    try {
      const config = await loadConfig(opts.projectRoot);
      const commandsDir = join(opts.projectRoot, config.paths?.commands ?? '.claude/commands');

      // Build template context
      const ctx = {
        ...config,
        qa: config.qa !== false ? config.qa : false,
      };

      let hasChanges = false;

      for (const filename of TEMPLATES) {
        const templatePath = join(PACKAGE_ROOT, 'templates', `${filename}.hbs`);
        if (!existsSync(templatePath)) {
          console.log(`  SKIP ${filename} (template not found in package)`);
          continue;
        }

        const templateSrc = readFileSync(templatePath, 'utf-8');
        const compiled = Handlebars.compile(templateSrc, { noEscape: true });
        const rendered = compiled(ctx);

        const existingPath = join(commandsDir, filename);
        if (!existsSync(existingPath)) {
          console.log(`  NEW  ${filename} (not found in project)`);
          hasChanges = true;

          if (opts.apply) {
            writeFileSync(existingPath, rendered, 'utf-8');
            console.log(`       -> Created ${existingPath}`);
          }
          continue;
        }

        const existing = readFileSync(existingPath, 'utf-8');

        if (existing === rendered) {
          console.log(`  OK   ${filename} (up to date)`);
        } else {
          hasChanges = true;
          console.log(`  DIFF ${filename} (changes available)`);

          if (opts.apply) {
            writeFileSync(existingPath, rendered, 'utf-8');
            console.log(`       -> Updated ${existingPath}`);
          } else {
            // Show a simple summary of the difference
            const existingLines = existing.split('\n').length;
            const renderedLines = rendered.split('\n').length;
            console.log(`       Current: ${existingLines} lines, Template: ${renderedLines} lines`);
          }
        }
      }

      if (!hasChanges) {
        console.log('\nAll prompts are up to date.');
      } else if (!opts.apply) {
        console.log('\nRun with --apply to update prompts.');
      } else {
        console.log('\nPrompts updated.');
      }
    } catch (err) {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });
