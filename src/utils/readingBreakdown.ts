import { SITE } from '../constants';
import { personIdForUsername } from './anonymization';

export const READING_BREAKDOWN_SEASON = SITE.latestMarathon.name;

export const MAIN_CATEGORY_KEYS = [
  'manga_and_comics',
  'prose',
  'video_games_and_visual_novels',
  'others',
] as const;
export type MainCategoryKey = (typeof MAIN_CATEGORY_KEYS)[number];

export const READING_METRIC_KEYS = ['time', 'pages', 'characters', 'sources'] as const;
export type ReadingMetricKey = (typeof READING_METRIC_KEYS)[number];

export const MAIN_CATEGORY_COLORS: Record<MainCategoryKey, string> = {
  manga_and_comics: '#F72585',
  prose: '#A78BFA',
  video_games_and_visual_novels: '#4CC9F0',
  others: '#FFD166',
};

/** Similar shades of the parent category color, one per detailed category. */
export const SUBCATEGORY_COLORS: Record<MainCategoryKey, Record<string, string>> = {
  manga_and_comics: {
    manga: '#F72585',
    webcomic: '#FF70AD',
    unspecified: '#B81C64',
  },
  prose: {
    novel: '#A78BFA',
    light_novel: '#C4B0FF',
    childrens_novel: '#8C6DE8',
    short_story: '#7258C9',
    nonfiction: '#DDD0FF',
    unspecified: '#5F4AA5',
  },
  video_games_and_visual_novels: {
    visual_novel: '#4CC9F0',
    video_game: '#2E9BC9',
    unspecified: '#227A9D',
  },
  others: {
    textbook: '#FFD166',
    graded_reader: '#FFE3A1',
    unknown: '#D9A43A',
    unspecified: '#B48122',
  },
};

export type ReadingMetricValues = Record<ReadingMetricKey, number | null>;

type RawMetricValues = Partial<Record<ReadingMetricKey, number | null>>;

type RawVolumeInfo = {
  label?: string | null;
  labels?: string[];
  numbers?: number[];
  count?: number | null;
  raw?: string | null;
};

type RawTitleVolume = {
  id: string | number;
  title_ja?: string | null;
  title_en?: string | null;
  volume?: RawVolumeInfo | null;
  metrics?: RawMetricValues;
};

type RawReader = {
  user_id?: string;
  username?: string | null;
  /** Legacy unanonymized field; treated as username when no user_id is present. */
  user?: string;
  metrics?: RawMetricValues;
  volume_count?: number | null;
  volume_labels?: string[];
  marathon_names?: string[];
};

type RawTitle = {
  title_ja?: string | null;
  title_en?: string | null;
  reader_count?: number | null;
  readers?: RawReader[];
  marathon_names?: string[];
  marathon_volume_labels?: Record<string, string[]>;
  volume_count?: number | null;
  volume_labels?: string[];
  metrics?: RawMetricValues;
  volumes?: RawTitleVolume[];
};

type RawSubcategory = {
  key: string;
  metrics?: RawMetricValues;
  titles?: RawTitle[];
};

type RawCategory = {
  totals?: RawMetricValues;
  subcategories?: RawSubcategory[];
};

type RawUserBreakdown = Partial<Record<MainCategoryKey, RawCategory>> & {
  totals?: RawMetricValues;
  reported_totals?: RawMetricValues;
  not_accounted_for?: RawMetricValues;
};

type RawBreakdownMetadata = {
  season?: string;
};

type RawUserBreakdownFile = {
  metadata?: RawBreakdownMetadata;
  users?: Record<string, RawUserBreakdown>;
};

type RawMarathonBreakdownFile = {
  metadata?: RawBreakdownMetadata;
  marathon?: RawUserBreakdown;
};

const userBreakdownModules = import.meta.glob<RawUserBreakdownFile>(
  '../../data-analysis/*/*-reading-breakdown-by-user.json',
  { eager: true, import: 'default' },
);
const marathonBreakdownModules = import.meta.glob<RawMarathonBreakdownFile>(
  '../../data-analysis/*/*-reading-breakdown-marathon.json',
  { eager: true, import: 'default' },
);

