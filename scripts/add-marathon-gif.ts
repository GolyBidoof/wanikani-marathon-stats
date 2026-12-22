#!/usr/bin/env node
import { addMarathonGif } from './lib/cardPreviews.ts';

function printHelp() {
  console.log(`Add or replace a marathon GIF and regenerate its card preview.

Usage:
  npm run add-marathon-gif -- --name "Spring 2027" --file ~/Downloads/spring.gif

Options:
  --name <Season Year>   e.g. "Spring 2027"
  --file <path>          source .gif to install under public/
  --help
`);
}

function parseArgs(argv: string[]) {
  const parsed: { name: string | null; file: string | null; help: boolean } = {
    name: null,
    file: null,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--help' || argument === '-h') parsed.help = true;
    else if (argument === '--name') {
      const nameParts: string[] = [];
      while (index + 1 < argv.length && !argv[index + 1].startsWith('-')) {
        nameParts.push(argv[++index]);
      }
      parsed.name = nameParts.join(' ') || null;
    } else if (argument === '--file') parsed.file = argv[++index] ?? null;
    else throw new Error(`Unknown argument: ${argument}`);
  }

  return parsed;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }
  if (!args.name?.trim() || !args.file?.trim()) {
    printHelp();
    throw new Error('--name and --file are required');
  }

  const result = await addMarathonGif(args.name.trim(), args.file.trim());
  console.log(`Installed public/${result.filename}`);
  console.log(`Preview: ${result.preview.preview} (accent ${result.preview.accent})`);
}

main().catch((error) => {
  console.error(`\nError: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
