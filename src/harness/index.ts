/**
 * QA Harness - Automated verification for the three-phase agentic workflow
 *
 * This harness automates Phase 3 verification:
 * 1. Health check the preview deployment
 * 2. Seed the preview with test data
 * 3. Run browser-based verification against qa-checklist.json
 * 4. Generate qa-report.json with results
 */

export { runQAHarness, type QAHarnessConfig, type QAHarnessResult, type VerificationResult, type VerificationResultJSON } from './qa-harness.js';
export { seedPreview, type SeedConfig, type SeedResult } from './seed-preview.js';
export { generateReport, generateJSONReport, type ReportConfig, type JSONReportConfig, type VerificationResultWithActions } from './report-generator.js';
export { parseChecklistJSON, convertToVerifications, type ParsedVerification } from './checklist-parser.js';
export * from './types.js';