const USER_BREAKDOWNS_BY_MARATHON: Record<string, Record<string, RawUserBreakdown>> = {};
for (const file of Object.values(userBreakdownModules)) {
  const season = file.metadata?.season;
  if (season && file.users) USER_BREAKDOWNS_BY_MARATHON[season] = file.users;
}

const MARATHON_BREAKDOWNS: Record<string, RawUserBreakdown> = {};
for (const file of Object.values(marathonBreakdownModules)) {
  const season = file.metadata?.season;
  if (season && file.marathon) MARATHON_BREAKDOWNS[season] = file.marathon;
}

export const AVAILABLE_BREAKDOWN_MARATHON_NAMES = Object.keys(MARATHON_BREAKDOWNS);

export function hasMarathonBreakdown(marathonName: string): boolean {
  return marathonName in MARATHON_BREAKDOWNS;
}

const MARATHON_SUBCATEGORY_ORDER: Record<MainCategoryKey, string[]> = {
  manga_and_comics: ['manga', 'webcomic', 'unspecified'],
  prose: ['novel', 'light_novel', 'childrens_novel', 'short_story', 'nonfiction', 'unspecified'],
  video_games_and_visual_novels: ['visual_novel', 'video_game', 'unspecified'],
  others: ['textbook', 'graded_reader', 'unknown', 'unspecified'],
};

export interface ReadingBreakdownVolumeInfo {
  label: string | null;
  labels: string[];
  numbers: number[];
  count: number | null;
  raw: string | null;
}

export interface ReadingBreakdownTitleVolume {
  id: string;
  titleJa: string | null;
  titleEn: string | null;
  volume: ReadingBreakdownVolumeInfo | null;
  metrics: ReadingMetricValues;
  shares: ReadingMetricValues;
}

export interface ReadingBreakdownReader {
  user: string;
  metrics: ReadingMetricValues;
  volumeCount: number | null;
  volumeLabels: string[];
  marathonNames: string[];
}

export interface ReadingBreakdownTitle {
  titleJa: string | null;
  titleEn: string | null;
  readerCount: number | null;
  /** Readers whose usernames may be shown (allowlisted person IDs only). */
  readers: ReadingBreakdownReader[];
  /** Number of readers not shown individually because their usernames are anonymized. */
  hiddenReaderCount: number;
  /** Combined metrics for readers represented by the “…and x more” aggregate row. */
  hiddenReaderMetrics: ReadingMetricValues;
  /** Known volumes read by the anonymized readers in the aggregate row. */
  hiddenReaderVolumeLabels: string[];
  marathonNames: string[];
  /** Volume labels read during each marathon (populated for all-time breakdowns). */
  marathonVolumeLabels: Record<string, string[]>;
  volumeCount: number | null;
  volumeLabels: string[];
  metrics: ReadingMetricValues;
  shares: ReadingMetricValues;
  volumes: ReadingBreakdownTitleVolume[];
}

export interface ReadingBreakdownSubcategory {
  key: string;
  metrics: ReadingMetricValues;
  shares: ReadingMetricValues;
  color: string;
  titles: ReadingBreakdownTitle[];
}

export interface ReadingBreakdownCategory {
  key: MainCategoryKey;
  totals: ReadingMetricValues;
  shares: ReadingMetricValues;
  color: string;
  subcategories: ReadingBreakdownSubcategory[];
}

export interface ReadingBreakdown {
  username: string;
  /** Accounted totals: sums of the category values shown in rows and charts. */
  totals: ReadingMetricValues;
  /** Source-of-truth totals reported in data/all_stats.json (null when absent). */
  reportedTotals: ReadingMetricValues;
  /** Signed residual: reported total minus accounted total (null when equal/unknown). */
  notAccountedFor: ReadingMetricValues;
  /** Always the four main entries, in explicit main-category order. */
  categories: ReadingBreakdownCategory[];
  defaultMetric: ReadingMetricKey;
  hasData: boolean;
}

const ZERO_METRICS: ReadingMetricValues = {
  time: 0,
  pages: 0,
  characters: 0,
  sources: 0,
};

