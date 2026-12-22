import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marathonNameToGifFilename } from '../../src/utils/parseMarathonTable.ts';
import type { AllStats } from '../../src/types/index.ts';

const scriptsDirectory = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(scriptsDirectory, '../..');
export const DATA_DIR = join(ROOT, 'data');
export const PUBLIC_DIR = join(ROOT, 'public');

export const PATHS = {
  allStats: join(DATA_DIR, 'all_stats.json'),
  users: join(DATA_DIR, 'users.json'),
  meta: join(DATA_DIR, 'meta.json'),
  gifs: join(DATA_DIR, 'gifs.json'),
  threads: join(DATA_DIR, 'marathon-threads.json'),
  site: join(DATA_DIR, 'site.json'),
  readme: join(ROOT, 'README.md'),
};

export type SiteCredits = {
  founder: string;
  founderMarathons: number;
  organizers: { lead: string; crew: { en: string; ja: string } };
  previousOrganizers: Array<{ name: string; role: string }>;
  curator: string;
};

export type SiteConfig = {
  name: string;
  title: string;
  description: string;
  url: string;
  forumsUrl: string;
  organizationUrl: string;
  latestMarathon: {
    name: string;
    threadUrl: string;
  };
  credits: SiteCredits;
};

export function readJson(filePath: string) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

export function writeJson(filePath: string, value: unknown) {
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

export function latestMarathonThreadLabel(marathonName: string) {
  return `${marathonName} Readathon Thread`;
}

const MARATHON_NAME_PATTERN = /^(Spring|Summer|Fall|Autumn|Winter)\s+\d{4}$/;

export function validateMarathonName(marathonName: string) {
  if (!MARATHON_NAME_PATTERN.test(marathonName)) {
    throw new Error(`Marathon name must look like "Spring 2027" (received "${marathonName}")`);
  }
}

export function normalizeThreadUrl(threadUrl: string) {
  const url = new URL(threadUrl.trim());
  url.search = '';
  url.hash = '';
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments[0] === 't') {
    if (/^\d+$/.test(segments[1] ?? '')) {
      url.pathname = `/${segments.slice(0, 2).join('/')}`;
    } else if (/^\d+$/.test(segments[2] ?? '')) {
      url.pathname = `/${segments.slice(0, 3).join('/')}`;
    }
  }
  return url.toString().replace(/\/$/, '');
}

const README_LINKS_HEADING = '## Visit us and join the next one here!';

function readmeCommunityIntro(site: SiteConfig) {
  const { credits } = site;
  return `The tradition was started by **${credits.founder}**, and these days the events are organized by **${credits.organizers.lead}** and the ${credits.organizers.crew.en} on the forums. This stats page is just a friendly place to look back on our efforts to learn Japanese together: search for a username, look at the past marathons, and make a shareable achievement card if you like.`;
}

function readmeCredits(site: SiteConfig) {
  const { credits } = site;
  const previous = [...credits.previousOrganizers]
    .reverse()
    .map((organizer) => `- **${organizer.name}** - ${organizer.role}`);
  return [
    `- **${credits.organizers.lead}** and the [${credits.organizers.crew.en}](${site.organizationUrl}) - keep the readathons going`,
    ...previous,
    `- **${credits.founder}** - started the whole tradition`,
    `- **${credits.curator}** - built and tends this tracker.`,
    '- **Twemoji** (CC-BY 4.0) - the reader badge emoji artwork in `public/badges/emoji`.',
  ].join('\n');
}

