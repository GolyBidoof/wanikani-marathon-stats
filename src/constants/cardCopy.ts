import type {
  AllStats,
  CardLanguage,
  CardTimeDisplay,
  JaCardNumberStyle,
  NicknameCase,
} from '../types';
import i18n from '../i18n';
import { getMarathonOrder } from '../utils/helpers';

// Matches the official readathon naming: equinoxes + solstices.
const MARATHON_TERM_JA: Record<string, string> = {
  Spring: '春分',
  Summer: '夏至',
  Fall: '秋分',
  Autumn: '秋分',
  Winter: '冬至',
};

export interface CardNumberFormatOptions {
  jaNumberStyle?: JaCardNumberStyle;
  roundNumbers?: boolean;
}

function formatWesternLocale(count: number, maxFractionDigits = 0): string {
  return count.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  });
}

function formatCompactDecimal(value: number, maxFractionDigits = 1): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  });
}

/** Japanese Words exact: 12905 → 1万2905, 1500 → 1千500 */
function formatJapaneseManSenExact(n: number): string {
  const int = Math.round(n);
  if (int < 1000) return String(int);

  if (int >= 10000) {
    const man = Math.floor(int / 10000);
    const rem = int % 10000;
    return rem === 0 ? `${man}万` : `${man}万${rem}`;
  }

  const sen = Math.floor(int / 1000);
  const rem = int % 1000;
  return rem === 0 ? `${sen}千` : `${sen}千${rem}`;
}

/** Japanese Words rounded: 12905 → 1.3万, 1500 → 1.5千 */
function formatJapaneseRounded(n: number): string {
  const int = Math.round(n);
  if (int < 1000) return String(int);
  if (int >= 10000) {
    return `${formatCompactDecimal(int / 10000)}万`;
  }
  return `${formatCompactDecimal(int / 1000)}千`;
}

/** English rounded: 12905 → 12.9k, 1500000 → 1.5M */
function formatEnglishRounded(n: number): string {
  const int = Math.round(n);
  if (int >= 1_000_000) {
    return `${formatCompactDecimal(int / 1_000_000)}M`;
  }
  if (int >= 1000) {
    return `${formatCompactDecimal(int / 1000)}k`;
  }
  return formatWesternLocale(int);
}

export function formatCardNumber(
  count: number,
  language: CardLanguage,
  jaNumberStyle: JaCardNumberStyle = 'words',
  roundNumbers = false,
): string {
  if (language === 'ja') {
    if (roundNumbers) {
      return formatJapaneseRounded(count);
    }
    if (jaNumberStyle === 'words') {
      return formatJapaneseManSenExact(count);
    }
    return formatWesternLocale(count);
  }

  if (roundNumbers) {
    return formatEnglishRounded(count);
  }

  return formatWesternLocale(count);
}

function formatCardCount(
  count: number,
  language: CardLanguage,
  options: CardNumberFormatOptions = {},
): string {
  return formatCardNumber(
    count,
    language,
    options.jaNumberStyle ?? 'words',
    options.roundNumbers ?? false,
  );
}

type CardCopy = {
  tagline: string;
  totalTimeRead: string;
  averageTime: string;
  marathons: string;
  participants: string;
  pages: string;
  chars: string;
  volumePages: string;
  volumeChars: string;
  sources: string;
  sidebarNone: string;
  sidebarAllTime: string;
  sidebarPastYear: string;
  sidebarSprings: string;
  sidebarSummers: string;
  sidebarAutumns: string;
  sidebarWinters: string;
  sidebarManual: string;
  sidebarMore: string;
  pagesUnit: (count: number, options?: CardNumberFormatOptions) => string;
  charsUnit: (count: number, options?: CardNumberFormatOptions) => string;
  sourcesUnit: (count: number, options?: CardNumberFormatOptions) => string;
};

function buildCardCopy(language: CardLanguage): CardCopy {
  const translate = (key: string, options?: Record<string, string>) =>
    i18n.t(`card.${key}`, { lng: language, ...options });

  return {
    tagline: translate('tagline'),
    totalTimeRead: translate('totalTimeRead'),
    averageTime: translate('averageTime'),
    marathons: translate('marathons'),
    participants: translate('participants'),
    pages: translate('pages'),
    chars: translate('chars'),
    volumePages: translate('volumePages'),
    volumeChars: translate('volumeChars'),
    sources: translate('sources'),
    sidebarNone: translate('sidebarNone'),
    sidebarAllTime: translate('sidebarAllTime'),
    sidebarPastYear: translate('sidebarPastYear'),
    sidebarSprings: translate('sidebarSprings'),
    sidebarSummers: translate('sidebarSummers'),
    sidebarAutumns: translate('sidebarAutumns'),
    sidebarWinters: translate('sidebarWinters'),
    sidebarManual: translate('sidebarManual'),
    sidebarMore: translate('sidebarMore'),
    pagesUnit: (count, options) =>
      translate('pagesUnit', { count: formatCardCount(count, language, options) }),
    charsUnit: (count, options) =>
      translate('charsUnit', { count: formatCardCount(count, language, options) }),
    sourcesUnit: (count, options) =>
      translate('sourcesUnit', { count: formatCardCount(count, language, options) }),
  };
}

/** Lazily resolved so strings always come from the current i18n catalogs. */
export const cardCopy: Record<CardLanguage, CardCopy> = {
  get en() {
    return buildCardCopy('en');
  },
  get ja() {
    return buildCardCopy('ja');
  },
};

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const MINUTES_PER_MONTH = 30 * MINUTES_PER_DAY;
const MINUTES_PER_YEAR = 365 * MINUTES_PER_DAY;

