#!/usr/bin/env node

// Ralph Wiggum CLI entry point
// Delegates to the compiled TypeScript CLI module

import('../dist/cli/index.js').catch((err) => {
  console.error('Failed to load ralph CLI. Have you run `npm run build`?');
  console.error(err.message);
  process.exit(1);
});
