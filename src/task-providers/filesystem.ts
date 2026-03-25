/**
 * FilesystemProvider — stores tasks as JSON files in .ralph/tasks/.
 *
 * Zero external dependencies. Works without beads_viewer installed.
 * Each task is a separate JSON file: .ralph/tasks/{id}.json
 *
 * Task lifecycle: ready → in_progress → closed
 */

import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Task, TaskDetail, TaskProvider } from './interface.js';

/** On-disk task schema */
interface StoredTask {
  id: string;
  title: string;
  description: string;
  status: string;
  labels: string[];
  closedAt?: string;
  closedReason?: string;
  createdAt: string;
  updatedAt: string;
}

export class FilesystemProvider implements TaskProvider {
  private readonly tasksDir: string;

  constructor(projectRoot: string) {
    this.tasksDir = join(projectRoot, '.ralph', 'tasks');
    mkdirSync(this.tasksDir, { recursive: true });
  }

  /** Read a task file from disk */
  private readTask(id: string): StoredTask {
    const filePath = join(this.tasksDir, `${id}.json`);
    if (!existsSync(filePath)) {
      throw new Error(`Task not found: ${id}`);
    }
    return JSON.parse(readFileSync(filePath, 'utf-8'));
  }

  /** Write a task file to disk */
  private writeTask(task: StoredTask): void {
    const filePath = join(this.tasksDir, `${task.id}.json`);
    writeFileSync(filePath, JSON.stringify(task, null, 2) + '\n', 'utf-8');
  }

  /** List all task files */
  private listTasks(): StoredTask[] {
    if (!existsSync(this.tasksDir)) return [];

    return readdirSync(this.tasksDir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        try {
          return JSON.parse(readFileSync(join(this.tasksDir, f), 'utf-8')) as StoredTask;
        } catch {
          return null;
        }
      })
      .filter((t): t is StoredTask => t !== null);
  }

  async ready(): Promise<Task[]> {
    return this.listTasks()
      .filter((t) => t.status === 'ready')
      .map((t) => ({ id: t.id, title: t.title, status: t.status }));
  }

  async show(id: string): Promise<TaskDetail> {
    const task = this.readTask(id);
    return {
      id: task.id,
      title: task.title,
      status: task.status,
      description: task.description,
      labels: task.labels,
    };
  }

  async update(id: string, fields: { status?: string }): Promise<void> {
    const task = this.readTask(id);
    if (fields.status) task.status = fields.status;
    task.updatedAt = new Date().toISOString();
    this.writeTask(task);
  }

  async close(id: string, reason: string): Promise<void> {
    const task = this.readTask(id);
    task.status = 'closed';
    task.closedAt = new Date().toISOString();
    task.closedReason = reason;
    task.updatedAt = new Date().toISOString();
    this.writeTask(task);
  }

  async addLabel(id: string, label: string): Promise<void> {
    const task = this.readTask(id);
    if (!task.labels.includes(label)) {
      task.labels.push(label);
      task.updatedAt = new Date().toISOString();
      this.writeTask(task);
    }
  }

  /** No-op for filesystem provider (no remote to sync with) */
  async sync(): Promise<void> {
    // Nothing to sync — tasks are local files
  }

  /**
   * Create a new task (filesystem-specific utility, not in TaskProvider interface).
   * Used by `ralph task create` CLI command.
   */
  createTask(id: string, title: string, description: string): void {
    const now = new Date().toISOString();
    const task: StoredTask = {
      id,
      title,
      description,
      status: 'ready',
      labels: [],
      createdAt: now,
      updatedAt: now,
    };
    this.writeTask(task);
  }
}
