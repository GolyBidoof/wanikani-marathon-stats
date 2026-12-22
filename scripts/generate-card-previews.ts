#!/usr/bin/env node
import { generateCardPreviews } from './lib/cardPreviews.ts';

generateCardPreviews().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
