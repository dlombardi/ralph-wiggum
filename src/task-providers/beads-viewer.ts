/**
 * BeadsViewerProvider — wraps the `bd` CLI from beads_viewer.
 *
 * One-to-one mapping of TaskProvider methods to `bd` CLI commands.
 * Requires beads_viewer to be installed and configured in the project.
 * Uses execa with array arguments to prevent shell injection.
 */

import type { Task, TaskDetail, TaskProvider } from './interface.js';

/**
 * Execute a command with array arguments (no shell interpolation).
 * Uses execa for safe process spawning.
 */
async function execSafe(command: string, args: string[]): Promise<string> {
  const { execa } = await import('execa');
  const result = await execa(command, args, { reject: false });

  if (result.exitCode !== 0) {
    throw new Error(`bd ${args.join(' ')} failed (exit ${result.exitCode}): ${result.stderr}`);
  }

  return result.stdout;
}

export class BeadsViewerProvider implements TaskProvider {
  /**
   * Get all tasks with status "ready".
   * Maps to: bd ready --json
   */
  async ready(): Promise<Task[]> {
    try {
      const output = await execSafe('bd', ['ready', '--json']);
      const tasks = JSON.parse(output);

      if (!Array.isArray(tasks)) return [];

      return tasks.map((t: Record<string, unknown>) => ({
        id: String(t.id ?? ''),
        title: String(t.title ?? t.name ?? ''),
        status: String(t.status ?? 'ready'),
      }));
    } catch {
      // If bd isn't available or returns no tasks, return empty
      return [];
    }
  }

  /**
   * Get full details of a specific task.
   * Maps to: bd show <id> --json
   */
  async show(id: string): Promise<TaskDetail> {
    const output = await execSafe('bd', ['show', id, '--json']);
    const raw = JSON.parse(output);

    // bd show may return an array or object depending on version
    const task = Array.isArray(raw) ? raw[0] : raw;

    return {
      id: String(task.id ?? ''),
      title: String(task.title ?? task.name ?? ''),
      status: String(task.status ?? ''),
      description: String(task.description ?? task.body ?? ''),
      labels: Array.isArray(task.labels) ? task.labels.map(String) : [],
    };
  }

  /**
   * Update task fields.
   * Maps to: bd update <id> --status=<status>
   */
  async update(id: string, fields: { status?: string }): Promise<void> {
    const args = ['update', id];
    if (fields.status) args.push(`--status=${fields.status}`);
    await execSafe('bd', args);
  }

  /**
   * Close a task with a reason.
   * Maps to: bd close <id> --reason="..."
   */
  async close(id: string, reason: string): Promise<void> {
    await execSafe('bd', ['close', id, `--reason=${reason}`]);
  }

  /**
   * Add a label to a task.
   * Maps to: bd label add <id> <label>
   */
  async addLabel(id: string, label: string): Promise<void> {
    await execSafe('bd', ['label', 'add', id, label]);
  }

  /**
   * Sync task state with the remote backend.
   * Maps to: bd sync
   */
  async sync(): Promise<void> {
    await execSafe('bd', ['sync']);
  }
}
