import type { Dispatch, SetStateAction } from 'react';
import type { AppLanguage } from '../i18n';

export type { AppLanguage };

export interface ParticipantEntry {
  user: string;
  time?: string;
  pages?: number | string;
  characters?: number | string;
  sources?: number | string;
  url?: string;
  /** The reader's badge from that marathon's results table (":ram:" or "🐧"). */
  emoji?: string;
  /** Badge drawn as an image instead of a character, relative to public/. */
  emojiImage?: string;
}

export type AllStats = Record<string, ParticipantEntry[]>;

export type MetricName = 'time' | 'pages' | 'chars' | 'sources' | 'volume';
export type SummaryMetricName = 'pages' | 'chars' | 'sources' | 'volume' | 'avgTime';
export type ChartMetric = 'time' | 'participants' | 'characters' | 'pages' | 'sources' | 'volume';

export type SortMode = 'chrono' | 'metric' | 'manual';
export type CommunityView = 'marathon' | 'allTime';
export type CardLanguage = 'en' | 'ja';
export type NicknameCase = 'normal' | 'uppercase';
export type JaCardNumberStyle = 'words' | 'numbers';
export type CardTimeDisplay = 'hours' | 'calendar';
export type VolumeDisplayUnit = 'pages' | 'chars';

export interface VolumeConversionConfig {
  enabled: boolean;
  displayAs: VolumeDisplayUnit;
  charsPerPage: number;
}

export interface StoreContextType {
  currentQuery: string;
  setCurrentQuery: (q: string) => void;
  searchDraft: string;
  setSearchDraft: (q: string) => void;
  currentBg: string;
  setCurrentBg: (bg: string) => void;
  currentAccentColor: string;
  setCurrentAccentColor: (color: string) => void;
  currentSortMode: SortMode;
  setCurrentSortMode: (mode: SortMode) => void;
  userMarathonsOrder: string[];
  setUserMarathonsOrder: Dispatch<SetStateAction<string[]>>;
  activeUserForOrder: string;
  setActiveUserForOrder: (user: string) => void;
  enabledMetrics: Set<MetricName>;
  setEnabledMetrics: Dispatch<SetStateAction<Set<MetricName>>>;
  toggleMetric: (metric: MetricName) => void;
  enabledSummaryMetrics: Set<SummaryMetricName>;
  setEnabledSummaryMetrics: Dispatch<SetStateAction<Set<SummaryMetricName>>>;
  toggleSummaryMetric: (metric: SummaryMetricName) => void;
  excludedMarathons: Set<string>;
  setExcludedMarathons: Dispatch<SetStateAction<Set<string>>>;
  toggleMarathon: (name: string) => void;
  communityView: CommunityView;
  setCommunityView: (view: CommunityView) => void;
  communityExcludedMarathons: Set<string>;
  setCommunityExcludedMarathons: Dispatch<SetStateAction<Set<string>>>;
  toggleCommunityMarathon: (name: string) => void;
  userMetricsOrder: MetricName[];
  setUserMetricsOrder: (order: MetricName[]) => void;
  summaryMetricsOrder: SummaryMetricName[];
  setSummaryMetricsOrder: (order: SummaryMetricName[]) => void;
  showHistory: boolean;
  setShowHistory: (show: boolean) => void;
  filterTotals: boolean;
  setFilterTotals: (filter: boolean) => void;
  appLanguage: AppLanguage;
  setAppLanguage: (language: AppLanguage) => void;
  cardLanguage: CardLanguage;
  setCardLanguage: (language: CardLanguage) => void;
  cardNicknameCase: NicknameCase;
  setCardNicknameCase: (nicknameCase: NicknameCase) => void;
  cardJaNumberStyle: JaCardNumberStyle;
  setCardJaNumberStyle: (style: JaCardNumberStyle) => void;
  cardRoundNumbers: boolean;
  setCardRoundNumbers: (round: boolean) => void;
  cardShowEmoji: boolean;
  setCardShowEmoji: (show: boolean) => void;
  cardTimeDisplay: CardTimeDisplay;
  setCardTimeDisplay: (display: CardTimeDisplay) => void;
  volumeConversion: VolumeConversionConfig;
  setVolumeConversionEnabled: (enabled: boolean) => void;
  setVolumeDisplayAs: (displayAs: VolumeDisplayUnit) => void;
  setVolumeCharsPerPage: (charsPerPage: number) => void;
  resetAchievementCardSettings: () => void;
}

export interface AllStatsProps {
  allStats: AllStats;
}

export interface DataProps extends AllStatsProps {
  allUsers: string[];
}
