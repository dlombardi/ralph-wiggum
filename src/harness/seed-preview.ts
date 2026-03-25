/**
 * Seed Preview - Load test data scenarios into preview deployments
 *
 * Calls the seed API endpoint on the preview to reset and
 * populate with test data for QA verification.
 */

export interface SeedConfig {
  /** API URL where seed route exists (Railway) */
  apiUrl: string;
  /** Scenario name to load */
  scenario: string;
  /** User ID from test-session (overrides scenario's default user) */
  userId?: string;
  /** Timeout in milliseconds (default: 30000) */
  timeout?: number;
}

export interface SeedResult {
  success: boolean;
  scenario: string;
  error?: string;
  duration: number;
}

/**
 * Seed the preview deployment with test data via the API server
 */
export async function seedPreview(config: SeedConfig): Promise<SeedResult> {
  const start = Date.now();
  const timeout = config.timeout ?? 30000;
  const seedUrl = `${config.apiUrl}/api/seed`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    const response = await fetch(seedUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        scenario: config.scenario,
        ...(config.userId && { userId: config.userId }),
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorText = await response.text();
      return {
        success: false,
        scenario: config.scenario,
        error: `Seed endpoint returned ${response.status}: ${errorText}`,
        duration: Date.now() - start,
      };
    }

    return {
      success: true,
      scenario: config.scenario,
      duration: Date.now() - start,
    };
  } catch (error) {
    return {
      success: false,
      scenario: config.scenario,
      error: error instanceof Error ? error.message : String(error),
      duration: Date.now() - start,
    };
  }
}

