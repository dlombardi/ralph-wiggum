/**
 * Timeout constants for QA Harness operations
 *
 * Centralized timeout configuration to ensure consistency across the harness.
 * All values are in milliseconds.
 */

export const TIMEOUTS = {
  /** Default harness timeout (5 minutes) */
  HARNESS_DEFAULT: 300_000,

  /** Delay between health check retries */
  HEALTH_RETRY_DELAY: 10_000,

  /** Element visibility assertion timeout */
  ELEMENT_VISIBILITY: 10_000,

  /** Wait for text to appear timeout */
  WAIT_FOR_TEXT: 30_000,

  /** Wait for local servers to be ready */
  SERVER_READY: 60_000,

  /** Polling interval for server readiness */
  SERVER_POLL: 2_000,

  /** Database seed operation timeout */
  SEED_TIMEOUT: 30_000,

  /** Maximum health check retries */
  HEALTH_MAX_RETRIES: 3,
} as const;

/** Server port configuration */
export const PORTS = {
  /** Default web server port */
  WEB: 3000,

  /** Default API server port */
  API: 3001,
} as const;

/** Default URLs for local development */
export const LOCAL_URLS = {
  WEB: `http://localhost:${PORTS.WEB}`,
  API: `http://localhost:${PORTS.API}`,
} as const;
