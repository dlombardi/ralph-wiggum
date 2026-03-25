/**
 * Server Readiness Checker - Utilities for checking local dev server status
 *
 * Used by the QA harness to ensure local servers are ready before running tests.
 */

export interface ServerStatus {
  ready: boolean;
  url: string;
  error?: string;
  responseTime?: number;
}

export interface ServersStatus {
  web: ServerStatus;
  api: ServerStatus;
  allReady: boolean;
}

interface WaitOptions {
  /** Timeout in milliseconds (default: 60000) */
  timeout?: number;
  /** Poll interval in milliseconds (default: 2000) */
  interval?: number;
  /** Whether to log progress (default: true) */
  verbose?: boolean;
  /** Health check endpoint path (default: '/api/health/live') */
  healthEndpoint?: string;
}

/**
 * Check if the web server is ready.
 * Considers any HTML response as success.
 */
async function checkWebServer(url: string): Promise<ServerStatus> {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'text/html' },
    });

    clearTimeout(timeoutId);
    const responseTime = Date.now() - start;

    // Web server is ready if it returns any response (even redirects)
    if (response.ok || response.status === 302 || response.status === 301) {
      return { ready: true, url, responseTime };
    }

    return {
      ready: false,
      url,
      error: `HTTP ${response.status}: ${response.statusText}`,
      responseTime,
    };
  } catch (error) {
    return {
      ready: false,
      url,
      error: error instanceof Error ? error.message : String(error),
      responseTime: Date.now() - start,
    };
  }
}

/**
 * Check if the API server is ready.
 * Uses the configured health endpoint.
 */
async function checkApiServer(url: string, healthEndpoint: string = '/api/health/live'): Promise<ServerStatus> {
  const start = Date.now();
  const healthUrl = `${url}${healthEndpoint}`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(healthUrl, { signal: controller.signal });

    clearTimeout(timeoutId);
    const responseTime = Date.now() - start;

    if (response.ok) {
      return { ready: true, url, responseTime };
    }

    return {
      ready: false,
      url,
      error: `HTTP ${response.status}: ${response.statusText}`,
      responseTime,
    };
  } catch (error) {
    return {
      ready: false,
      url,
      error: error instanceof Error ? error.message : String(error),
      responseTime: Date.now() - start,
    };
  }
}

/**
 * Check the status of both web and API servers.
 */
export async function checkServers(webUrl: string, apiUrl: string, healthEndpoint?: string): Promise<ServersStatus> {
  const [web, api] = await Promise.all([checkWebServer(webUrl), checkApiServer(apiUrl, healthEndpoint)]);

  return {
    web,
    api,
    allReady: web.ready && api.ready,
  };
}

/**
 * Wait for both servers to be ready.
 *
 * @param webUrl - URL of the web server
 * @param apiUrl - URL of the API server
 * @param options - Wait options (timeout, interval, verbose)
 * @returns Final server status
 */
export async function waitForServers(
  webUrl: string,
  apiUrl: string,
  options: WaitOptions = {},
): Promise<ServersStatus> {
  const { timeout = 60000, interval = 2000, verbose = true, healthEndpoint } = options;

  const startTime = Date.now();
  let lastStatus: ServersStatus | null = null;
  let attempts = 0;

  while (Date.now() - startTime < timeout) {
    attempts++;
    const status = await checkServers(webUrl, apiUrl, healthEndpoint);
    lastStatus = status;

    if (status.allReady) {
      if (verbose) {
        console.log(`  Servers ready after ${attempts} attempt(s)`);
        console.log(`    Web: ${status.web.responseTime}ms`);
        console.log(`    API: ${status.api.responseTime}ms`);
      }
      return status;
    }

    if (verbose && attempts === 1) {
      console.log('  Waiting for servers...');
      if (!status.web.ready) {
        console.log(`    Web (${webUrl}): ${status.web.error}`);
      }
      if (!status.api.ready) {
        console.log(`    API (${apiUrl}): ${status.api.error}`);
      }
    }

    // Wait before next check
    await new Promise((resolve) => setTimeout(resolve, interval));
  }

  // Timeout reached
  if (verbose) {
    console.log(`  Timeout after ${attempts} attempts (${timeout}ms)`);
  }

  return (
    lastStatus ?? {
      web: { ready: false, url: webUrl, error: 'Timeout' },
      api: { ready: false, url: apiUrl, error: 'Timeout' },
      allReady: false,
    }
  );
}

/**
 * Format server status for display.
 */
export function formatServerStatus(status: ServersStatus): string {
  const webStatus = status.web.ready
    ? `OK (${status.web.responseTime}ms)`
    : `FAIL: ${status.web.error}`;
  const apiStatus = status.api.ready
    ? `OK (${status.api.responseTime}ms)`
    : `FAIL: ${status.api.error}`;

  return `Web: ${webStatus}\nAPI: ${apiStatus}`;
}
