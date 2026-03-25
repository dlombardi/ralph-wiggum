/**
 * TaskProvider interface — abstracts task management from the underlying system.
 *
 * Implementations:
 * - BeadsViewerProvider: Wraps the `bd` CLI from beads_viewer
 * - FilesystemProvider: Stores tasks as JSON files in .ralph/tasks/
 *
 * Ralph scripts call these methods instead of `bd` directly, enabling
 * the system to work with any task backend.
 */

/** Minimal task representation for queue operations */
export interface Task {
  /** Unique task identifier */
  id: string;
  /** Short description of the task */
  title: string;
  /** Current task status */
  status: string;
}

/** Full task details including description and metadata */
export interface TaskDetail extends Task {
  /** Full task description/requirements */
  description: string;
  /** Labels/tags attached to the task */
  labels: string[];
}

/** Abstract task provider interface */
export interface TaskProvider {
  /** Get all tasks with status "ready" (available for processing) */
  ready(): Promise<Task[]>;

  /** Get full details of a specific task */
  show(id: string): Promise<TaskDetail>;

  /** Update fields on a task (e.g., status) */
  update(id: string, fields: { status?: string }): Promise<void>;

  /** Close a task with a completion reason */
  close(id: string, reason: string): Promise<void>;

  /** Add a label/tag to a task */
  addLabel(id: string, label: string): Promise<void>;

  /** Sync task state with the remote backend (no-op for filesystem provider) */
  sync(): Promise<void>;
}
