import site from '../data/site.json';
import gifs from '../data/gifs.json';
import { CARD_TEXT } from './theme/colors';

export const SITE = {
  name: site.name,
  title: site.title,
  description: site.description,
  url: site.url,
  forumsUrl: site.forumsUrl,
  organizationUrl: site.organizationUrl,
  latestMarathon: site.latestMarathon,
  credits: site.credits,
} as const;

type SiteLanguage = 'en' | 'ja';

function getSiteLanguage(language?: string): SiteLanguage {
  return language?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

function capitalizeFirst(value: string) {
  return value ? `${value[0].toUpperCase()}${value.slice(1)}` : value;
}

function getOrganizers(language: SiteLanguage) {
  const { lead, crew } = SITE.credits.organizers;
  return language === 'ja' ? `${lead}と${crew.ja}` : `${lead} and the ${crew.en}`;
}

function getPreviousOrganizers(language: SiteLanguage) {
  const names = SITE.credits.previousOrganizers.map((organizer) => organizer.name);
  if (language === 'ja') return names.join('・');
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function getSiteCredits(language?: string) {
  const locale = getSiteLanguage(language);
  return {
    organizers: getOrganizers(locale),
    previousOrganizers: getPreviousOrganizers(locale),
    founder: SITE.credits.founder,
    founderCapitalized: capitalizeFirst(SITE.credits.founder),
    founderMarathons: SITE.credits.founderMarathons,
    curator: SITE.credits.curator,
  };
}

export const gifBackgrounds: string[] = gifs;

export const seasonEmojis: Record<string, string> = {
  Winter: '❄️',
  Summer: '☀️',
  Spring: '🌷',
  Fall: '🍁',
  Autumn: '🍁',
};

export const CANVAS_LAYOUT = {
  width: 800,
  height: 400,
  borderInset: 25,
  borderWidth: 10,
  leftX: 60,
  rightX: 800 - 60,
  titleBaselineY: 85,
  taglineBaselineY: 110,
  statY: 330,
  historyYStart: 75,
  badgeGapX: 14,
  badgeCenterOffsetY: -15,
  badgeSlotSize: 32,
  badgeSlotGap: 4,
  badgeOutlineWidth: 2,
  fontTitle: `${CARD_TEXT.weights.title} 42px Outfit, Open Sans, sans-serif`,
  fontTagline: `${CARD_TEXT.weights.label} 14px Outfit, Open Sans, sans-serif`,
  fontTimeBig: `${CARD_TEXT.weights.hero} 90px Outfit, Open Sans, sans-serif`,
  fontTimeSub: `${CARD_TEXT.weights.label} 18px Outfit, Open Sans, sans-serif`,
  fontAvgTime: `${CARD_TEXT.weights.label} 15px Outfit, Open Sans, sans-serif`,
  fontStatValue: `${CARD_TEXT.weights.value} 26px Outfit, Open Sans, sans-serif`,
  fontStatLabel: `${CARD_TEXT.weights.label} 10px Outfit, Open Sans, sans-serif`,
  fontBadge:
    '400 26px Outfit, Open Sans, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif',
  fontHistoryHeader: `${CARD_TEXT.weights.label} 10px Outfit, Open Sans, sans-serif`,
  fontHistoryLabel: `${CARD_TEXT.weights.value} 11px Outfit, Open Sans, sans-serif`,
  fontHistorySubline: `${CARD_TEXT.weights.label} 9px Outfit, Open Sans, sans-serif`,
};
