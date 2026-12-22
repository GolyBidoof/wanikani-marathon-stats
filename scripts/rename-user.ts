#!/usr/bin/env node
import { existsSync } from 'node:fs';
import type { AllStats } from '../src/types/index.ts';
import {
  PATHS,
  readJson,
  renameUserInStats,
  rewriteDerivedData,
  writeJson,
} from './lib/marathonData.ts';

function printHelp() {
  console.log(`Rename a participant across every marathon.

Usage:
  npm run rename-user -- --from "old_name" --to "New_Name"
  npm run rename-user -- --from "old_name" --to "New_Name" --dry-run

Options:
  --from <name>      current username (matched case-insensitively)
  --to <name>        new username (stored exactly as written)
  --dry-run          preview the replacement count without writing files
  --bump-date        also update data/meta.json lastUpdated to today
  --help
`);
}

function parseArgs(argv: string[]) {
  const parsed: {
    from: string | null;
    to: string | null;
    dryRun: boolean;
    bumpDate: boolean;
    help: boolean;
  } = { from: null, to: null, dryRun: false, bumpDate: false, help: false };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--help' || argument === '-h') parsed.help = true;
    else if (argument === '--dry-run') parsed.dryRun = true;
    else if (argument === '--bump-date') parsed.bumpDate = true;
    else if (argument === '--from') parsed.from = argv[++index] ?? null;
    else if (argument === '--to') parsed.to = argv[++index] ?? null;
    else throw new Error(`Unknown argument: ${argument}`);
  }

  return parsed;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }
  if (!args.from?.trim() || !args.to?.trim()) {
    printHelp();
    throw new Error('--from and --to are required');
  }

  const from = args.from.trim();
  const to = args.to.trim();
  const allStats = readJson(PATHS.allStats) as AllStats;
  const { allStats: renamedStats, replacements } = renameUserInStats(allStats, from, to);

  if (args.dryRun) {
    console.log(`Would replace ${replacements} result(s) from "${from}" with "${to}".`);
    return;
  }

  writeJson(PATHS.allStats, renamedStats);
  const previousUsers = existsSync(PATHS.users) ? (readJson(PATHS.users) as string[]) : [];
  writeJson(
    PATHS.users,
    previousUsers.map((username) =>
      username.toLowerCase() === from.toLowerCase() ? to : username,
    ),
  );

  const syncResult = rewriteDerivedData({ bumpLastUpdated: args.bumpDate });
  console.log(`Replaced ${replacements} result(s) from "${from}" with "${to}".`);
  console.log(`Updated ${PATHS.allStats}`);
  console.log(`Users: ${syncResult.users.length}`);
}

try {
  main();
} catch (error) {
  console.error(`\nError: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
