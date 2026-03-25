/**
 * Checklist Parser - Parse JSON checklist files for QA verification
 *
 * Converts qa-checklist.json to internal verification format used by the harness.
 */

import { readFile } from 'node:fs/promises';
import { QAChecklistSchema, type QAChecklist, type ChecklistItem } from './types.js';
import { type Action } from './action-parser.js';

/**
 * Parse a JSON checklist file and validate against schema
 */
export async function parseChecklistJSON(path: string): Promise<QAChecklist> {
  const content = await readFile(path, 'utf-8');
  const data = JSON.parse(content);
  return QAChecklistSchema.parse(data);
}

/**
 * Get actions from checklist item - already validated as Action objects by Zod
 * ActionJSON from types.ts is structurally equivalent to Action from action-parser.ts
 */
export function parseChecklistItemActions(item: ChecklistItem): Action[] {
  return item.actions as Action[];
}

/**
 * Internal verification format used by qa-harness.ts
 */
export interface ParsedVerification {
  /** Unique identifier, e.g., "QA001" */
  id: string;
  /** Display name: "QA001: Description" */
  name: string;
  /** Parsed action objects */
  actions: Action[];
  /** Expected outcome */
  expected: string;
}

/**
 * Convert JSON checklist to internal verification format
 */
export function convertToVerifications(checklist: QAChecklist): ParsedVerification[] {
  return checklist.checklist.map((item) => ({
    id: item.id,
    name: `${item.id}: ${item.description}`,
    actions: parseChecklistItemActions(item),
    expected: item.expected_result,
  }));
}
