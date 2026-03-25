/**
 * Tests for the FilesystemProvider task provider.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { FilesystemProvider } from '../src/task-providers/filesystem.js';

describe('FilesystemProvider', () => {
  let testDir: string;
  let provider: FilesystemProvider;

  beforeEach(() => {
    testDir = join(tmpdir(), `ralph-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    mkdirSync(testDir, { recursive: true });
    provider = new FilesystemProvider(testDir);
  });

  afterEach(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it('creates task directory on first operation', () => {
    provider.createTask('TEST-1', 'Test task');
    expect(existsSync(join(testDir, '.ralph', 'tasks'))).toBe(true);
  });

  it('creates a task with ready status', () => {
    provider.createTask('TEST-1', 'Test task', 'A test description');

    const taskFile = join(testDir, '.ralph', 'tasks', 'TEST-1.json');
    expect(existsSync(taskFile)).toBe(true);
  });

  it('lists ready tasks', async () => {
    provider.createTask('T-1', 'First task');
    provider.createTask('T-2', 'Second task');

    const tasks = await provider.ready();
    expect(tasks).toHaveLength(2);
    expect(tasks.map((t) => t.id)).toContain('T-1');
    expect(tasks.map((t) => t.id)).toContain('T-2');
  });

  it('shows task details', async () => {
    provider.createTask('T-1', 'First task', 'Detailed description');

    const detail = await provider.show('T-1');
    expect(detail.id).toBe('T-1');
    expect(detail.title).toBe('First task');
    expect(detail.description).toBe('Detailed description');
    expect(detail.status).toBe('ready');
    expect(detail.labels).toEqual([]);
  });

  it('updates task status', async () => {
    provider.createTask('T-1', 'First task');
    await provider.update('T-1', { status: 'in_progress' });

    const detail = await provider.show('T-1');
    expect(detail.status).toBe('in_progress');

    // Should no longer appear in ready list
    const readyTasks = await provider.ready();
    expect(readyTasks).toHaveLength(0);
  });

  it('closes a task with a reason', async () => {
    provider.createTask('T-1', 'First task');
    await provider.close('T-1', 'QA passed');

    const detail = await provider.show('T-1');
    expect(detail.status).toBe('closed');
  });

  it('adds labels to a task', async () => {
    provider.createTask('T-1', 'First task');
    await provider.addLabel('T-1', 'urgent');
    await provider.addLabel('T-1', 'bugfix');

    const detail = await provider.show('T-1');
    expect(detail.labels).toContain('urgent');
    expect(detail.labels).toContain('bugfix');
  });

  it('does not duplicate labels', async () => {
    provider.createTask('T-1', 'First task');
    await provider.addLabel('T-1', 'urgent');
    await provider.addLabel('T-1', 'urgent');

    const detail = await provider.show('T-1');
    expect(detail.labels.filter((l) => l === 'urgent')).toHaveLength(1);
  });

  it('throws when showing a non-existent task', async () => {
    await expect(provider.show('NOPE')).rejects.toThrow();
  });

  it('sync is a no-op for filesystem provider', async () => {
    // Should not throw
    await provider.sync();
  });
});
