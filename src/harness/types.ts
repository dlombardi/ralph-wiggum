/**
 * QA Harness Types - JSON schemas for checklist and report formats
 *
 * Used by the Ralph v2 autonomous loop for programmatic verification.
 */

import { z } from 'zod';

// ============================================
// ACTION SCHEMAS (for qa-checklist.json)
// ============================================

const ElementRoleSchema = z.enum(['button', 'link', 'textbox', 'checkbox', 'text', 'heading', 'img', 'menuitem', 'option', 'combobox']);
const LoadStateSchema = z.enum(['load', 'domcontentloaded', 'networkidle']);

const NavigateActionSchema = z.object({
  type: z.literal('navigate'),
  path: z.string(),
});

const ClickRoleSelectorSchema = z.object({
  kind: z.literal('role'),
  role: ElementRoleSchema,
  name: z.string(),
});

const ClickTextSelectorSchema = z.object({
  kind: z.literal('text'),
  text: z.string(),
});

const ClickTestidSelectorSchema = z.object({
  kind: z.literal('testid'),
  testId: z.string(),
});

const ClickActionSchema = z.object({
  type: z.literal('click'),
  selector: z.union([ClickRoleSelectorSchema, ClickTextSelectorSchema, ClickTestidSelectorSchema]),
});

const FillActionSchema = z.object({
  type: z.literal('fill'),
  label: z.string(),
  value: z.string(),
});

const AssertTextVisibleActionSchema = z.object({
  type: z.literal('assertTextVisible'),
  text: z.string(),
});

const AssertTextNotVisibleActionSchema = z.object({
  type: z.literal('assertTextNotVisible'),
  text: z.string(),
});

const AssertElementVisibleActionSchema = z.object({
  type: z.literal('assertElementVisible'),
  role: ElementRoleSchema,
  name: z.string(),
});

const AssertElementNotVisibleActionSchema = z.object({
  type: z.literal('assertElementNotVisible'),
  role: ElementRoleSchema,
  name: z.string(),
});

const AssertUrlActionSchema = z.object({
  type: z.literal('assertUrl'),
  path: z.string(),
});

const AssertUrlContainsActionSchema = z.object({
  type: z.literal('assertUrlContains'),
  substring: z.string(),
});

const WaitForLoadStateActionSchema = z.object({
  type: z.literal('waitForLoadState'),
  state: LoadStateSchema,
});

const WaitForTextActionSchema = z.object({
  type: z.literal('waitForText'),
  text: z.string(),
});

const WaitForTextGoneActionSchema = z.object({
  type: z.literal('waitForTextGone'),
  text: z.string(),
});

const WaitActionSchema = z.object({
  type: z.literal('wait'),
  ms: z.number(),
});

const ScreenshotActionSchema = z.object({
  type: z.literal('screenshot'),
  name: z.string(),
});

const HoverActionSchema = z.object({
  type: z.literal('hover'),
  selector: z.union([ClickRoleSelectorSchema, ClickTextSelectorSchema, ClickTestidSelectorSchema]),
});

/**
 * SelectOption action - handles dropdown/select interactions
 *
 * For Base-UI Select or similar components:
 * 1. Clicks the combobox trigger (by text or role)
 * 2. Clicks the option inside the popup
 */
const SelectOptionActionSchema = z.object({
  type: z.literal('selectOption'),
  triggerText: z.string().describe('Text on the combobox trigger button to click first').optional(),
  triggerTestId: z.string().describe('data-testid of the combobox trigger to click first').optional(),
  optionText: z.string().describe('Text of the option to select from the dropdown'),
});

/** Union of all action types - used in qa-checklist.json */
export const ActionSchema = z.discriminatedUnion('type', [
  NavigateActionSchema,
  ClickActionSchema,
  FillActionSchema,
  AssertTextVisibleActionSchema,
  AssertTextNotVisibleActionSchema,
  AssertElementVisibleActionSchema,
  AssertElementNotVisibleActionSchema,
  AssertUrlActionSchema,
  AssertUrlContainsActionSchema,
  WaitForLoadStateActionSchema,
  WaitForTextActionSchema,
  WaitForTextGoneActionSchema,
  WaitActionSchema,
  ScreenshotActionSchema,
  HoverActionSchema,
  SelectOptionActionSchema,
]);
export type ActionJSON = z.infer<typeof ActionSchema>;

