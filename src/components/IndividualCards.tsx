import { useMemo, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from '../hooks/StoreContext';
import { useExactUser } from '../hooks/useExactUser';
import { seasonEmojis } from '../constants';
import { cardCopy, formatHoursForCard, formatMarathonUiLabel } from '../constants/cardCopy';
import { getMarathonAccentColor, getMarathonPreviewUrl } from '../utils/cardPreviews';
import { getMarathonThreadUrl } from '../utils/marathonThreads';
import { accentOutlineColor, accentTextColor } from '../theme/colors';
import {
  expandCombinedMetric,
  getEntryUnifiedVolume,
  isVolumeConversionActive,
} from '../utils/volumeConversion';
import { formatNumber } from '../utils/numberFormat';
import {
  getResultsViewForQuery,
  useDisplayedIndividualCards,
} from '../utils/individualCardResults';
import KeyedFadeSection from './KeyedFadeSection';
import type {
  CardLanguage,
  CardTimeDisplay,
  DataProps,
  JaCardNumberStyle,
  SummaryMetricName,
  VolumeConversionConfig,
  VolumeDisplayUnit,
} from '../types';

function isMissingStat(value: number | string | undefined): boolean {
  return value == null || value === '';
}

export default function IndividualCards({ allStats, allUsers }: DataProps) {
  const { t } = useTranslation();
  const {
    currentAccentColor,
    volumeConversion,
    enabledSummaryMetrics,
    cardLanguage,
    cardJaNumberStyle,
    cardTimeDisplay,
  } = useStore();
  const { searchQuery, isPartialSearch } = useExactUser(allUsers);

  const resultsView = useMemo(
    () => getResultsViewForQuery(searchQuery, allStats, allUsers),
    [searchQuery, allStats, allUsers],
  );

  const contentKey = `${searchQuery}:${resultsView}`;

  const sectionLabel = useMemo(() => {
    if (resultsView === 'cards')
      return t('individualCards.historyForUser', { username: searchQuery });
    if (resultsView === 'no-results') return t('search.resultsRegion');
    return t('individualCards.history');
  }, [resultsView, searchQuery, t]);

  return (
    <KeyedFadeSection
      as="section"
      contentKey={contentKey}
      className="results-grid"
      aria-label={sectionLabel}
    >
      {(displayKey) => (
        <DisplayedResults
          displayKey={displayKey}
          allStats={allStats}
          allUsers={allUsers}
          currentAccentColor={currentAccentColor}
          volumeConversion={volumeConversion}
          enabledSummaryMetrics={enabledSummaryMetrics}
          cardLanguage={cardLanguage}
          cardJaNumberStyle={cardJaNumberStyle}
          cardTimeDisplay={cardTimeDisplay}
          liveIsPartialSearch={isPartialSearch}
        />
      )}
    </KeyedFadeSection>
  );
}

function DisplayedResults({
  displayKey,
  allStats,
  allUsers,
  currentAccentColor,
  volumeConversion,
  enabledSummaryMetrics,
  cardLanguage,
  cardJaNumberStyle,
  cardTimeDisplay,
  liveIsPartialSearch,
}: DataProps & {
  displayKey: string;
  currentAccentColor: string;
  volumeConversion: VolumeConversionConfig;
  enabledSummaryMetrics: Set<SummaryMetricName>;
  cardLanguage: CardLanguage;
  cardJaNumberStyle: JaCardNumberStyle;
  cardTimeDisplay: CardTimeDisplay;
  liveIsPartialSearch: boolean;
}) {
  const { t } = useTranslation();
  const { searchQuery, resultsView, userCards, isPartialSearch, isExactMatch } =
    useDisplayedIndividualCards(displayKey, allStats, allUsers);
  const volumeActive = isVolumeConversionActive(volumeConversion, isExactMatch);
  // Marathon totals never merge pages into characters; only a reader's own card does.
  const visibleSummaryMetrics = useMemo(
    () => new Set(expandCombinedMetric(enabledSummaryMetrics, volumeActive)),
    [enabledSummaryMetrics, volumeActive],
  );
  const showPartialHint = isPartialSearch || (liveIsPartialSearch && resultsView === 'placeholder');

  if (resultsView === 'placeholder') {
    return (
      <div className="placeholder" role="status">
        <p>{showPartialHint ? t('search.selectMatchHint') : t('search.promptHistory')}</p>
      </div>
    );
  }

  if (resultsView === 'cards') {
    return (
      <>
        {userCards.map(({ marathonName, data }, index) => (
          <UserMarathonCard
            key={marathonName}
            marathonName={marathonName}
            accentColor={getMarathonAccentColor(marathonName, currentAccentColor)}
            previewUrl={getMarathonPreviewUrl(marathonName)}
            time={data.time}
            pages={data.pages}
            characters={data.characters}
            sources={data.sources}
            url={data.url}
            threadUrl={getMarathonThreadUrl(marathonName)}
            showPages={visibleSummaryMetrics.has('pages')}
            showCharacters={visibleSummaryMetrics.has('chars')}
            showCombined={volumeActive && visibleSummaryMetrics.has('volume')}
            showSources={visibleSummaryMetrics.has('sources')}
            unifiedVolume={volumeActive ? getEntryUnifiedVolume(data, volumeConversion) : null}
            volumeUnit={volumeConversion.displayAs}
            cardLanguage={cardLanguage}
            cardJaNumberStyle={cardJaNumberStyle}
            cardTimeDisplay={cardTimeDisplay}
            enterDelayMs={index * 60}
          />
        ))}
      </>
    );
  }

  return (
    <div className="no-results" role="status">
      {t('search.noResults', { query: searchQuery })}
    </div>
  );
}

function formatCombinedDisplay(value: number, unit: VolumeDisplayUnit, language: string): string {
  if (unit === 'chars') return formatNumber(value, language);
  return String(Math.round(value * 10) / 10);
}

function formatHumanTime(
  time: string | undefined,
  language: CardLanguage,
  timeDisplay: CardTimeDisplay = 'hours',
): string | null {
  if (!time?.trim()) return null;
  const parts = time.trim().split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return time;
  const [hours = 0, minutes = 0, seconds = 0] = parts;
  if (timeDisplay === 'calendar') {
    return formatHoursForCard(hours + minutes / 60 + seconds / 3600, language, 'words', 'calendar');
  }
  if (language === 'ja') {
    const out: string[] = [];
    if (hours > 0) out.push(`${hours}時間`);
    if (minutes > 0 || (hours > 0 && seconds > 0)) out.push(`${minutes}分`);
    if (seconds > 0 || out.length === 0) out.push(`${seconds}秒`);
    return out.join('');
  }
  const out: string[] = [];
  if (hours > 0) out.push(`${hours}h`);
  if (minutes > 0 || (hours > 0 && seconds > 0))
    out.push(`${String(minutes).padStart(hours > 0 ? 2 : 1, '0')}m`);
  if (seconds > 0 || out.length === 0)
    out.push(`${String(seconds).padStart(out.length > 0 ? 2 : 1, '0')}s`);
  return out.join(' ');
}

function getTimeHours(time: string | undefined): number {
  if (!time?.trim()) return 0;
  const parts = time.trim().split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  const [h = 0, m = 0, s = 0] = parts;
  return h + m / 60 + s / 3600;
}

function formatStatValue(value: number | string | undefined, language: string): string {
  if (value == null || value === '') return '—';
  const asNumber = typeof value === 'number' ? value : Number(value);
  if (Number.isFinite(asNumber)) return formatNumber(asNumber, language);
  return String(value);
}

function UserMarathonCard({
  marathonName,
  accentColor,
  previewUrl,
  time,
  pages,
  characters,
  sources,
  url,
  threadUrl,
  showPages,
  showCharacters,
  showCombined,
  showSources,
  unifiedVolume,
  volumeUnit,
  cardLanguage,
  cardJaNumberStyle,
  cardTimeDisplay,
  enterDelayMs,
}: {
  marathonName: string;
  accentColor: string;
  previewUrl: string | null;
  time?: string;
  pages?: number | string;
  characters?: number | string;
  sources?: number | string;
  url?: string;
  threadUrl: string | null;
  showPages: boolean;
  showCharacters: boolean;
  showCombined: boolean;
  showSources: boolean;
  unifiedVolume: number | null;
  volumeUnit: VolumeDisplayUnit;
  cardLanguage: CardLanguage;
  cardJaNumberStyle: JaCardNumberStyle;
  cardTimeDisplay: CardTimeDisplay;
  enterDelayMs: number;
}) {
  const { t } = useTranslation();
  const season = marathonName.split(' ')[0] ?? '';
  const year = marathonName.split(' ')[1] ?? '';
  const emoji = seasonEmojis[season] || '';
  const displayTitle = formatMarathonUiLabel(marathonName, cardLanguage, cardJaNumberStyle);
  const headingId = `marathon-${marathonName.replace(/\s+/g, '-').toLowerCase()}`;
  const statsId = `${headingId}-stats`;
  const volumeLabel =
    volumeUnit === 'pages'
      ? cardCopy[cardLanguage].volumePages
      : cardCopy[cardLanguage].volumeChars;
  const timeDisplay =
    formatHumanTime(time, cardLanguage, cardTimeDisplay) ?? t('common.notAvailable');
  const hours = getTimeHours(time);
  const pagesUnit = t('individualCards.pagesPerHour');
  const charsUnit = t('individualCards.charactersPerHour');
  const paceLabel = (() => {
    if (hours <= 0 || !showCombined || unifiedVolume == null || unifiedVolume <= 0) return null;
    return volumeUnit === 'pages'
      ? `${formatCombinedDisplay(unifiedVolume / hours, 'pages', cardLanguage)} ${pagesUnit}`
      : `${formatNumber(Math.round(unifiedVolume / hours), cardLanguage)} ${charsUnit}`;
  })();
  const hasLink = Boolean(url);

  const titleContent = (
    <>
      {emoji ? (
        <span className="card-season-emoji" aria-hidden="true">
          {emoji}
        </span>
      ) : null}
      {cardLanguage === 'ja' ? (
        <span className="card-season-text">{displayTitle}</span>
      ) : (
        <span className="card-season-text">
          <span className="card-season">{season}</span>
          {year ? <span className="card-year">{year}</span> : null}
        </span>
      )}
    </>
  );

  return (
    <article
      className={`card card-enter${previewUrl ? ' card--has-preview' : ''}`}
      style={
        {
          animationDelay: `${enterDelayMs}ms`,
          '--card-accent': accentColor,
          '--card-accent-text': accentTextColor(accentColor),
          '--card-accent-outline': accentOutlineColor(accentColor),
          ...(previewUrl ? { '--card-preview': `url(${JSON.stringify(previewUrl)})` } : null),
        } as CSSProperties
      }
      aria-labelledby={headingId}
      aria-describedby={statsId}
    >
      <header className="card-header">
        <h3 id={headingId} className="marathon-name">
          {threadUrl ? (
            <a
              href={threadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="marathon-name-link"
            >
              {titleContent}
              <span className="sr-only">{t('individualCards.marathonThreadNewTab')}</span>
            </a>
          ) : (
            titleContent
          )}
        </h3>
      </header>

      <div className="card-body">
        <dl id={statsId} className="stats-list">
          <div className="stat-item stat-item--primary">
            <dt className="stat-label">{t('individualCards.time')}</dt>
            <dd
              className="stat-value"
              aria-label={
                timeDisplay === t('common.notAvailable')
                  ? t('individualCards.timeUnavailable')
                  : undefined
              }
            >
              {timeDisplay}
            </dd>
          </div>
          {showPages && !isMissingStat(pages) && (
            <div className="stat-item">
              <dt className="stat-label">{t('individualCards.pages')}</dt>
              <dd className="stat-value">{formatStatValue(pages, cardLanguage)}</dd>
            </div>
          )}
          {showCharacters && !isMissingStat(characters) && (
            <div className="stat-item">
              <dt className="stat-label">{t('individualCards.characters')}</dt>
              <dd className="stat-value">{formatStatValue(characters, cardLanguage)}</dd>
            </div>
          )}
          {showCombined && unifiedVolume != null && (
            <div className="stat-item">
              <dt className="stat-label">{volumeLabel}</dt>
              <dd className="stat-value">
                {formatCombinedDisplay(unifiedVolume, volumeUnit, cardLanguage)}
              </dd>
            </div>
          )}
          {showSources && !isMissingStat(sources) && (
            <div className="stat-item">
              <dt className="stat-label">{t('individualCards.sources')}</dt>
              <dd className="stat-value">{formatStatValue(sources, cardLanguage)}</dd>
            </div>
          )}
          {paceLabel && (
            <div className="stat-item stat-item--pace">
              <dt className="stat-label">{t('individualCards.pace')}</dt>
              <dd className="stat-value">{paceLabel}</dd>
            </div>
          )}
        </dl>

        {hasLink && (
          <a href={url} target="_blank" rel="noopener noreferrer" className="card-link">
            <span>{t('individualCards.viewOriginalPost')}</span>
            <span className="card-link-arrow" aria-hidden="true">
              →
            </span>
            <span className="sr-only">{t('individualCards.opensNewTab')}</span>
          </a>
        )}
      </div>
    </article>
  );
}