export function syncReadme(site: SiteConfig = readJson(PATHS.site) as SiteConfig) {
  const readme = readFileSync(PATHS.readme, 'utf8');
  const threadLabel = latestMarathonThreadLabel(site.latestMarathon.name);
  const linksSection = `${README_LINKS_HEADING}

- [${threadLabel}](${site.latestMarathon.threadUrl})
- [WaniKani Community Forums](${site.forumsUrl})
`;

  const linksSectionPattern = new RegExp(
    `${README_LINKS_HEADING.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n\\n(?:- .+\\n)+`,
  );
  if (!linksSectionPattern.test(readme)) {
    throw new Error(`Could not find "${README_LINKS_HEADING}" section in README.md to update`);
  }
  const introPattern = /^The tradition was started by [^\n]+/m;
  if (!introPattern.test(readme)) {
    throw new Error('Could not find the community intro paragraph in README.md to update');
  }
  const creditsPattern = /(## Credits\n\n)(?:- .+\n)+/;
  if (!creditsPattern.test(readme)) {
    throw new Error('Could not find the "## Credits" section in README.md to update');
  }

  const updated = readme
    .replace(linksSectionPattern, () => linksSection)
    .replace(introPattern, () => readmeCommunityIntro(site))
    .replace(creditsPattern, (_match, heading: string) => `${heading}${readmeCredits(site)}\n`);
  writeFileSync(PATHS.readme, updated, 'utf8');
  return {
    threadLabel,
    threadUrl: site.latestMarathon.threadUrl,
    forumsUrl: site.forumsUrl,
  };
}

export function updateLatestMarathon(marathonName: string, threadUrl: string) {
  validateMarathonName(marathonName);
  const normalizedUrl = normalizeThreadUrl(threadUrl);
  const site = readJson(PATHS.site) as SiteConfig;
  const threads = readJson(PATHS.threads) as Record<string, string>;
  site.latestMarathon = {
    name: marathonName,
    threadUrl: normalizedUrl,
  };
  threads[marathonName] = normalizedUrl;
  const sortedThreads = Object.fromEntries(
    sortMarathonNames(Object.keys(threads)).map((name) => [name, threads[name]]),
  );
  writeJson(PATHS.site, site);
  writeJson(PATHS.threads, sortedThreads);
  syncReadme(site);
  return site.latestMarathon;
}

export function formatToday(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function sortMarathonNames(marathonNames: string[]) {
  const seasonOrder: Record<string, number> = {
    Winter: 4,
    Fall: 3,
    Autumn: 3,
    Summer: 2,
    Spring: 1,
  };
  return [...marathonNames].sort((leftName, rightName) => {
    const chronologicalValue = (marathonName: string) => {
      const [season, year] = marathonName.split(' ');
      return Number(year) * 10 + (seasonOrder[season] || 0);
    };
    return chronologicalValue(leftName) - chronologicalValue(rightName);
  });
}

export function buildUsersList(
  allStats: Record<string, Array<{ user: string }>>,
  preferredUsernameCasing: string[] = [],
) {
  const usernamesByLowercase = new Map<string, string>();

  for (const participants of Object.values(allStats)) {
    for (const participant of participants) {
      const lowercaseUsername = participant.user.toLowerCase();
      if (!usernamesByLowercase.has(lowercaseUsername)) {
        usernamesByLowercase.set(lowercaseUsername, participant.user);
      }
    }
  }

  for (const username of preferredUsernameCasing) {
    const lowercaseUsername = username.toLowerCase();
    if (usernamesByLowercase.has(lowercaseUsername)) {
      usernamesByLowercase.set(lowercaseUsername, username);
    }
  }

  return [...usernamesByLowercase.values()].sort((left, right) =>
    left.localeCompare(right, undefined, { sensitivity: 'base' }),
  );
}

export function renameUserInStats(allStats: AllStats, from: string, to: string) {
  const fromName = from.trim();
  const toName = to.trim();
  if (!fromName || !toName) throw new Error('Both --from and --to are required.');
  if (fromName === toName) throw new Error('The old and new usernames are identical.');

  const fromLower = fromName.toLowerCase();
  const toLower = toName.toLowerCase();
  let replacements = 0;
  const renamedStats: AllStats = {};

  for (const [marathonName, participants] of Object.entries(allStats)) {
    if (
      fromLower !== toLower &&
      participants.some((participant) => participant.user.toLowerCase() === toLower)
    ) {
      throw new Error(
        `Cannot rename "${fromName}" to "${toName}": ${marathonName} already includes "${toName}".`,
      );
    }
    renamedStats[marathonName] = participants.map((participant) => {
      if (participant.user.toLowerCase() !== fromLower) return participant;
      replacements += 1;
      return { ...participant, user: toName };
    });
  }

  if (replacements === 0) throw new Error(`No participant named "${fromName}" was found.`);
  return { allStats: renamedStats, replacements };
}

export function syncGifList(allStats: Record<string, unknown>) {
  const publicGifFilenames = new Set(
    existsSync(PUBLIC_DIR)
      ? readdirSync(PUBLIC_DIR).filter((filename) => filename.toLowerCase().endsWith('.gif'))
      : [],
  );

  const availableGifFilenames: string[] = [];
  const missingGifs: Array<{ marathon: string; gif: string }> = [];

  for (const marathonName of sortMarathonNames(Object.keys(allStats))) {
    const gifFilename = marathonNameToGifFilename(marathonName);
    if (publicGifFilenames.has(gifFilename)) {
      availableGifFilenames.push(gifFilename);
    } else {
      missingGifs.push({ marathon: marathonName, gif: gifFilename });
    }
  }

  return { gifs: availableGifFilenames, missing: missingGifs };
}

export function rewriteDerivedData({
  bumpLastUpdated = false,
  today = formatToday(),
}: {
  bumpLastUpdated?: boolean;
  today?: string;
} = {}) {
  const allStats = readJson(PATHS.allStats) as Record<string, Array<{ user: string }>>;
  const previousUsers = existsSync(PATHS.users) ? (readJson(PATHS.users) as string[]) : [];
  const users = buildUsersList(allStats, previousUsers);
  const { gifs, missing } = syncGifList(allStats);

  writeJson(PATHS.users, users);
  writeJson(PATHS.gifs, gifs);
  const readmeLinks = syncReadme();

  if (bumpLastUpdated) {
    const meta = existsSync(PATHS.meta) ? (readJson(PATHS.meta) as Record<string, string>) : {};
    meta.lastUpdated = today;
    writeJson(PATHS.meta, meta);
  }

  return { users, gifs, missing, marathonCount: Object.keys(allStats).length, readmeLinks };
}

export function upsertMarathon(
  marathonName: string,
  participants: unknown[],
  { dryRun = false, bumpLastUpdated = true }: { dryRun?: boolean; bumpLastUpdated?: boolean } = {},
) {
  validateMarathonName(marathonName);
  const allStats = readJson(PATHS.allStats) as Record<string, unknown>;
  const statsWithUpsertedMarathon = { ...allStats, [marathonName]: participants };
  const chronologicallyOrderedStats: Record<string, unknown> = {};

  for (const name of sortMarathonNames(Object.keys(statsWithUpsertedMarathon))) {
    chronologicallyOrderedStats[name] = statsWithUpsertedMarathon[name];
  }

  if (!dryRun) {
    writeJson(PATHS.allStats, chronologicallyOrderedStats);
    return rewriteDerivedData({ bumpLastUpdated });
  }

  const previousUsers = existsSync(PATHS.users) ? (readJson(PATHS.users) as string[]) : [];
  return {
    users: buildUsersList(
      chronologicallyOrderedStats as Record<string, Array<{ user: string }>>,
      previousUsers,
    ),
    ...syncGifList(chronologicallyOrderedStats),
    marathonCount: Object.keys(chronologicallyOrderedStats).length,
    dryRunStats: chronologicallyOrderedStats,
  };
}