function formatCalendarUnits(time: number, language: CardLanguage): string {
  let remaining = Math.max(0, Math.round(time * MINUTES_PER_HOUR));
  const years = Math.floor(remaining / MINUTES_PER_YEAR);
  remaining -= years * MINUTES_PER_YEAR;
  const months = Math.floor(remaining / MINUTES_PER_MONTH);
  remaining -= months * MINUTES_PER_MONTH;
  const days = Math.floor(remaining / MINUTES_PER_DAY);
  remaining -= days * MINUTES_PER_DAY;
  const hours = Math.floor(remaining / MINUTES_PER_HOUR);
  const minutes = remaining - hours * MINUTES_PER_HOUR;

  if (language === 'ja') {
    const parts: string[] = [];
    if (years > 0) parts.push(`${years}年`);
    if (months > 0) parts.push(`${months}か月`);
    if (days > 0) parts.push(`${days}日`);
    if (hours > 0) parts.push(`${hours}時間`);
    if (minutes > 0 || parts.length === 0) parts.push(`${minutes}分`);
    return parts.join('');
  }

  const parts: string[] = [];
  if (years > 0) parts.push(`${years}y`);
  if (months > 0) parts.push(`${months}mo`);
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes}m`);
  return parts.join(' ');
}

export function formatHoursForCard(
  time: number,
  language: CardLanguage,
  jaNumberStyle: JaCardNumberStyle = 'words',
  timeDisplay: CardTimeDisplay = 'hours',
): string {
  if (timeDisplay === 'calendar') {
    return formatCalendarUnits(time, language);
  }

  const totalMinutes = Math.round(time * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;

  if (language === 'ja') {
    if (jaNumberStyle === 'numbers') {
      return `${h}:${m.toString().padStart(2, '0')}`;
    }
    return `${h}時間${m}分`;
  }

  return `${h}h ${m}m`;
}

export function formatMarathonTitle(
  marathonName: string,
  language: CardLanguage,
  jaNumberStyle: JaCardNumberStyle = 'words',
): string {
  const [season, year] = marathonName.split(' ');
  if (!season || !year) return marathonName;

  if (language === 'ja') {
    const jaTerm = MARATHON_TERM_JA[season] || season;
    if (jaNumberStyle === 'numbers') {
      return `${year}${jaTerm}`;
    }
    return `${year}年${jaTerm}`;
  }

  return marathonName.toUpperCase();
}

/** UI label for a marathon (theme buttons, history cards). Keeps English casing natural. */
export function formatMarathonUiLabel(
  marathonName: string,
  language: CardLanguage,
  jaNumberStyle: JaCardNumberStyle = 'words',
): string {
  if (language === 'ja') {
    return formatMarathonTitle(marathonName, language, jaNumberStyle);
  }
  return marathonName;
}

export function formatCardTitle(
  name: string,
  language: CardLanguage,
  isUser: boolean,
  nicknameCase: NicknameCase = 'uppercase',
  jaNumberStyle: JaCardNumberStyle = 'words',
): string {
  if (isUser) {
    return nicknameCase === 'uppercase' ? name.toUpperCase() : name;
  }

  return formatMarathonTitle(name, language, jaNumberStyle);
}

export function formatSeasonLabel(
  season: string,
  year: string,
  language: CardLanguage,
  _jaNumberStyle: JaCardNumberStyle = 'words',
): string {
  const shortYear = year.slice(-2);

  if (language === 'ja') {
    const jaTerm = MARATHON_TERM_JA[season] || season;
    return `${shortYear}年${jaTerm}`;
  }

  const shortSeason = season.substring(0, 3).toUpperCase();
  return `${shortSeason} '${shortYear}`;
}

export function formatSidebarYear(year: string, jaNumberStyle: JaCardNumberStyle): string {
  if (jaNumberStyle === 'numbers') {
    return year;
  }
  return `${year}年`;
}

function normalizeSeason(season: string): string {
  return season === 'Fall' ? 'Autumn' : season;
}

export function formatCommunityScopeLabel(
  allStats: AllStats,
  excluded: Set<string>,
  language: CardLanguage,
  jaNumberStyle: JaCardNumberStyle = 'words',
): string {
  const copy = cardCopy[language];
  const allMarathons = getMarathonOrder(allStats);
  const includedMarathons = allMarathons.filter((marathon) => !excluded.has(marathon));

  if (includedMarathons.length === 0) return copy.sidebarNone;
  if (includedMarathons.length === allMarathons.length) return copy.sidebarAllTime;

  const recentMarathons = allMarathons.slice(-4);
  if (
    includedMarathons.length === 4 &&
    includedMarathons.every((marathon) => recentMarathons.includes(marathon))
  ) {
    return copy.sidebarPastYear;
  }

  const seasons = new Set(
    includedMarathons.map((marathon) => normalizeSeason(marathon.split(' ')[0])),
  );
  if (seasons.size === 1) {
    const season = [...seasons][0];
    const seasonMarathons = allMarathons.filter(
      (marathon) => normalizeSeason(marathon.split(' ')[0]) === season,
    );
    if (includedMarathons.length === seasonMarathons.length) {
      if (season === 'Spring') return copy.sidebarSprings;
      if (season === 'Summer') return copy.sidebarSummers;
      if (season === 'Autumn') return copy.sidebarAutumns;
      if (season === 'Winter') return copy.sidebarWinters;
    }
  }

  const years = includedMarathons.map((marathon) => marathon.split(' ').pop()!);
  const uniqueYears = [...new Set(years)];
  if (uniqueYears.length === 1) {
    const year = uniqueYears[0];
    const yearMarathons = allMarathons.filter((marathon) => marathon.endsWith(year));
    if (includedMarathons.length === yearMarathons.length) {
      return language === 'ja' ? formatSidebarYear(year, jaNumberStyle) : `YEAR ${year}`;
    }
  }

  return copy.sidebarManual;
}
