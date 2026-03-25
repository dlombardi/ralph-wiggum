/**
 * Seed Database Step - Parse checklist and seed test data
 *
 * Step 3 in the QA pipeline.
 * Parses the QA checklist, pre-fetches test session for user ID,
 * and seeds the database with test data.
 */

import type { PipelineStep, PipelineContext } from '../types.js';
import { parseChecklistJSON } from '../../checklist-parser.js';
import { seedPreview } from '../../seed-preview.js';
import { isTestSessionAvailable, getTestSession } from '../../session-injector.js';

/**
 * Seed database step.
 *
 * This step performs three related operations:
 * 1. Parse the QA checklist (stored in context for later verification)
 * 2. Pre-fetch test session to get userId (if apiUrl available)
 * 3. Seed the database with test scenario (if not skipped)
 *
 * Note: No shouldSkip - checklist parsing is always needed for verifications.
 */
export const seedDatabaseStep: PipelineStep = {
  name: 'Seed database',

  async execute(ctx: PipelineContext): Promise<PipelineContext> {
    // Parse checklist (always needed for verifications, even if seeding is skipped)
    const rawChecklist = await parseChecklistJSON(ctx.config.checklistPath);

    // Pre-fetch test session to get userId for seeding
    // This creates the auth user in Supabase and syncs to public.users
    let testSession = ctx.testSession ?? null;

    if (ctx.config.apiUrl && !testSession) {
      const sessionOptions = { apiUrl: ctx.config.apiUrl };
      const sessionAvailable = await isTestSessionAvailable(ctx.config.previewUrl, sessionOptions);

      if (sessionAvailable) {
        console.log('  Creating test session for seeding...');
        try {
          testSession = await getTestSession(ctx.config.previewUrl, sessionOptions);
          console.log(`  Test user ID: ${testSession.session.user.id}\n`);
        } catch (sessionError) {
          console.warn(
            `  Warning: ${sessionError instanceof Error ? sessionError.message : String(sessionError)}`,
          );
        }
      }
    }

    // Handle skip case after parsing checklist (for verifications step)
    if (ctx.config.skipSeed) {
      console.log('[3/6] Seeding... SKIPPED\n');
      return {
        ...ctx,
        rawChecklist,
        testSession,
        seed: { success: true, scenario: 'none', duration: 0 },
      };
    }

    if (!ctx.config.apiUrl) {
      console.log('[3/6] Seeding... SKIPPED (no apiUrl provided)\n');
      return {
        ...ctx,
        rawChecklist,
        testSession,
        seed: { success: true, scenario: 'none', duration: 0 },
      };
    }

    // Perform seeding
    console.log('[3/6] Seeding...');
    const scenario = ctx.config.scenario ?? rawChecklist.scenario ?? 'empty-repo';
    const seed = await seedPreview({
      apiUrl: ctx.config.apiUrl,
      scenario,
      userId: testSession?.session.user.id,
    });

    if (!seed.success) {
      throw new Error(`Seed failed: ${seed.error}`);
    }

    console.log(`      OK (${seed.duration}ms)\n`);

    return {
      ...ctx,
      rawChecklist,
      testSession,
      seed,
    };
  },
};