// ============================================
// QA CHECKLIST SCHEMA (INPUT)
// ============================================

export const ChecklistItemStatusSchema = z.enum(['pending', 'passed', 'failed']);
export type ChecklistItemStatus = z.infer<typeof ChecklistItemStatusSchema>;

export const ChecklistItemSchema = z.object({
  /** Unique identifier, e.g., "QA001" */
  id: z.string().regex(/^QA\d{3}$/),
  /** Optional link to feature in features.json */
  feature_id: z.string().optional(),
  /** Human-readable description of what to test */
  description: z.string(),
  /** Action objects to execute - see ActionSchema for format */
  actions: z.array(ActionSchema),
  /** Expected outcome when all actions pass */
  expected_result: z.string(),
  /** Current status - Phase 3 updates this */
  status: ChecklistItemStatusSchema.default('pending'),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const QAChecklistSchema = z.object({
  /** Bead ID this checklist belongs to */
  bead_id: z.string(),
  /** ISO 8601 timestamp when checklist was created */
  created_at: z.string().datetime(),
  /** Seed scenario to use (default: full-product) */
  scenario: z.string().optional(),
  /** List of verification items */
  checklist: z.array(ChecklistItemSchema),
});
export type QAChecklist = z.infer<typeof QAChecklistSchema>;

// ============================================
// QA REPORT SCHEMA (OUTPUT)
// ============================================

export const ActionResultJSONSchema = z.object({
  /** The action string as written */
  action: z.string(),
  /** Whether the action succeeded */
  success: z.boolean(),
  /** Error message if action failed */
  error: z.string().optional(),
  /** Duration in milliseconds */
  duration_ms: z.number(),
});
export type ActionResultJSON = z.infer<typeof ActionResultJSONSchema>;

export const CheckResultSchema = z.object({
  /** Matches ChecklistItem.id */
  id: z.string(),
  /** Human-readable description */
  description: z.string(),
  /** Verification status */
  status: z.enum(['passed', 'failed', 'skipped']),
  /** Total duration in milliseconds */
  duration_ms: z.number(),
  /** Number of actions executed */
  actions_executed: z.number(),
  /** Number of actions that passed */
  actions_passed: z.number(),
  /** Detailed results for each action */
  action_results: z.array(ActionResultJSONSchema),
  /** Summary error if the check failed */
  error: z.string().optional(),
  /** Path to failure screenshot if captured */
  screenshot: z.string().optional(),
});
export type CheckResult = z.infer<typeof CheckResultSchema>;

export const EnvironmentDetailsSchema = z.object({
  /** Web app URL */
  preview_url: z.string(),
  /** API URL (if separate from web) */
  api_url: z.string().optional(),
  /** Seed scenario used */
  scenario: z.string(),
  /** Whether running in local mode */
  local_mode: z.boolean(),
});
export type EnvironmentDetails = z.infer<typeof EnvironmentDetailsSchema>;

export const QAReportSchema = z.object({
  /** Bead ID this report belongs to */
  bead_id: z.string(),
  /** ISO 8601 timestamp when report was generated */
  created_at: z.string().datetime(),
  /** Iteration number (1-3) */
  iteration: z.number().min(1).max(3),

  /** Overall pass/fail status */
  status: z.enum(['passed', 'failed']),

  /** Summary statistics */
  summary: z.object({
    total_checks: z.number(),
    passed_checks: z.number(),
    failed_checks: z.number(),
    total_duration_ms: z.number(),
  }),

  /** Health check result */
  health_check: z.object({
    status: z.enum(['passed', 'failed']),
    duration_ms: z.number(),
    error: z.string().optional(),
  }),

  /** Database seed result */
  seed: z.object({
    status: z.enum(['passed', 'failed', 'skipped']),
    scenario: z.string(),
    duration_ms: z.number(),
    error: z.string().optional(),
  }),

  /** Per-check verification results */
  results: z.array(CheckResultSchema),

  /** Environment context */
  environment: EnvironmentDetailsSchema,

  /** Updated checklist with status changes (for Phase 3 to write back) */
  updated_checklist: QAChecklistSchema,
});
export type QAReport = z.infer<typeof QAReportSchema>;
