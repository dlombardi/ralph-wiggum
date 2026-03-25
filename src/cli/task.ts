/**
 * CLI command: ralph task
 *
 * Subcommands for interacting with the configured task provider.
 * Used by both humans and the bash engine scripts (via ralph-tasks.sh).
 *
 * Usage:
 *   ralph task ready          # List ready tasks (JSON)
 *   ralph task show <id>      # Show task details (JSON)
 *   ralph task update <id> --status=in_progress
 *   ralph task close <id> --reason="QA passed"
 *   ralph task label <id> <label>
 *   ralph task sync
 *   ralph task create <id> <title>   # Filesystem provider only
 */

import { Command } from 'commander';
import { loadConfig } from '../config/resolver.js';
import { createTaskProvider } from '../task-providers/index.js';
import { FilesystemProvider } from '../task-providers/filesystem.js';

/**
 * Lazily create a task provider from the project config.
 */
async function getProvider(projectRoot: string) {
  const config = await loadConfig(projectRoot);
  return createTaskProvider(config.taskProvider, projectRoot);
}

export const taskCommand = new Command('task')
  .description('Interact with the task provider (beads_viewer or filesystem)')
  .option('--project-root <dir>', 'Project root directory', process.cwd());

taskCommand
  .command('ready')
  .description('List tasks with status "ready" (JSON output)')
  .action(async () => {
    const opts = taskCommand.opts();
    const provider = await getProvider(opts.projectRoot);
    const tasks = await provider.ready();
    process.stdout.write(JSON.stringify(tasks, null, 2) + '\n');
  });

taskCommand
  .command('show <id>')
  .description('Show full task details (JSON output)')
  .action(async (id: string) => {
    const opts = taskCommand.opts();
    const provider = await getProvider(opts.projectRoot);
    const task = await provider.show(id);
    process.stdout.write(JSON.stringify(task, null, 2) + '\n');
  });

taskCommand
  .command('update <id>')
  .description('Update task fields')
  .option('--status <status>', 'New status (e.g., in_progress, ready)')
  .action(async (id: string, cmdOpts: { status?: string }) => {
    const opts = taskCommand.opts();
    const provider = await getProvider(opts.projectRoot);
    await provider.update(id, { status: cmdOpts.status });
    console.log(`Task ${id} updated`);
  });

taskCommand
  .command('close <id>')
  .description('Close a task with a reason')
  .requiredOption('--reason <reason>', 'Closure reason')
  .action(async (id: string, cmdOpts: { reason: string }) => {
    const opts = taskCommand.opts();
    const provider = await getProvider(opts.projectRoot);
    await provider.close(id, cmdOpts.reason);
    console.log(`Task ${id} closed`);
  });

taskCommand
  .command('label <id> <label>')
  .description('Add a label to a task')
  .action(async (id: string, label: string) => {
    const opts = taskCommand.opts();
    const provider = await getProvider(opts.projectRoot);
    await provider.addLabel(id, label);
    console.log(`Label "${label}" added to task ${id}`);
  });

taskCommand
  .command('sync')
  .description('Sync task state with remote backend')
  .action(async () => {
    const opts = taskCommand.opts();
    const provider = await getProvider(opts.projectRoot);
    await provider.sync();
    console.log('Tasks synced');
  });

taskCommand
  .command('create <id> <title>')
  .description('Create a new task (filesystem provider only)')
  .option('--description <desc>', 'Task description', '')
  .action(async (id: string, title: string, cmdOpts: { description: string }) => {
    const opts = taskCommand.opts();
    const config = await loadConfig(opts.projectRoot);

    if (config.taskProvider !== 'filesystem') {
      console.error('Task creation is only supported with the filesystem provider.');
      console.error(`Current provider: ${config.taskProvider}`);
      process.exit(1);
    }

    const provider = new FilesystemProvider(opts.projectRoot);
    provider.createTask(id, title, cmdOpts.description);
    console.log(`Task ${id} created`);
  });
