/**
 * Task provider factory — creates the appropriate provider based on config.
 */

import type { TaskProvider } from './interface.js';
import { BeadsViewerProvider } from './beads-viewer.js';
import { FilesystemProvider } from './filesystem.js';

export type { Task, TaskDetail, TaskProvider } from './interface.js';
export { BeadsViewerProvider } from './beads-viewer.js';
export { FilesystemProvider } from './filesystem.js';

/**
 * Create a TaskProvider instance based on the configured provider name.
 *
 * @param providerName - "beads_viewer" or "filesystem"
 * @param projectRoot - Project root directory (needed for filesystem provider)
 */
export function createTaskProvider(providerName: string, projectRoot: string): TaskProvider {
  switch (providerName) {
    case 'beads_viewer':
      return new BeadsViewerProvider();
    case 'filesystem':
      return new FilesystemProvider(projectRoot);
    default:
      throw new Error(
        `Unknown task provider: "${providerName}". ` +
        'Valid providers: beads_viewer, filesystem'
      );
  }
}