function normalizeMetrics(raw: RawMetricValues | undefined): ReadingMetricValues {
  return {
    time: raw?.time ?? null,
    pages: raw?.pages ?? null,
    characters: raw?.characters ?? null,
    sources: raw?.sources ?? null,
  };
}

function readerIdentity(rawReader: RawReader): {
  personId: string | null;
  username: string | null;
} {
  const explicitId = rawReader.user_id?.trim();
  const explicitUsername = rawReader.username?.trim();
  const legacyUsername = rawReader.user?.trim();
  if (explicitUsername) {
    return {
      personId: explicitId || personIdForUsername(explicitUsername),
      username: explicitUsername,
    };
  }
  if (legacyUsername) {
    return {
      personId: explicitId || personIdForUsername(legacyUsername),
      username: legacyUsername,
    };
  }
  return { personId: explicitId || null, username: null };
}

function collectTitleVolumeLabels(rawTitle: RawTitle): string[] {
  const labels = [...(rawTitle.volume_labels ?? [])];
  for (const volume of rawTitle.volumes ?? []) {
    const nestedLabels = volume.volume?.labels ?? [];
    if (nestedLabels.length > 0) labels.push(...nestedLabels);
    else if (volume.volume?.label) labels.push(volume.volume.label);
  }
  return labels;
}

function splitTitleReaders(rawReaders: RawReader[]): {
  readers: ReadingBreakdownReader[];
  hiddenReaderCount: number;
  hiddenReaderMetrics: ReadingMetricValues;
  hiddenReaderVolumeLabels: string[];
} {
  const readers: ReadingBreakdownReader[] = [];
  const hiddenReaderMetrics = emptyMetricMap();
  const hiddenVolumeLabels = new Set<string>();
  let hiddenReaderCount = 0;

  for (const rawReader of rawReaders) {
    const identity = readerIdentity(rawReader);
    if (identity.username) {
      readers.push({
        user: identity.username,
        metrics: normalizeMetrics(rawReader.metrics),
        volumeCount: rawReader.volume_count ?? null,
        volumeLabels: rawReader.volume_labels ?? [],
        marathonNames: rawReader.marathon_names ?? [],
      });
    } else {
      hiddenReaderCount += 1;
      addMetrics(hiddenReaderMetrics, rawReader.metrics);
      for (const label of rawReader.volume_labels ?? []) hiddenVolumeLabels.add(label);
    }
  }

  return {
    readers,
    hiddenReaderCount,
    hiddenReaderMetrics,
    hiddenReaderVolumeLabels: sortVolumeLabels([...hiddenVolumeLabels]),
  };
}

function normalizeVolume(raw: RawVolumeInfo | null | undefined): ReadingBreakdownVolumeInfo | null {
  if (!raw) return null;
  return {
    label: raw.label ?? null,
    labels: raw.labels ?? [],
    numbers: raw.numbers ?? [],
    count: raw.count ?? null,
    raw: raw.raw ?? null,
  };
}

function metricShare(value: number | null, total: number | null): number | null {
  if (value == null || total == null) return null;
  if (total <= 0) return 0;
  return (value / total) * 100;
}

function sharesFor(metrics: ReadingMetricValues, totals: ReadingMetricValues): ReadingMetricValues {
  return {
    time: metricShare(metrics.time, totals.time),
    pages: metricShare(metrics.pages, totals.pages),
    characters: metricShare(metrics.characters, totals.characters),
    sources: metricShare(metrics.sources, totals.sources),
  };
}

