/**
 * Session Injector - Inject authenticated test sessions into browser
 *
 * This module handles authentication for QA automation by:
 * 1. Calling the test session API endpoint
 * 2. Injecting the session data into browser localStorage
 * 3. Reloading the page to pick up the authenticated state
 */

import type { Page } from '@playwright/test';

export interface TestSessionResponse {
  session: {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    expires_at: number;
    token_type: 'bearer';
    user: {
      id: string;
      email: string;
      user_metadata: Record<string, unknown>;
    };
  };
  storageKey: string;
  storageData: Record<string, unknown>;
}

interface TestSessionError {
  error: {
    code: string;
    message: string;
  };
}

/**
 * Build the API URL for the test session endpoint
 *
 * @param previewUrl - The web app URL
 * @param apiUrl - Optional separate API URL
 */
function getTestSessionUrl(previewUrl: string, apiUrl?: string): string {
  if (apiUrl) {
    // Use separate API URL
    const url = new URL(apiUrl);
    return `${url.origin}/api/test/session`;
  }
  // Fallback: API on same host as web app
  const url = new URL(previewUrl);
  return `${url.origin}/api/test/session`;
}

/**
 * Inject an authenticated test session into the browser
 *
 * @param page - Playwright page instance
 * @param previewUrl - The web app URL to authenticate against
 * @param options - Configuration options
 * @param options.apiUrl - Optional separate API URL
 * @returns The test user's email for logging
 * @throws Error if session creation or injection fails
 */
export async function injectTestSession(
  page: Page,
  previewUrl: string,
  options: { apiUrl?: string } = {},
): Promise<string> {
  const { apiUrl } = options;
  const sessionUrl = getTestSessionUrl(previewUrl, apiUrl);

  // Create the test session via API
  const response = await fetch(sessionUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorBody = (await response.json()) as TestSessionError;
    throw new Error(
      `Failed to create test session: ${errorBody.error?.message ?? response.statusText}`,
    );
  }

  const data = (await response.json()) as TestSessionResponse;

  // Navigate to the web app origin (required for localStorage access)
  const targetUrl = new URL(previewUrl);
  await page.goto(targetUrl.origin, { waitUntil: 'domcontentloaded' });

  // Inject session data into localStorage
  await page.evaluate(
    ({ storageKey, storageData }) => {
      localStorage.setItem(storageKey, JSON.stringify(storageData));
    },
    { storageKey: data.storageKey, storageData: data.storageData },
  );

  // Reload to pick up the session
  await page.reload({ waitUntil: 'networkidle' });

  // Return the test user's email for logging
  return data.session.user.email;
}

/**
 * Check if the test session endpoint is available
 *
 * @param previewUrl - The web app URL to check
 * @param options - Configuration options
 * @param options.apiUrl - Optional separate API URL
 * @returns Whether the endpoint is available
 */
export async function isTestSessionAvailable(
  previewUrl: string,
  options: { apiUrl?: string } = {},
): Promise<boolean> {
  const { apiUrl } = options;
  const sessionUrl = getTestSessionUrl(previewUrl, apiUrl);

  try {
    const response = await fetch(sessionUrl, {
      method: 'GET',
    });

    if (response.ok) {
      const data = (await response.json()) as { available: boolean };
      return data.available === true;
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Get or create a test session without browser injection
 *
 * Use this when you need the userId before browser automation starts
 * (e.g., to pass userId to the seed endpoint).
 *
 * @param previewUrl - The web app URL
 * @param options - Configuration options
 * @returns The test session response including userId
 */
export async function getTestSession(
  previewUrl: string,
  options: { apiUrl?: string } = {},
): Promise<TestSessionResponse> {
  const { apiUrl } = options;
  const sessionUrl = getTestSessionUrl(previewUrl, apiUrl);

  const response = await fetch(sessionUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorBody = (await response.json()) as TestSessionError;
    throw new Error(
      `Failed to create test session: ${errorBody.error?.message ?? response.statusText}`,
    );
  }

  return (await response.json()) as TestSessionResponse;
}

/**
 * Clear the test session from the browser
 *
 * @param page - Playwright page instance
 * @param previewUrl - The preview URL (for storage key extraction)
 */
export async function clearTestSession(page: Page, _previewUrl: string): Promise<void> {

  // Clear all Supabase auth-related localStorage items
  await page.evaluate(() => {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key));
  });
}
