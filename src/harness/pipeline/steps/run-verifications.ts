/**
 * Run Verifications Step - Execute browser-based verification checks
 *
 * Step 4 in the QA pipeline.
 * Launches Playwright browser, injects authentication, and runs all
 * verification checks from the parsed checklist.
 */

import { chromium, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import type { PipelineStep, PipelineContext } from '../types.js';
import type { VerificationResultJSON } from '../../qa-harness.js';
import { convertToVerifications, type ParsedVerification } from '../../checklist-parser.js';
import { injectTestSession, isTestSessionAvailable } from '../../session-injector.js';
import { executeActions, formatExecutionSummary, type ActionResult } from '../../step-executor.js';

/**
 * Run verifications step.
 *
 * Launches browser, authenticates, and executes all verification checks.
 * Uses try/finally to ensure browser cleanup even on error.
 */
export const runVerificationsStep: PipelineStep = {
  name: 'Run verifications',

  async execute(ctx: PipelineContext): Promise<PipelineContext> {
    if (!ctx.rawChecklist) {
      throw new Error('Checklist not parsed - seed step must run first');
    }

    console.log('[4/6] Running verifications...');

    const headless = ctx.config.headless ?? true;
    const verifications = convertToVerifications(ctx.rawChecklist);
    const screenshotDir = `.beads/artifacts/${ctx.config.beadId}`;
    const results: VerificationResultJSON[] = [];

    // Launch browser with cleanup guarantee
    const browser = await chromium.launch({ headless });

    try {
      const page = await browser.newPage();

      // Inject authenticated test session
      await authenticateSession(page, ctx);

      // Execute each verification
      for (const verification of verifications) {
        const result = await executeVerification(
          page,
          ctx.config.previewUrl,
          verification,
          screenshotDir,
        );
        results.push(result);

        const statusIcon = result.status === 'pass' ? '✓' : '✗';
        console.log(`  ${statusIcon} ${verification.name} (${result.duration}ms)`);

        if (result.status === 'fail' && result.details) {
          console.log(`    ${result.details}`);
        }
      }

      await browser.close();

      return {
        ...ctx,
        verifications: results,
        // Clear browser reference since we closed it
        browser: undefined,
        page: undefined,
      };
    } catch (error) {
      // Ensure browser cleanup on any error
      await browser.close();
      throw error;
    }
  },
};

/**
 * Authenticate browser session if test session endpoint is available.
 */
async function authenticateSession(page: Page, ctx: PipelineContext): Promise<void> {
  const sessionOptions = { apiUrl: ctx.config.apiUrl };
  const sessionAvailable = await isTestSessionAvailable(ctx.config.previewUrl, sessionOptions);

  if (sessionAvailable) {
    console.log('  Authenticating test session...');
    try {
      const userEmail = await injectTestSession(page, ctx.config.previewUrl, sessionOptions);
      console.log(`  Authenticated as: ${userEmail}\n`);
    } catch (authError) {
      console.warn(
        `  Auth warning: ${authError instanceof Error ? authError.message : String(authError)}`,
      );
      console.log('  Continuing without authentication...\n');
    }
  } else {
    console.log('  Test session endpoint not available - skipping auth\n');
  }
}

/**
 * Execute a single verification and return structured result.
 */
async function executeVerification(
  page: Page,
  previewUrl: string,
  verification: ParsedVerification,
  screenshotDir: string,
): Promise<VerificationResultJSON> {
  const start = Date.now();

  try {
    const result = await runVerification(page, previewUrl, verification, screenshotDir);
    const duration = Date.now() - start;

    return {
      id: verification.id,
      name: verification.name,
      status: result.passed ? 'pass' : 'fail',
      details: result.details,
      duration,
      actionResults: result.actionResults,
    };
  } catch (error) {
    const duration = Date.now() - start;
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Capture screenshot on failure
    await mkdir(screenshotDir, { recursive: true });
    const screenshotPath = `${screenshotDir}/failure-${verification.name.replace(/\s+/g, '-')}.png`;
    await page.screenshot({ path: screenshotPath });

    return {
      id: verification.id,
      name: verification.name,
      status: 'fail',
      details: errorMessage,
      screenshot: screenshotPath,
      duration,
      actionResults: [],
    };
  }
}

/**
 * Run a single verification by executing its actions.
 */
async function runVerification(
  page: Page,
  previewUrl: string,
  verification: ParsedVerification,
  screenshotDir?: string,
): Promise<{ passed: boolean; details: string; actionResults: ActionResult[] }> {
  // If no actions defined, skip with warning
  if (verification.actions.length === 0) {
    return {
      passed: true,
      details: 'No actions defined - verification skipped',
      actionResults: [],
    };
  }

  // Execute all actions for this verification
  const result = await executeActions(page, verification.actions, previewUrl, {
    screenshotDir,
  });

  return {
    passed: result.passed,
    details: formatExecutionSummary(result),
    actionResults: result.results,
  };
}