/** Parses a stored HH:MM:SS duration into whole seconds. */
export function parseReadingTimeToSeconds(time: string | null | undefined): number | null {
  if (!time || typeof time !== 'string') return null;
  const parts = time.trim().split(':');
  if (parts.length !== 3 || parts.some((part) => !/^\d+$/.test(part))) return null;

  const [hours, minutes, seconds] = parts.map(Number);
  if (minutes > 59 || seconds > 59) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

/** Formats whole seconds as HH:MM:SS; allows hour totals above 99 and signed residuals. */
export function formatReadingSeconds(seconds: number): string {
  const sign = seconds < 0 ? '-' : '';
  const safeSeconds = Math.abs(Math.round(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;
  return (
    sign +
    [hours, minutes, remainingSeconds].map((value) => String(value).padStart(2, '0')).join(':')
  );
}

/** Formats a category share consistently; overshoots (>100%) and negative residuals stay visible. */
export function formatReadingShare(percent: number): string {
  const text = percent.toFixed(1);
  return `${text === '-0.0' ? '0.0' : text}%`;
}

export function hasReadingMetricData(
  breakdown: ReadingBreakdown,
  metric: ReadingMetricKey,
): boolean {
  const total = breakdown.totals[metric];
  return total != null && total > 0;
}

export function defaultReadingMetric(totals: ReadingMetricValues): ReadingMetricKey {
  return READING_METRIC_KEYS.find((metric) => (totals[metric] ?? 0) > 0) ?? 'time';
}

function subcategoryColor(main: MainCategoryKey, key: string): string {
  return SUBCATEGORY_COLORS[main][key] ?? MAIN_CATEGORY_COLORS[main];
}

function buildReadingBreakdown(entry: RawUserBreakdown, username: string): ReadingBreakdown {
  const presentKeys = MAIN_CATEGORY_KEYS.filter((key) => entry[key] != null);

  const totals = entry.totals
    ? normalizeMetrics(entry.totals)
    : READING_METRIC_KEYS.reduce(
        (result, metric) => {
          const values = presentKeys
            .map((key) => entry[key]?.totals?.[metric])
            .filter((value): value is number => value != null);
          result[metric] = values.length > 0 ? values.reduce((sum, value) => sum + value, 0) : null;
          return result;
        },
        { ...ZERO_METRICS } as ReadingMetricValues,
      );

  const categories = MAIN_CATEGORY_KEYS.map((key): ReadingBreakdownCategory => {
    const rawCategory = entry[key];
    const color = MAIN_CATEGORY_COLORS[key];

    if (!rawCategory) {
      return {
        key,
        totals: { ...ZERO_METRICS },
        shares: sharesFor(ZERO_METRICS, totals),
        color,
        subcategories: [],
      };
    }

    const categoryTotals = normalizeMetrics(rawCategory.totals);
    const subcategories = (rawCategory.subcategories ?? []).map(
      (rawSubcategory): ReadingBreakdownSubcategory => {
        const metrics = normalizeMetrics(rawSubcategory.metrics);
        const titles = (rawSubcategory.titles ?? []).map((rawTitle): ReadingBreakdownTitle => {
          const titleMetrics = normalizeMetrics(rawTitle.metrics);
          const rawReaders = rawTitle.readers ?? [];
          const titleReaders = splitTitleReaders(rawReaders);
          const titleVolumeLabels = sortVolumeLabels(
            Array.from(
              new Set([
                ...collectTitleVolumeLabels(rawTitle),
                ...rawReaders.flatMap((rawReader) => rawReader.volume_labels ?? []),
              ]),
            ),
          );
          return {
            titleJa: rawTitle.title_ja ?? null,
            titleEn: rawTitle.title_en ?? null,
            readerCount:
              rawTitle.reader_count ?? (rawReaders.length > 0 ? rawReaders.length : null),
            readers: titleReaders.readers,
            hiddenReaderCount: titleReaders.hiddenReaderCount,
            hiddenReaderMetrics: titleReaders.hiddenReaderMetrics,
            hiddenReaderVolumeLabels: titleReaders.hiddenReaderVolumeLabels,
            marathonNames: rawTitle.marathon_names ?? [],
            marathonVolumeLabels: rawTitle.marathon_volume_labels ?? {},
            volumeCount: titleVolumeLabels.length > 0 ? titleVolumeLabels.length : null,
            volumeLabels: titleVolumeLabels,
            metrics: titleMetrics,
            shares: sharesFor(titleMetrics, totals),
            volumes: (rawTitle.volumes ?? []).map((rawVolume): ReadingBreakdownTitleVolume => {
              const volumeMetrics = normalizeMetrics(rawVolume.metrics);
              return {
                id: String(rawVolume.id),
                titleJa: rawVolume.title_ja ?? null,
                titleEn: rawVolume.title_en ?? null,
                volume: normalizeVolume(rawVolume.volume),
                metrics: volumeMetrics,
                shares: sharesFor(volumeMetrics, totals),
              };
            }),
          };
        });

        return {
          key: rawSubcategory.key,
          metrics,
          shares: sharesFor(metrics, totals),
          color: subcategoryColor(key, rawSubcategory.key),
          titles,
        };
      },
    );

    return {
      key,
      totals: categoryTotals,
      shares: sharesFor(categoryTotals, totals),
      color,
      subcategories,
    };
  });

  const reportedTotals = normalizeMetrics(entry.reported_totals);
  const notAccountedFor = normalizeMetrics(entry.not_accounted_for);
  const defaultMetric = defaultReadingMetric(totals);

  return {
    username,
    totals,
    reportedTotals,
    notAccountedFor,
    categories,
    defaultMetric,
    hasData: READING_METRIC_KEYS.some((metric) => (totals[metric] ?? 0) > 0),
  };
}

function getUserBreakdownRecord(marathonName: string, username: string): RawUserBreakdown | null {
  const users = USER_BREAKDOWNS_BY_MARATHON[marathonName];
  if (!users) return null;
  const personId = personIdForUsername(username);
  if (personId in users) return users[personId];
  const normalized = username.trim().toLowerCase();
  const legacyKey = Object.keys(users).find((key) => key.toLowerCase() === normalized);
  return legacyKey ? users[legacyKey] : null;
}

export function getReadingBreakdown(
  username: string,
  marathonNames: string[] = [READING_BREAKDOWN_SEASON],
): ReadingBreakdown | null {
  const trimmed = username.trim();
  if (!trimmed) return null;
  const selectedMarathons = marathonNames.filter((name) => name in USER_BREAKDOWNS_BY_MARATHON);
  if (selectedMarathons.length === 0) return null;

  const entries: RawUserBreakdown[] = [];
  let displayName = trimmed;
  for (const marathonName of selectedMarathons) {
    const record = getUserBreakdownRecord(marathonName, trimmed);
    if (!record) continue;
    entries.push(record);
    const named = record as RawUserBreakdown & { username?: string | null };
    if (named.username?.trim()) displayName = named.username.trim();
  }
  if (entries.length === 0) return null;
  if (entries.length === 1) {
    const named = entries[0] as RawUserBreakdown & { username?: string | null };
    return buildReadingBreakdown(entries[0], named.username?.trim() || trimmed);
  }
  return buildReadingBreakdown(aggregateUserEntries(entries), displayName);
}

function emptyMetricMap(): Record<ReadingMetricKey, number | null> {
  return { time: null, pages: null, characters: null, sources: null };
}

function addMetrics(
  target: Record<ReadingMetricKey, number | null>,
  source: Partial<Record<ReadingMetricKey, number | null>> | undefined,
): void {
  if (!source) return;
  for (const metric of READING_METRIC_KEYS) {
    const value = source[metric];
    if (value != null) target[metric] = (target[metric] ?? 0) + value;
  }
}

function sortVolumeLabels(labels: string[]): string[] {
  if (labels.every((label) => /^\d+$/.test(label))) {
    return [...labels].sort((a, b) => Number(a) - Number(b));
  }
  return [...labels];
}

function sortAggregatedTitles(
  left: { metrics: Record<ReadingMetricKey, number | null>; titleJa: string },
  right: { metrics: Record<ReadingMetricKey, number | null>; titleJa: string },
): number {
  for (const metric of ['time', 'pages', 'characters', 'sources'] as const) {
    const leftValue = left.metrics[metric];
    const rightValue = right.metrics[metric];
    if (leftValue == null && rightValue == null) continue;
    if (leftValue == null) return 1;
    if (rightValue == null) return -1;
    if (rightValue !== leftValue) return rightValue - leftValue;
  }
  return left.titleJa.localeCompare(right.titleJa);
}

function aggregateMarathonBreakdowns(marathonNames: string[]): RawUserBreakdown | null {
  const entries = marathonNames
    .filter((name) => name in MARATHON_BREAKDOWNS)
    .map((name) => [name, MARATHON_BREAKDOWNS[name]] as const);
  if (entries.length === 0) return null;

  const reported: Record<ReadingMetricKey, number | null> = emptyMetricMap();
  const subMetrics = new Map<string, Record<ReadingMetricKey, number | null>>();
  const buckets = new Map<
    string,
    {
      titleJa: string;
      titleEn: string;
      metrics: Record<ReadingMetricKey, number | null>;
      volumeLabels: string[];
      marathonNames: Set<string>;
      marathonVolumeLabels: Map<string, Set<string>>;
      readers: Map<
        string,
        {
          personId: string;
          username: string | null;
          metrics: Record<ReadingMetricKey, number | null>;
          volumeCount: number | null;
          volumeLabels: string[];
          marathonNames: Set<string>;
        }
      >;
    }
  >();

  for (const [marathonName, entry] of entries) {
    addMetrics(reported, entry.reported_totals);
    for (const broad of MAIN_CATEGORY_KEYS) {
      const category = entry[broad];
      if (!category) continue;
      for (const subcategory of category.subcategories ?? []) {
        const subKey = subcategory.key;
        if (subKey === 'unknown' || subKey === 'unspecified') continue;
        const titles = subcategory.titles ?? [];
        if (titles.length === 0) continue;

        const subKeyId = `${broad}|${subKey}`;
        const accumulated = subMetrics.get(subKeyId) ?? emptyMetricMap();
        addMetrics(accumulated, subcategory.metrics);
        subMetrics.set(subKeyId, accumulated);

        for (const title of titles) {
          const titleJa = title.title_ja ?? title.title_en ?? '';
          if (!titleJa) continue;
          const key = `${subKeyId}|${titleJa}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = {
              titleJa,
              titleEn: title.title_en ?? '',
              metrics: emptyMetricMap(),
              volumeLabels: [],
              marathonNames: new Set<string>(),
              marathonVolumeLabels: new Map<string, Set<string>>(),
              readers: new Map(),
            };
            buckets.set(key, bucket);
          }
          if (!bucket.titleEn && title.title_en) bucket.titleEn = title.title_en;
          bucket.marathonNames.add(marathonName);
          addMetrics(bucket.metrics, title.metrics);

          const titleVolumeLabels = collectTitleVolumeLabels(title);
          bucket.volumeLabels.push(...titleVolumeLabels);
          const marathonVolumeLabels =
            bucket.marathonVolumeLabels.get(marathonName) ?? new Set<string>();
          bucket.marathonVolumeLabels.set(marathonName, marathonVolumeLabels);
          for (const label of titleVolumeLabels) marathonVolumeLabels.add(label);

          for (const reader of title.readers ?? []) {
            const identity = readerIdentity(reader);
            if (!identity.personId) continue;
            let readerBucket = bucket.readers.get(identity.personId);
            if (!readerBucket) {
              readerBucket = {
                personId: identity.personId,
                username: identity.username,
                metrics: emptyMetricMap(),
                volumeCount: null,
                volumeLabels: [],
                marathonNames: new Set<string>(),
              };
              bucket.readers.set(identity.personId, readerBucket);
            } else if (!readerBucket.username && identity.username) {
              readerBucket.username = identity.username;
            }
            readerBucket.marathonNames.add(marathonName);
            addMetrics(readerBucket.metrics, reader.metrics);
            const readerVolumeLabels = reader.volume_labels ?? [];
            if (readerVolumeLabels.length > 0) {
              readerBucket.volumeLabels = Array.from(
                new Set([...readerBucket.volumeLabels, ...readerVolumeLabels]),
              );
              readerBucket.volumeCount = readerBucket.volumeLabels.length;
              bucket.volumeLabels.push(...readerVolumeLabels);
              for (const label of readerVolumeLabels) marathonVolumeLabels.add(label);
            }
          }
        }
      }
    }
  }

  const categories: Partial<Record<MainCategoryKey, RawCategory>> = {};
  for (const broad of MAIN_CATEGORY_KEYS) {
    const titlesBySub = new Map<
      string,
      Array<typeof buckets extends Map<string, infer V> ? V : never>
    >();
    for (const [key, bucket] of buckets) {
      const [bucketBroad, subKey] = key.split('|');
      if (bucketBroad !== broad) continue;
      const list = titlesBySub.get(subKey) ?? [];
      list.push(bucket);
      titlesBySub.set(subKey, list);
    }
    if (titlesBySub.size === 0) continue;

    const order = MARATHON_SUBCATEGORY_ORDER[broad];
    const subKeys = [
      ...order.filter((key) => titlesBySub.has(key)),
      ...[...titlesBySub.keys()].filter((key) => !order.includes(key)),
    ];
    const subcategories: RawCategory['subcategories'] = [];
    const categoryTotals = emptyMetricMap();

    for (const subKey of subKeys) {
      const titleBuckets = titlesBySub.get(subKey) ?? [];
      const titles: RawTitle[] = titleBuckets.sort(sortAggregatedTitles).map((bucket) => {
        const volumeLabels =
          bucket.volumeLabels.length === 0
            ? []
            : sortVolumeLabels(Array.from(new Set(bucket.volumeLabels)));
        const readers = [...bucket.readers.values()]
          .sort((left, right) =>
            (left.username ?? left.personId)
              .toLowerCase()
              .localeCompare((right.username ?? right.personId).toLowerCase()),
          )
          .map((reader) => ({
            user_id: reader.personId,
            ...(reader.username ? { username: reader.username } : {}),
            metrics: reader.metrics,
            volume_count: reader.volumeLabels.length > 0 ? reader.volumeLabels.length : null,
            volume_labels: sortVolumeLabels(reader.volumeLabels),
            marathon_names: [...reader.marathonNames],
          }));
        return {
          title_ja: bucket.titleJa,
          title_en: bucket.titleEn,
          reader_count: readers.length,
          readers,
          marathon_names: [...bucket.marathonNames],
          marathon_volume_labels: Object.fromEntries(
            [...bucket.marathonVolumeLabels.entries()].map(([name, labels]) => [
              name,
              sortVolumeLabels([...labels]),
            ]),
          ),
          volume_count: volumeLabels.length > 0 ? volumeLabels.length : null,
          volume_labels: volumeLabels,
          metrics: bucket.metrics,
          volumes: [],
        };
      });
      const metrics = subMetrics.get(`${broad}|${subKey}`) ?? emptyMetricMap();
      addMetrics(categoryTotals, metrics);
      subcategories.push({ key: subKey, metrics, titles });
    }
    categories[broad] = { totals: categoryTotals, subcategories };
  }

  const totals = emptyMetricMap();
  for (const broad of MAIN_CATEGORY_KEYS) {
    const category = categories[broad];
    if (category) addMetrics(totals, category.totals);
  }
  const notAccountedFor: Record<ReadingMetricKey, number | null> = emptyMetricMap();
  for (const metric of READING_METRIC_KEYS) {
    const reportedValue = reported[metric];
    if (reportedValue == null) continue;
    const residual = reportedValue - (totals[metric] ?? 0);
    notAccountedFor[metric] = residual !== 0 ? residual : null;
  }

  return {
    totals,
    reported_totals: reported,
    not_accounted_for: notAccountedFor,
    ...categories,
  };
}

function aggregateUserEntries(entries: RawUserBreakdown[]): RawUserBreakdown {
  const reported = emptyMetricMap();
  const subMetrics = new Map<string, Record<ReadingMetricKey, number | null>>();
  const buckets = new Map<
    string,
    {
      titleJa: string;
      titleEn: string;
      metrics: Record<ReadingMetricKey, number | null>;
      volumeLabels: string[];
    }
  >();

  for (const entry of entries) {
    addMetrics(reported, entry.reported_totals);
    for (const broad of MAIN_CATEGORY_KEYS) {
      const category = entry[broad];
      if (!category) continue;
      for (const subcategory of category.subcategories ?? []) {
        const subKey = subcategory.key;
        if (subKey === 'unknown' || subKey === 'unspecified') continue;
        const titles = subcategory.titles ?? [];
        if (titles.length === 0) continue;

        const subKeyId = `${broad}|${subKey}`;
        const accumulated = subMetrics.get(subKeyId) ?? emptyMetricMap();
        addMetrics(accumulated, subcategory.metrics);
        subMetrics.set(subKeyId, accumulated);

        for (const title of titles) {
          const titleJa = title.title_ja ?? title.title_en ?? '';
          if (!titleJa) continue;
          const key = `${subKeyId}|${titleJa}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = {
              titleJa,
              titleEn: title.title_en ?? '',
              metrics: emptyMetricMap(),
              volumeLabels: [],
            };
            buckets.set(key, bucket);
          }
          if (!bucket.titleEn && title.title_en) bucket.titleEn = title.title_en;
          addMetrics(bucket.metrics, title.metrics);
          bucket.volumeLabels.push(...collectTitleVolumeLabels(title));
          for (const reader of title.readers ?? []) {
            bucket.volumeLabels.push(...(reader.volume_labels ?? []));
          }
        }
      }
    }
  }

  const categories: Partial<Record<MainCategoryKey, RawCategory>> = {};
  for (const broad of MAIN_CATEGORY_KEYS) {
    const titlesBySub = new Map<
      string,
      Array<typeof buckets extends Map<string, infer V> ? V : never>
    >();
    for (const [key, bucket] of buckets) {
      const [bucketBroad, subKey] = key.split('|');
      if (bucketBroad !== broad) continue;
      const list = titlesBySub.get(subKey) ?? [];
      list.push(bucket);
      titlesBySub.set(subKey, list);
    }
    if (titlesBySub.size === 0) continue;

    const order = MARATHON_SUBCATEGORY_ORDER[broad];
    const subKeys = [
      ...order.filter((key) => titlesBySub.has(key)),
      ...[...titlesBySub.keys()].filter((key) => !order.includes(key)),
    ];
    const subcategories: RawCategory['subcategories'] = [];
    const categoryTotals = emptyMetricMap();

    for (const subKey of subKeys) {
      const titleBuckets = titlesBySub.get(subKey) ?? [];
      const titles: RawTitle[] = titleBuckets.sort(sortAggregatedTitles).map((bucket) => {
        const volumeLabels = sortVolumeLabels(Array.from(new Set(bucket.volumeLabels)));
        return {
          title_ja: bucket.titleJa,
          title_en: bucket.titleEn,
          reader_count: null,
          readers: [],
          volume_count: volumeLabels.length > 0 ? volumeLabels.length : null,
          volume_labels: volumeLabels,
          metrics: bucket.metrics,
          volumes: [],
        };
      });
      const metrics = subMetrics.get(`${broad}|${subKey}`) ?? emptyMetricMap();
      addMetrics(categoryTotals, metrics);
      subcategories.push({ key: subKey, metrics, titles });
    }
    categories[broad] = { totals: categoryTotals, subcategories };
  }

  const totals = emptyMetricMap();
  for (const broad of MAIN_CATEGORY_KEYS) {
    const category = categories[broad];
    if (category) addMetrics(totals, category.totals);
  }
  const notAccountedFor: Record<ReadingMetricKey, number | null> = emptyMetricMap();
  for (const metric of READING_METRIC_KEYS) {
    const reportedValue = reported[metric];
    if (reportedValue == null) continue;
    const residual = reportedValue - (totals[metric] ?? 0);
    notAccountedFor[metric] = residual !== 0 ? residual : null;
  }
  return {
    totals,
    reported_totals: reported,
    not_accounted_for: notAccountedFor,
    ...categories,
  };
}

/** Whole-marathon breakdown for an integrated marathon; null if not available yet. */
export function getMarathonReadingBreakdown(
  marathonName = READING_BREAKDOWN_SEASON,
): ReadingBreakdown | null {
  const entry = MARATHON_BREAKDOWNS[marathonName];
  if (!entry) return null;
  return buildReadingBreakdown(entry, marathonName);
}

/** Aggregate all selected marathons that have source breakdown data. */
export function getAllTimeReadingBreakdown(marathonNames: string[]): ReadingBreakdown | null {
  const entry = aggregateMarathonBreakdowns(marathonNames);
  return entry ? buildReadingBreakdown(entry, 'All time') : null;
}
