import { Fragment, useEffect, useId, useMemo, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  formatReadingSeconds,
  formatReadingShare,
  getAllTimeReadingBreakdown,
  getMarathonReadingBreakdown,
  getReadingBreakdown,
  hasMarathonBreakdown,
  READING_BREAKDOWN_SEASON,
  hasReadingMetricData,
  READING_METRIC_KEYS,
  type MainCategoryKey,
  type ReadingBreakdownTitle,
  type ReadingMetricKey,
  type ReadingMetricValues,
} from '../utils/readingBreakdown';
import type {
  ReadingBreakdownChartHighlight,
  ReadingBreakdownChartSlice,
} from '../utils/readingBreakdownChart';
import { useReadingBreakdownChart } from '../hooks/useReadingBreakdownChart';
import { formatNumber } from '../utils/numberFormat';
import { formatMarathonUiLabel, formatSeasonLabel } from '../constants/cardCopy';
import { isPersonAllowlisted, personIdForUsername } from '../utils/anonymization';
import { buildUserUrl } from '../utils/urlUser';

function formatMetricValue(
  t: TFunction,
  language: string,
  metric: ReadingMetricKey,
  value: number | null,
): string {
  if (value == null) return t('common.notAvailable');
  if (metric === 'time') return formatReadingSeconds(value);
  return t(`readingBreakdown.metricValues.${metric}`, {
    count: value,
    value: formatNumber(value, language),
  });
}

function formatShare(t: TFunction, share: number | null): string {
  return share == null ? t('common.notAvailable') : formatReadingShare(share);
}

/** Table cells stay empty for missing values and zero/negative pages or characters. */
function formatTableCellValue(
  t: TFunction,
  language: string,
  metric: ReadingMetricKey,
  value: number | null,
): string {
  if (value == null) return '';
  if ((metric === 'pages' || metric === 'characters') && value <= 0) return '';
  return formatMetricValue(t, language, metric, value);
}

function formatTableCellShare(share: number | null): string {
  return share == null ? '' : formatReadingShare(share);
}

const AGGREGATE_READER_ID = '__aggregate_hidden_readers__';

function compareMetricValuesDescending(left: number | null, right: number | null): number {
  if (left == null && right == null) return 0;
  if (left == null) return 1;
  if (right == null) return -1;
  return right - left;
}

/** Titles stay in Japanese regardless of the page language, with an English fallback. */
function titleDisplayName(
  title: { titleJa: string | null; titleEn: string | null },
  fallback: string,
): string {
  const japanese = title.titleJa?.trim();
  if (japanese) return japanese;
  const english = title.titleEn?.trim();
  return english || fallback;
}

function formatVolumeLabel(label: string, t: TFunction): string {
  if (/^\d+$/.test(label)) return t('readingBreakdown.volumeNumber', { volume: label });
  return label;
}

function formatCompactSeason(marathonName: string, language: string): string {
  const [season, year] = marathonName.split(' ');
  if (!season || !year) return marathonName;
  return formatSeasonLabel(season, year, language.toLowerCase().startsWith('ja') ? 'ja' : 'en');
}

function titleKey(
  categoryKey: MainCategoryKey,
  subcategoryKey: string,
  title: ReadingBreakdownTitle,
): string {
  return `${categoryKey}:${subcategoryKey}:${title.titleJa ?? title.titleEn ?? ''}`;
}

const EMPTY_MARATHON_NAMES: string[] = [];

export default function ReadingBreakdown({
  username,
  mode = 'user',
  marathonName = READING_BREAKDOWN_SEASON,
  allTimeMarathonNames = EMPTY_MARATHON_NAMES,
  userMarathonNames,
}: {
  username?: string;
  mode?: 'user' | 'marathon' | 'allTime';
  marathonName?: string;
  allTimeMarathonNames?: string[];
  userMarathonNames?: string[];
}) {
  const { t, i18n } = useTranslation();
  const isMarathon = mode !== 'user';
  const isAllTime = mode === 'allTime';
  const selectedMarathon = marathonName || READING_BREAKDOWN_SEASON;
  const selectedUserMarathons =
    mode === 'user' ? (userMarathonNames ?? [READING_BREAKDOWN_SEASON]) : [];
  const userMarathonKey = selectedUserMarathons.join('|');
  const allTimeMarathonKey = mode === 'allTime' ? allTimeMarathonNames.join('|') : '';
  const scopeKey =
    mode === 'allTime'
      ? `allTime:${allTimeMarathonKey}`
      : mode === 'marathon'
        ? `marathon:${selectedMarathon}`
        : `user:${username ?? ''}:${userMarathonKey}`;
  const headingId = useId();
  const metricLabelId = useId();
  const descriptionId = useId();
  const tableId = useId();
  const [expandedCategories, setExpandedCategories] = useState<Set<MainCategoryKey>>(new Set());
  const [metricChoice, setMetricChoice] = useState<{
    scope: string;
    metric: ReadingMetricKey;
  } | null>(null);
  const [titleSelection, setTitleSelection] = useState<{
    scope: string;
    titleId: string;
  } | null>(null);
  const [openVolumeKey, setOpenVolumeKey] = useState<string | null>(null);
  const [revealedVolumeKey, setRevealedVolumeKey] = useState<string | null>(null);
  const [focusedCategoryKey, setFocusedCategoryKey] = useState<MainCategoryKey | null>(null);
  const [openReadersKey, setOpenReadersKey] = useState<string | null>(null);
  const [hoveredReader, setHoveredReader] = useState<{
    key: string;
    user: string;
  } | null>(null);
  const [highlightedSeason, setHighlightedSeason] = useState<{
    key: string;
    season: string;
  } | null>(null);

  const breakdown = useMemo(() => {
    if (mode === 'allTime') {
      return getAllTimeReadingBreakdown(allTimeMarathonKey ? allTimeMarathonKey.split('|') : []);
    }
    if (mode === 'marathon') return getMarathonReadingBreakdown(selectedMarathon);
    if (!username || !isPersonAllowlisted(personIdForUsername(username))) return null;
    if (!userMarathonKey) return null;
    return getReadingBreakdown(username, userMarathonKey.split('|'));
  }, [allTimeMarathonKey, mode, selectedMarathon, username, userMarathonKey]);
  const language = i18n.resolvedLanguage ?? i18n.language;
  const isJapanese = language.toLowerCase().startsWith('ja');
  const seasonLabel =
    isMarathon && !isAllTime
      ? formatMarathonUiLabel(selectedMarathon, isJapanese ? 'ja' : 'en')
      : '';
  const singleUserMarathon =
    !isMarathon && selectedUserMarathons.length === 1 ? selectedUserMarathons[0] : null;
  const userScopeLabel = singleUserMarathon
    ? formatMarathonUiLabel(singleUserMarathon, isJapanese ? 'ja' : 'en')
    : '';
  const availableAllTimeCount = allTimeMarathonNames.filter(hasMarathonBreakdown).length;
  const selectedMetric =
    metricChoice?.scope === scopeKey ? metricChoice.metric : (breakdown?.defaultMetric ?? 'time');
  const selectedTitleId = titleSelection?.scope === scopeKey ? titleSelection.titleId : null;
  const orderedCategories = useMemo(
    () =>
      [...(breakdown?.categories ?? [])].sort((left, right) =>
        compareMetricValuesDescending(left.totals[selectedMetric], right.totals[selectedMetric]),
      ),
    [breakdown, selectedMetric],
  );
  const visibleCategories = useMemo(
    () =>
      isMarathon
        ? orderedCategories
        : orderedCategories.filter((category) =>
            READING_METRIC_KEYS.some((metric) => {
              const value = category.totals[metric];
              return value != null && value > 0;
            }),
          ),
    [isMarathon, orderedCategories],
  );

  useEffect(() => {
    setExpandedCategories(new Set());
    setOpenVolumeKey(null);
    setRevealedVolumeKey(null);
    setFocusedCategoryKey(null);
    setOpenReadersKey(null);
    setHoveredReader(null);
    setHighlightedSeason(null);
  }, [scopeKey]);

  useEffect(() => {
    setHighlightedSeason(null);
  }, [openReadersKey]);

  const categoryLabel = (key: MainCategoryKey) => t(`readingBreakdown.categories.${key}`);
  const subcategoryLabel = (key: string) => t(`readingBreakdown.subcategories.${key}`);
  const metricLabel = (metric: ReadingMetricKey) => t(`readingBreakdown.metrics.${metric}`);
  const metricHasData = breakdown ? hasReadingMetricData(breakdown, selectedMetric) : false;

  const selectedTitle = useMemo(() => {
    if (!breakdown || !selectedTitleId) return null;
    for (const category of breakdown.categories) {
      for (const subcategory of category.subcategories) {
        for (const title of subcategory.titles) {
          const key = titleKey(category.key, subcategory.key, title);
          if (key === selectedTitleId) return { title, category, subcategory, key };
        }
      }
    }
    return null;
  }, [breakdown, selectedTitleId]);

  const selectedTitleValue = selectedTitle ? selectedTitle.title.metrics[selectedMetric] : null;
  const selectedTitleShare = selectedTitle ? selectedTitle.title.shares[selectedMetric] : null;

  const titleHighlight = useMemo<ReadingBreakdownChartHighlight | null>(() => {
    if (!selectedTitle || selectedTitleValue == null || selectedTitleValue <= 0) return null;

    const subcategoryTotal = selectedTitle.subcategory.metrics[selectedMetric];
    if (subcategoryTotal == null || subcategoryTotal <= 0) return null;

    const spanFraction = Math.min(1, Math.max(0, selectedTitleValue / subcategoryTotal));
    let preceding: number | null = 0;
    for (const title of selectedTitle.subcategory.titles) {
      if (title === selectedTitle.title) break;
      const value = title.metrics[selectedMetric];
      if (value == null) {
        preceding = null;
        break;
      }
      preceding += value;
    }

    const maxStartFraction = Math.max(0, 1 - spanFraction);
    const startFraction =
      preceding == null
        ? maxStartFraction / 2
        : Math.min(maxStartFraction, Math.max(0, preceding / subcategoryTotal));

    return {
      parentSliceId: `${selectedTitle.category.key}-${selectedTitle.subcategory.key}`,
      label: titleDisplayName(selectedTitle.title, t('common.notAvailable')),
      value: selectedTitleValue,
      valueText: formatMetricValue(t, language, selectedMetric, selectedTitleValue),
      percentText: formatReadingShare(selectedTitleShare ?? 0),
      startFraction,
      spanFraction,
    };
  }, [selectedTitle, selectedTitleValue, selectedTitleShare, selectedMetric, language, t]);

  const focusedCategory =
    breakdown && focusedCategoryKey
      ? (breakdown.categories.find((category) => category.key === focusedCategoryKey) ?? null)
      : null;
  const focusedCategoryTotal = focusedCategory ? focusedCategory.totals[selectedMetric] : null;
  const focusedHasData =
    !focusedCategory || (focusedCategoryTotal != null && focusedCategoryTotal > 0);
  const chartHasData = metricHasData && focusedHasData;

  const openCategoryDetails = (key: MainCategoryKey) => {
    setExpandedCategories((previous) => {
      if (previous.has(key)) return previous;
      const next = new Set(previous);
      next.add(key);
      return next;
    });
  };

  const focusCategory = (key: MainCategoryKey) => {
    setFocusedCategoryKey(key);
    setTitleSelection(null);
    setOpenVolumeKey(null);
    setRevealedVolumeKey(null);
    setOpenReadersKey(null);
    setHoveredReader(null);
    openCategoryDetails(key);
  };

  const handleSliceClick = (sliceId: string) => {
    if (!breakdown) return;
    if (sliceId.startsWith('broad-')) {
      const key = sliceId.slice('broad-'.length) as MainCategoryKey;
      if (!breakdown.categories.some((category) => category.key === key)) return;
      focusCategory(key);
      return;
    }
    if (focusedCategoryKey) {
      openCategoryDetails(focusedCategoryKey);
      return;
    }
    const category = breakdown.categories.find((item) => sliceId.startsWith(`${item.key}-`));
    if (category) focusCategory(category.key);
  };

  const slices = useMemo<ReadingBreakdownChartSlice[]>(() => {
    if (!breakdown || !metricHasData) return [];
    const selectedMetricLabel = t(`readingBreakdown.metrics.${selectedMetric}`);

    if (focusedCategory) {
      const categoryValue = focusedCategory.totals[selectedMetric];
      if (categoryValue == null || categoryValue <= 0) return [];
      const categoryShare = focusedCategory.shares[selectedMetric];

      return focusedCategory.subcategories
        .flatMap<ReadingBreakdownChartSlice>((subcategory) => {
          const value = subcategory.metrics[selectedMetric];
          if (value == null || value <= 0) return [];

          const subcategoryName = t(`readingBreakdown.subcategories.${subcategory.key}`);
          const valueText = formatMetricValue(t, language, selectedMetric, value);
          const percentText = formatReadingShare((value / categoryValue) * 100);

          return [
            {
              id: `${focusedCategory.key}-${subcategory.key}`,
              label: t(`readingBreakdown.chartSubcategories.${subcategory.key}`),
              value,
              valueText,
              percentText,
              color: subcategory.color,
              tooltipTitle: subcategoryName,
              tooltipLines: [
                t('readingBreakdown.tooltip.mainTotal', {
                  category: t(`readingBreakdown.categories.${focusedCategory.key}`),
                  metric: selectedMetricLabel,
                  value: formatMetricValue(t, language, selectedMetric, categoryValue),
                  percent: formatShare(t, categoryShare),
                }),
                t('readingBreakdown.tooltip.subcategory', {
                  subcategory: subcategoryName,
                  metric: selectedMetricLabel,
                  value: valueText,
                  percent: percentText,
                }),
              ],
            },
          ];
        })
        .sort((left, right) => right.value - left.value);
    }

    if (isMarathon) {
      return breakdown.categories
        .flatMap<ReadingBreakdownChartSlice>((category) => {
          const value = category.totals[selectedMetric];
          if (value == null || value <= 0) return [];
          const valueText = formatMetricValue(t, language, selectedMetric, value);
          const percentText = formatReadingShare(category.shares[selectedMetric] ?? 0);
          const name = t(`readingBreakdown.categories.${category.key}`);

          return [
            {
              id: `broad-${category.key}`,
              label: name,
              value,
              valueText,
              percentText,
              color: category.color,
              tooltipTitle: name,
              tooltipLines: [
                t('readingBreakdown.tooltip.mainTotal', {
                  category: name,
                  metric: selectedMetricLabel,
                  value: valueText,
                  percent: percentText,
                }),
              ],
            },
          ];
        })
        .sort((left, right) => right.value - left.value);
    }

    return breakdown.categories
      .flatMap<ReadingBreakdownChartSlice>((category) => {
        const categoryValue = category.totals[selectedMetric];
        if (categoryValue == null || categoryValue <= 0) return [];
        const categoryShare = category.shares[selectedMetric];

        return category.subcategories.flatMap<ReadingBreakdownChartSlice>((subcategory) => {
          const value = subcategory.metrics[selectedMetric];
          if (value == null || value <= 0) return [];

          const subcategoryName = t(`readingBreakdown.subcategories.${subcategory.key}`);
          const valueText = formatMetricValue(t, language, selectedMetric, value);
          const percentText = formatReadingShare(subcategory.shares[selectedMetric] ?? 0);

          return [
            {
              id: `${category.key}-${subcategory.key}`,
              label: t(`readingBreakdown.chartSubcategories.${subcategory.key}`),
              value,
              valueText,
              percentText,
              color: subcategory.color,
              tooltipTitle: subcategoryName,
              tooltipLines: [
                t('readingBreakdown.tooltip.mainTotal', {
                  category: t(`readingBreakdown.categories.${category.key}`),
                  metric: selectedMetricLabel,
                  value: formatMetricValue(t, language, selectedMetric, categoryValue),
                  percent: formatShare(t, categoryShare),
                }),
                t('readingBreakdown.tooltip.subcategory', {
                  subcategory: subcategoryName,
                  metric: selectedMetricLabel,
                  value: valueText,
                  percent: percentText,
                }),
              ],
            },
          ];
        });
      })
      .sort((left, right) => right.value - left.value);
  }, [breakdown, focusedCategory, isMarathon, metricHasData, selectedMetric, language, t]);

  const enabled = Boolean(breakdown) && chartHasData;
  const { containerRef, canvasRef } = useReadingBreakdownChart({
    slices,
    scope: `${scopeKey}:${language}:${selectedMetric}`,
    enabled,
    highlight: titleHighlight,
    showCallouts: true,
    onSliceClick: handleSliceClick,
  });

  if (!breakdown) {
    if (!isMarathon) return null;
    return (
      <section className="chart-section reading-breakdown-section" aria-labelledby={headingId}>
        <div className="reading-breakdown-header">
          <div>
            <p className="reading-breakdown-eyebrow">
              {isAllTime ? t('readingBreakdown.eyebrowAllTime') : seasonLabel}
            </p>
            <h2 id={headingId} className="reading-breakdown-title">
              {isAllTime ? t('readingBreakdown.titleAllTime') : t('readingBreakdown.titleMarathon')}
            </h2>
          </div>
          <p className="reading-breakdown-subtitle">
            {isAllTime
              ? t('readingBreakdown.subtitleAllTime')
              : t('readingBreakdown.subtitleMarathon', { season: seasonLabel })}
          </p>
        </div>
        <p className="reading-breakdown-empty">
          {isAllTime
            ? t('readingBreakdown.unavailableAllTime')
            : t('readingBreakdown.unavailableMarathon', { season: seasonLabel })}
        </p>
      </section>
    );
  }

  const hasSubcategories = breakdown.categories.some(
    (category) => category.subcategories.length > 0,
  );
  const descriptionDetails =
    isMarathon || focusedCategory
      ? slices
          .map((slice) =>
            t('readingBreakdown.pieSliceDetail', {
              label: slice.label,
              value: slice.valueText,
              percent: slice.percentText,
            }),
          )
          .join(' ')
      : breakdown.categories
          .flatMap((category) =>
            category.subcategories.flatMap((subcategory) => {
              const value = subcategory.metrics[selectedMetric];
              const share = subcategory.shares[selectedMetric];
              if (value == null || value <= 0) return [];
              return [
                t('readingBreakdown.detailItem', {
                  main: categoryLabel(category.key),
                  sub: subcategoryLabel(subcategory.key),
                  value: formatMetricValue(t, language, selectedMetric, value),
                  percent: formatReadingShare(share ?? 0),
                }),
              ];
            }),
          )
          .join(' ');

  const titleText = isAllTime
    ? t('readingBreakdown.titleAllTime')
    : isMarathon
      ? t('readingBreakdown.titleMarathon')
      : t('readingBreakdown.title');
  const subtitleText = isAllTime
    ? t('readingBreakdown.subtitleAllTime')
    : isMarathon
      ? t('readingBreakdown.subtitleMarathon', { season: seasonLabel })
      : t('readingBreakdown.subtitle', { username: breakdown.username });
  const noDataText = isAllTime
    ? t('readingBreakdown.noDataAllTime')
    : isMarathon
      ? t('readingBreakdown.noDataMarathon', { season: seasonLabel })
      : singleUserMarathon
        ? t('readingBreakdown.noData', {
            username: breakdown.username,
            scope: userScopeLabel,
          })
        : t('readingBreakdown.noDataSelected', { username: breakdown.username });
  const metricNoDataText = isAllTime
    ? t('readingBreakdown.metricNoDataAllTime', { metric: metricLabel(selectedMetric) })
    : isMarathon
      ? t('readingBreakdown.metricNoDataMarathon', {
          season: seasonLabel,
          metric: metricLabel(selectedMetric),
        })
      : singleUserMarathon
        ? t('readingBreakdown.metricNoData', {
            username: breakdown.username,
            scope: userScopeLabel,
            metric: metricLabel(selectedMetric),
          })
        : t('readingBreakdown.metricNoDataSelected', {
            username: breakdown.username,
            metric: metricLabel(selectedMetric),
          });
  const focusedNoDataText = focusedCategory
    ? t('readingBreakdown.focusedMetricNoData', {
        metric: metricLabel(selectedMetric),
        category: categoryLabel(focusedCategory.key),
      })
    : metricNoDataText;
  const chartDescriptionText = isAllTime
    ? t('readingBreakdown.chartDescriptionAllTime', {
        metric: metricLabel(selectedMetric),
        details: descriptionDetails,
      })
    : isMarathon
      ? t('readingBreakdown.chartDescriptionMarathon', {
          season: seasonLabel,
          metric: metricLabel(selectedMetric),
          details: descriptionDetails,
        })
      : singleUserMarathon
        ? t('readingBreakdown.chartDescription', {
            username: breakdown.username,
            scope: userScopeLabel,
            metric: metricLabel(selectedMetric),
            details: descriptionDetails,
          })
        : t('readingBreakdown.chartDescriptionSelected', {
            username: breakdown.username,
            metric: metricLabel(selectedMetric),
            details: descriptionDetails,
          });
  const chartAriaLabelText = isAllTime
    ? t('readingBreakdown.chartAriaLabelAllTime', { metric: metricLabel(selectedMetric) })
    : isMarathon
      ? t('readingBreakdown.chartAriaLabelMarathon', {
          season: seasonLabel,
          metric: metricLabel(selectedMetric),
        })
      : singleUserMarathon
        ? t('readingBreakdown.chartAriaLabel', {
            username: breakdown.username,
            scope: userScopeLabel,
            metric: metricLabel(selectedMetric),
          })
        : t('readingBreakdown.chartAriaLabelSelected', {
            username: breakdown.username,
            metric: metricLabel(selectedMetric),
          });
  const tableCaptionText = isAllTime
    ? t('readingBreakdown.tableCaptionAllTime')
    : isMarathon
      ? t('readingBreakdown.tableCaptionMarathon', { season: seasonLabel })
      : singleUserMarathon
        ? t('readingBreakdown.tableCaption', {
            username: breakdown.username,
            scope: userScopeLabel,
          })
        : t('readingBreakdown.tableCaptionSelected', { username: breakdown.username });
  const tableHintText = isMarathon
    ? t('readingBreakdown.tableHintMarathon')
    : t('readingBreakdown.tableHint');
  const eyebrowText = isAllTime
    ? t('readingBreakdown.eyebrowAllTime')
    : isMarathon
      ? seasonLabel
      : singleUserMarathon
        ? userScopeLabel
        : t('readingBreakdown.eyebrowSelected');

  const toggleCategory = (key: MainCategoryKey) => {
    setExpandedCategories((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleCategoryFocus = (key: MainCategoryKey) => {
    if (focusedCategoryKey === key) {
      setFocusedCategoryKey(null);
      setTitleSelection(null);
      setOpenVolumeKey(null);
      setRevealedVolumeKey(null);
      setOpenReadersKey(null);
      setHoveredReader(null);
      return;
    }
    focusCategory(key);
  };

  const toggleReaders = (key: string) => {
    setOpenReadersKey(openReadersKey === key ? null : key);
    setHoveredReader(null);
  };

  const toggleTitle = (
    key: string,
    categoryKey: MainCategoryKey,
    hasReaderDrilldown: boolean,
    focusCategoryOnSelect = true,
  ) => {
    const alreadySelected = titleSelection?.scope === scopeKey && titleSelection.titleId === key;
    if (alreadySelected) {
      setTitleSelection(null);
      if (hasReaderDrilldown) {
        setOpenReadersKey((previous) => (previous === key ? null : previous));
      }
      return;
    }
    setTitleSelection({ scope: scopeKey, titleId: key });
    setOpenReadersKey(hasReaderDrilldown ? key : null);
    if (
      focusCategoryOnSelect &&
      (isMarathon || (focusedCategoryKey && focusedCategoryKey !== categoryKey))
    ) {
      setFocusedCategoryKey(categoryKey);
    }
  };

  const toggleSeasonHighlight = (key: string, season: string) => {
    setHighlightedSeason((previous) =>
      previous?.key === key && previous.season === season ? null : { key, season },
    );
  };

  const renderMetricCells = (metrics: ReadingMetricValues, shares: ReadingMetricValues) => (
    <>
      <td className="numeric">{formatTableCellValue(t, language, 'time', metrics.time)}</td>
      <td className="numeric">{formatTableCellValue(t, language, 'pages', metrics.pages)}</td>
      <td className="numeric">
        {formatTableCellValue(t, language, 'characters', metrics.characters)}
      </td>
      <td className="numeric">{formatTableCellValue(t, language, 'sources', metrics.sources)}</td>
      <td className="numeric">{formatTableCellShare(shares[selectedMetric])}</td>
    </>
  );

  return (
    <section className="chart-section reading-breakdown-section" aria-labelledby={headingId}>
      <div className="reading-breakdown-header">
        <div>
          <p className="reading-breakdown-eyebrow">{eyebrowText}</p>
          <h2 id={headingId} className="reading-breakdown-title">
            {titleText}
          </h2>
        </div>
        <p className="reading-breakdown-subtitle">{subtitleText}</p>
      </div>
      {isAllTime &&
        allTimeMarathonNames.length > 0 &&
        availableAllTimeCount < allTimeMarathonNames.length && (
          <p className="reading-breakdown-coverage-note">
            {t('readingBreakdown.allTimeCoverage', {
              available: availableAllTimeCount,
              selected: allTimeMarathonNames.length,
            })}
          </p>
        )}

      {!breakdown.hasData ? (
        <p className="reading-breakdown-empty">{noDataText}</p>
      ) : (
        <div className="reading-breakdown-content">
          <div className="reading-breakdown-controls">
            <span id={metricLabelId} className="reading-breakdown-controls-label">
              {t('readingBreakdown.metricSelectorLabel')}
            </span>
            <div role="group" aria-labelledby={metricLabelId} className="reading-breakdown-metrics">
              {READING_METRIC_KEYS.map((metric) => (
                <button
                  key={metric}
                  type="button"
                  className={`reading-breakdown-metric-button${selectedMetric === metric ? ' is-active' : ''}`}
                  aria-pressed={selectedMetric === metric}
                  onClick={() => setMetricChoice({ scope: scopeKey, metric })}
                >
                  {metricLabel(metric)}
                </button>
              ))}
            </div>
          </div>

          <ul
            className="reading-breakdown-legend"
            aria-label={t('readingBreakdown.mainLegendLabel')}
          >
            {visibleCategories.map((category) => {
              const value = category.totals[selectedMetric];
              const share = category.shares[selectedMetric];
              const valueText = formatMetricValue(t, language, selectedMetric, value);
              const shareText = share == null ? null : formatReadingShare(share);
              const isFocused = focusedCategoryKey === category.key;
              const legendContent = (
                <>
                  <span
                    className="reading-breakdown-swatch"
                    style={{ backgroundColor: category.color }}
                    aria-hidden="true"
                  />
                  <span className="reading-breakdown-legend-text">
                    <span className="reading-breakdown-legend-name">
                      {categoryLabel(category.key)}
                    </span>
                    <span className="reading-breakdown-legend-value">
                      {valueText}
                      {shareText ? ` · ${shareText}` : ''}
                    </span>
                  </span>
                </>
              );
              return (
                <li
                  key={category.key}
                  className={`reading-breakdown-legend-item is-clickable${value == null || value === 0 ? ' is-zero' : ''}${isFocused ? ' is-focused' : ''}`}
                >
                  <button
                    type="button"
                    className="reading-breakdown-legend-button"
                    aria-pressed={isFocused}
                    onClick={() => toggleCategoryFocus(category.key)}
                  >
                    {legendContent}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="reading-breakdown-focus-hint">
            {focusedCategory
              ? t(
                  isMarathon
                    ? 'readingBreakdown.pieFocusHintActive'
                    : 'readingBreakdown.pieFocusHintProfileActive',
                  { category: categoryLabel(focusedCategory.key) },
                )
              : t(
                  isMarathon
                    ? 'readingBreakdown.pieFocusHint'
                    : 'readingBreakdown.pieFocusHintProfile',
                )}
          </p>

          {!chartHasData ? (
            <p className="reading-breakdown-metric-empty">
              {!metricHasData ? metricNoDataText : focusedNoDataText}
            </p>
          ) : (
            <div className={`reading-breakdown-chart-area${isMarathon ? ' is-marathon' : ''}`}>
              <div ref={containerRef} className="reading-breakdown-chart-container">
                <p id={descriptionId} className="sr-only">
                  {chartDescriptionText}
                </p>
                <canvas
                  ref={canvasRef}
                  role="img"
                  aria-label={chartAriaLabelText}
                  aria-describedby={descriptionId}
                />
              </div>
            </div>
          )}

          {selectedTitle && (
            <div className="reading-breakdown-highlight-bar">
              <p className="reading-breakdown-highlight-caption" role="status">
                {selectedTitleValue != null && selectedTitleValue > 0
                  ? t('readingBreakdown.titleHighlight', {
                      title: titleDisplayName(selectedTitle.title, t('common.notAvailable')),
                      value: formatMetricValue(t, language, selectedMetric, selectedTitleValue),
                      percent: formatReadingShare(selectedTitleShare ?? 0),
                    })
                  : t('readingBreakdown.titleHighlightUnavailable', {
                      title: titleDisplayName(selectedTitle.title, t('common.notAvailable')),
                      metric: metricLabel(selectedMetric),
                    })}
              </p>
              <button
                type="button"
                className="reading-breakdown-clear-highlight"
                onClick={() => setTitleSelection(null)}
              >
                {t('readingBreakdown.clearTitleHighlight')}
              </button>
            </div>
          )}

          <div className="reading-breakdown-table-wrap">
            {hasSubcategories && <p className="reading-breakdown-table-hint">{tableHintText}</p>}
            <table className="reading-breakdown-table">
              <caption className="sr-only">{tableCaptionText}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('readingBreakdown.table.category')}</th>
                  <th scope="col" className="numeric">
                    {t('readingBreakdown.table.time')}
                  </th>
                  <th scope="col" className="numeric">
                    {t('readingBreakdown.table.pages')}
                  </th>
                  <th scope="col" className="numeric">
                    {t('readingBreakdown.table.characters')}
                  </th>
                  <th scope="col" className="numeric">
                    {isMarathon
                      ? t('readingBreakdown.table.sourcesReaders')
                      : t('readingBreakdown.table.sources')}
                  </th>
                  <th scope="col" className="numeric">
                    {t('readingBreakdown.table.shareByMetric', {
                      metric: metricLabel(selectedMetric),
                    })}
                  </th>
                </tr>
              </thead>
              {visibleCategories.map((category) => {
                const isOpen = expandedCategories.has(category.key);
                const hasCategorySubcategories = category.subcategories.length > 0;
                const subRowsId = `${tableId}-subrows-${category.key}`;
                const label = categoryLabel(category.key);

                return (
                  <Fragment key={category.key}>
                    <tbody className="reading-breakdown-main-group">
                      <tr className="reading-breakdown-main-row">
                        <th scope="row">
                          <span className="reading-breakdown-category-cell">
                            <span
                              className="reading-breakdown-swatch"
                              style={{ backgroundColor: category.color }}
                              aria-hidden="true"
                            />
                            {hasCategorySubcategories ? (
                              <button
                                type="button"
                                className="reading-breakdown-row-toggle"
                                aria-expanded={isOpen}
                                aria-controls={subRowsId}
                                onClick={() => toggleCategory(category.key)}
                              >
                                <svg
                                  className={`reading-breakdown-chevron${isOpen ? ' is-open' : ''}`}
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="1.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <polyline points="6 3.5 10.5 8 6 12.5" />
                                </svg>
                                <span>{label}</span>
                                <span className="sr-only">
                                  {isOpen
                                    ? t('readingBreakdown.table.hideSubcategories')
                                    : t('readingBreakdown.table.showSubcategories')}
                                </span>
                              </button>
                            ) : (
                              <span>{label}</span>
                            )}
                          </span>
                        </th>
                        {renderMetricCells(category.totals, category.shares)}
                      </tr>
                    </tbody>
                    {hasCategorySubcategories && (
                      <tbody id={subRowsId} className="reading-breakdown-subrows" hidden={!isOpen}>
                        {[...category.subcategories]
                          .sort((left, right) =>
                            compareMetricValuesDescending(
                              left.metrics[selectedMetric],
                              right.metrics[selectedMetric],
                            ),
                          )
                          .map((subcategory) => {
                            const sortedTitles = [...subcategory.titles].sort((left, right) =>
                              compareMetricValuesDescending(
                                left.metrics[selectedMetric],
                                right.metrics[selectedMetric],
                              ),
                            );
                            return (
                              <Fragment key={subcategory.key}>
                                <tr className="reading-breakdown-sub-row">
                                  <th scope="row">
                                    <span className="reading-breakdown-category-cell reading-breakdown-category-cell--sub">
                                      <span
                                        className="reading-breakdown-swatch"
                                        style={{ backgroundColor: subcategory.color }}
                                        aria-hidden="true"
                                      />
                                      <span>{subcategoryLabel(subcategory.key)}</span>
                                    </span>
                                  </th>
                                  {renderMetricCells(subcategory.metrics, subcategory.shares)}
                                </tr>
                                {sortedTitles.map((title, titleIndex) => {
                                  const key = titleKey(category.key, subcategory.key, title);
                                  const isSelected = selectedTitleId === key;
                                  const name = titleDisplayName(title, t('common.notAvailable'));
                                  const hasVolume =
                                    title.volumeCount != null &&
                                    title.volumeCount > 0 &&
                                    title.volumeLabels.length > 0;
                                  const isMultiVolume = hasVolume && title.volumeCount! > 1;
                                  const volumeLabels = title.volumeLabels.map((volumeLabel) =>
                                    formatVolumeLabel(volumeLabel, t),
                                  );
                                  const rawVolumeLabels = title.volumeLabels;
                                  const volumeChipText =
                                    title.volumeCount === 1
                                      ? volumeLabels[0]
                                      : t('readingBreakdown.volumeCount', {
                                          count: title.volumeCount ?? 0,
                                        });
                                  const volumePopoverId = `${tableId}-volumes-${category.key}-${subcategory.key}-${titleIndex}`;
                                  const rawVolume = title.volumes[0]?.volume?.raw;
                                  const hasReaders =
                                    isMarathon &&
                                    title.readerCount != null &&
                                    title.readerCount > 0;
                                  const hasReaderDrilldown = hasReaders && title.readers.length > 0;
                                  const readerListId = `${tableId}-readers-${category.key}-${subcategory.key}-${titleIndex}`;
                                  const isReaderListOpen =
                                    hasReaderDrilldown && openReadersKey === key;
                                  const sortedReaders = [...title.readers].sort((left, right) => {
                                    const leftValue = left.metrics[selectedMetric];
                                    const rightValue = right.metrics[selectedMetric];
                                    if (leftValue == null && rightValue == null) {
                                      return left.user.localeCompare(right.user);
                                    }
                                    if (leftValue == null) return 1;
                                    if (rightValue == null) return -1;
                                    if (rightValue !== leftValue) return rightValue - leftValue;
                                    return left.user.localeCompare(right.user);
                                  });
                                  const isAggregateReaderActive =
                                    hoveredReader?.key === key &&
                                    hoveredReader.user === AGGREGATE_READER_ID;
                                  const activeReader =
                                    hoveredReader?.key === key && !isAggregateReaderActive
                                      ? (sortedReaders.find(
                                          (reader) => reader.user === hoveredReader.user,
                                        ) ?? null)
                                      : null;
                                  const activeReaderVolumeLabels = isAggregateReaderActive
                                    ? (title.hiddenReaderVolumeLabels ?? [])
                                    : (activeReader?.volumeLabels ?? []);
                                  const seasonVolumeLabels =
                                    highlightedSeason?.key === key
                                      ? (title.marathonVolumeLabels?.[highlightedSeason.season] ??
                                        [])
                                      : [];
                                  const activeVolumeLabels = new Set([
                                    ...activeReaderVolumeLabels,
                                    ...seasonVolumeLabels,
                                  ]);
                                  const hasActiveVolumes =
                                    activeVolumeLabels.size > 0 &&
                                    title.volumeLabels.some((label) =>
                                      activeVolumeLabels.has(label),
                                    );
                                  const isVolumeListVisible =
                                    isMultiVolume &&
                                    (openVolumeKey === key ||
                                      revealedVolumeKey === key ||
                                      isReaderListOpen ||
                                      hasActiveVolumes);
                                  const showSeasonButtons = isReaderListOpen || hasVolume;
                                  const readerDrilldownRows = [
                                    ...sortedReaders.map((reader) => ({
                                      kind: 'reader' as const,
                                      reader,
                                    })),
                                    ...(title.hiddenReaderCount > 0
                                      ? [{ kind: 'aggregate' as const }]
                                      : []),
                                  ].sort((left, right) => {
                                    if (left.kind === 'aggregate') return 1;
                                    if (right.kind === 'aggregate') return -1;
                                    return compareMetricValuesDescending(
                                      left.reader.metrics[selectedMetric],
                                      right.reader.metrics[selectedMetric],
                                    );
                                  });

                                  return (
                                    <Fragment key={key}>
                                      <tr
                                        className={`reading-breakdown-title-row${isSelected ? ' is-selected' : ''}`}
                                      >
                                        <th scope="row">
                                          <span className="reading-breakdown-category-cell reading-breakdown-category-cell--title">
                                            <span
                                              className="reading-breakdown-title-marker"
                                              aria-hidden="true"
                                            />
                                            <span className="reading-breakdown-title-content">
                                              <span className="reading-breakdown-title-line">
                                                <button
                                                  type="button"
                                                  className="reading-breakdown-title-toggle"
                                                  aria-pressed={isSelected}
                                                  onClick={() =>
                                                    toggleTitle(
                                                      key,
                                                      category.key,
                                                      hasReaderDrilldown,
                                                    )
                                                  }
                                                >
                                                  {name}
                                                </button>
                                                {hasVolume &&
                                                  (isMultiVolume ? (
                                                    <span
                                                      className="reading-breakdown-volumes"
                                                      onMouseEnter={() => setRevealedVolumeKey(key)}
                                                      onMouseLeave={() =>
                                                        setRevealedVolumeKey((previous) =>
                                                          previous === key ? null : previous,
                                                        )
                                                      }
                                                      onFocusCapture={() =>
                                                        setRevealedVolumeKey(key)
                                                      }
                                                      onBlurCapture={(event) => {
                                                        const nextTarget =
                                                          event.relatedTarget as Node | null;
                                                        if (
                                                          !event.currentTarget.contains(nextTarget)
                                                        ) {
                                                          setRevealedVolumeKey((previous) =>
                                                            previous === key ? null : previous,
                                                          );
                                                        }
                                                      }}
                                                    >
                                                      <button
                                                        type="button"
                                                        className={`reading-breakdown-volume-chip is-multi${hasActiveVolumes ? ' is-active' : ''}`}
                                                        aria-expanded={isVolumeListVisible}
                                                        aria-controls={volumePopoverId}
                                                        aria-label={t(
                                                          'readingBreakdown.volumeAriaLabel',
                                                          {
                                                            title: name,
                                                            count: title.volumeCount,
                                                            volumes: volumeLabels.join(', '),
                                                          },
                                                        )}
                                                        onClick={() =>
                                                          setOpenVolumeKey((previous) =>
                                                            previous === key ? null : key,
                                                          )
                                                        }
                                                      >
                                                        {volumeChipText}
                                                      </button>
                                                    </span>
                                                  ) : (
                                                    <span
                                                      className={`reading-breakdown-volume-chip${hasActiveVolumes ? ' is-active' : ''}`}
                                                      title={rawVolume ?? undefined}
                                                    >
                                                      {volumeChipText}
                                                    </span>
                                                  ))}
                                              </span>
                                              {isAllTime &&
                                                title.marathonNames.length > 0 &&
                                                (showSeasonButtons ? (
                                                  <span className="reading-breakdown-season-line">
                                                    {title.marathonNames.map(
                                                      (season, seasonIndex) => {
                                                        const fullSeasonLabel =
                                                          formatMarathonUiLabel(
                                                            season,
                                                            isJapanese ? 'ja' : 'en',
                                                          );
                                                        const isActiveSeason =
                                                          highlightedSeason?.key === key &&
                                                          highlightedSeason.season === season;
                                                        return (
                                                          <Fragment key={season}>
                                                            {seasonIndex > 0 && (
                                                              <span
                                                                className="reading-breakdown-season-separator"
                                                                aria-hidden="true"
                                                              >
                                                                ·
                                                              </span>
                                                            )}
                                                            <button
                                                              type="button"
                                                              className={`reading-breakdown-season-button${isActiveSeason ? ' is-active' : ''}`}
                                                              aria-pressed={isActiveSeason}
                                                              aria-label={t(
                                                                'readingBreakdown.highlightSeasonReaders',
                                                                { season: fullSeasonLabel },
                                                              )}
                                                              title={fullSeasonLabel}
                                                              onClick={() =>
                                                                toggleSeasonHighlight(key, season)
                                                              }
                                                            >
                                                              {formatCompactSeason(
                                                                season,
                                                                language,
                                                              )}
                                                            </button>
                                                          </Fragment>
                                                        );
                                                      },
                                                    )}
                                                  </span>
                                                ) : (
                                                  <span
                                                    className="reading-breakdown-season-line"
                                                    title={title.marathonNames
                                                      .map((season) =>
                                                        formatMarathonUiLabel(
                                                          season,
                                                          isJapanese ? 'ja' : 'en',
                                                        ),
                                                      )
                                                      .join(' · ')}
                                                  >
                                                    {title.marathonNames
                                                      .map((season) =>
                                                        formatCompactSeason(season, language),
                                                      )
                                                      .join(' · ')}
                                                  </span>
                                                ))}
                                              {isMultiVolume && (
                                                <span
                                                  id={volumePopoverId}
                                                  className="reading-breakdown-volume-popover"
                                                  role="tooltip"
                                                  hidden={!isVolumeListVisible}
                                                >
                                                  <span className="reading-breakdown-volume-popover-label">
                                                    {t('readingBreakdown.volumesRead')}
                                                  </span>
                                                  <span
                                                    className={`reading-breakdown-volume-pills${activeVolumeLabels.size > 0 ? ' has-active' : ''}`}
                                                  >
                                                    {rawVolumeLabels.map((volumeLabel) => (
                                                      <span
                                                        key={volumeLabel}
                                                        className={`reading-breakdown-volume-pill${activeVolumeLabels.has(volumeLabel) ? ' is-active' : ''}`}
                                                      >
                                                        {volumeLabel}
                                                      </span>
                                                    ))}
                                                  </span>
                                                </span>
                                              )}
                                            </span>
                                          </span>
                                        </th>
                                        <td className="numeric">
                                          {formatTableCellValue(
                                            t,
                                            language,
                                            'time',
                                            title.metrics.time,
                                          )}
                                        </td>
                                        <td className="numeric">
                                          {formatTableCellValue(
                                            t,
                                            language,
                                            'pages',
                                            title.metrics.pages,
                                          )}
                                        </td>
                                        <td className="numeric">
                                          {formatTableCellValue(
                                            t,
                                            language,
                                            'characters',
                                            title.metrics.characters,
                                          )}
                                        </td>
                                        <td className="numeric">
                                          {hasReaders &&
                                            (hasReaderDrilldown ? (
                                              <button
                                                type="button"
                                                className="reading-breakdown-readers-toggle"
                                                aria-expanded={isReaderListOpen}
                                                aria-controls={readerListId}
                                                onClick={() => toggleReaders(key)}
                                              >
                                                {t('readingBreakdown.readerCount', {
                                                  count: title.readerCount ?? 0,
                                                })}
                                              </button>
                                            ) : (
                                              <button
                                                type="button"
                                                className="reading-breakdown-readers-toggle"
                                                aria-expanded={false}
                                                aria-pressed={isSelected}
                                                onClick={() =>
                                                  toggleTitle(key, category.key, false, false)
                                                }
                                              >
                                                {t('readingBreakdown.readerCount', {
                                                  count: title.readerCount ?? 0,
                                                })}
                                              </button>
                                            ))}
                                        </td>
                                        <td className="numeric">
                                          {formatTableCellShare(title.shares[selectedMetric])}
                                        </td>
                                      </tr>
                                      {isReaderListOpen && hasReaderDrilldown && (
                                        <>
                                          {readerDrilldownRows.map((row, readerIndex) => {
                                            if (row.kind === 'aggregate') {
                                              const aggregateIsActive =
                                                hoveredReader?.key === key &&
                                                hoveredReader.user === AGGREGATE_READER_ID;
                                              return (
                                                <tr
                                                  key={`${key}-readers-aggregate`}
                                                  id={readerIndex === 0 ? readerListId : undefined}
                                                  className={`reading-breakdown-reader-detail-row reading-breakdown-reader-detail-row--aggregate${aggregateIsActive ? ' is-active' : ''}`}
                                                >
                                                  <th scope="row">
                                                    <button
                                                      type="button"
                                                      className="reading-breakdown-reader-aggregate"
                                                      onMouseEnter={() =>
                                                        setHoveredReader({
                                                          key,
                                                          user: AGGREGATE_READER_ID,
                                                        })
                                                      }
                                                      onMouseLeave={() =>
                                                        setHoveredReader((previous) =>
                                                          previous?.key === key &&
                                                          previous.user === AGGREGATE_READER_ID
                                                            ? null
                                                            : previous,
                                                        )
                                                      }
                                                      onFocus={() =>
                                                        setHoveredReader({
                                                          key,
                                                          user: AGGREGATE_READER_ID,
                                                        })
                                                      }
                                                      onBlur={() =>
                                                        setHoveredReader((previous) =>
                                                          previous?.key === key &&
                                                          previous.user === AGGREGATE_READER_ID
                                                            ? null
                                                            : previous,
                                                        )
                                                      }
                                                    >
                                                      <span className="reading-breakdown-reader-name">
                                                        {t('readingBreakdown.andMoreReaders', {
                                                          count: title.hiddenReaderCount,
                                                        })}
                                                      </span>
                                                    </button>
                                                  </th>
                                                  <td className="numeric">
                                                    {formatTableCellValue(
                                                      t,
                                                      language,
                                                      'time',
                                                      title.hiddenReaderMetrics.time,
                                                    )}
                                                  </td>
                                                  <td className="numeric">
                                                    {formatTableCellValue(
                                                      t,
                                                      language,
                                                      'pages',
                                                      title.hiddenReaderMetrics.pages,
                                                    )}
                                                  </td>
                                                  <td className="numeric">
                                                    {formatTableCellValue(
                                                      t,
                                                      language,
                                                      'characters',
                                                      title.hiddenReaderMetrics.characters,
                                                    )}
                                                  </td>
                                                  <td className="numeric">
                                                    {formatTableCellValue(
                                                      t,
                                                      language,
                                                      'sources',
                                                      title.hiddenReaderMetrics.sources,
                                                    )}
                                                  </td>
                                                  <td className="numeric" />
                                                </tr>
                                              );
                                            }
                                            const reader = row.reader;
                                            const isHovered =
                                              hoveredReader?.key === key &&
                                              hoveredReader.user === reader.user;
                                            const isSeasonMatch =
                                              highlightedSeason?.key === key &&
                                              highlightedSeason.season != null &&
                                              reader.marathonNames.includes(
                                                highlightedSeason.season,
                                              );
                                            const isSeasonDimmed =
                                              highlightedSeason?.key === key && !isSeasonMatch;
                                            return (
                                              <tr
                                                key={`${key}-reader-${reader.user}`}
                                                id={readerIndex === 0 ? readerListId : undefined}
                                                className={`reading-breakdown-reader-detail-row${isHovered ? ' is-active' : ''}${isSeasonMatch ? ' is-season-match' : ''}${isSeasonDimmed ? ' is-season-dimmed' : ''}`}
                                              >
                                                <th scope="row">
                                                  <a
                                                    href={buildUserUrl(reader.user)}
                                                    className="reading-breakdown-reader-link"
                                                    onMouseEnter={() =>
                                                      setHoveredReader({ key, user: reader.user })
                                                    }
                                                    onMouseLeave={() =>
                                                      setHoveredReader((previous) =>
                                                        previous?.key === key &&
                                                        previous.user === reader.user
                                                          ? null
                                                          : previous,
                                                      )
                                                    }
                                                    onFocus={() =>
                                                      setHoveredReader({ key, user: reader.user })
                                                    }
                                                    onBlur={() =>
                                                      setHoveredReader((previous) =>
                                                        previous?.key === key &&
                                                        previous.user === reader.user
                                                          ? null
                                                          : previous,
                                                      )
                                                    }
                                                  >
                                                    <span className="reading-breakdown-reader-name">
                                                      {reader.user}
                                                    </span>
                                                    {isAllTime &&
                                                      reader.marathonNames.length > 0 && (
                                                        <span
                                                          className="reading-breakdown-reader-seasons"
                                                          title={reader.marathonNames
                                                            .map((season) =>
                                                              formatMarathonUiLabel(
                                                                season,
                                                                isJapanese ? 'ja' : 'en',
                                                              ),
                                                            )
                                                            .join(' · ')}
                                                        >
                                                          {reader.marathonNames
                                                            .map((season) =>
                                                              formatCompactSeason(season, language),
                                                            )
                                                            .join(' · ')}
                                                        </span>
                                                      )}
                                                  </a>
                                                </th>
                                                <td className="numeric">
                                                  {formatTableCellValue(
                                                    t,
                                                    language,
                                                    'time',
                                                    reader.metrics.time,
                                                  )}
                                                </td>
                                                <td className="numeric">
                                                  {formatTableCellValue(
                                                    t,
                                                    language,
                                                    'pages',
                                                    reader.metrics.pages,
                                                  )}
                                                </td>
                                                <td className="numeric">
                                                  {formatTableCellValue(
                                                    t,
                                                    language,
                                                    'characters',
                                                    reader.metrics.characters,
                                                  )}
                                                </td>
                                                <td className="numeric">
                                                  {formatTableCellValue(
                                                    t,
                                                    language,
                                                    'sources',
                                                    reader.metrics.sources,
                                                  )}
                                                </td>
                                                <td className="numeric" />
                                              </tr>
                                            );
                                          })}
                                        </>
                                      )}
                                    </Fragment>
                                  );
                                })}
                              </Fragment>
                            );
                          })}
                      </tbody>
                    )}
                  </Fragment>
                );
              })}
              <tfoot>
                <tr>
                  <th scope="row">{t('readingBreakdown.table.total')}</th>
                  {READING_METRIC_KEYS.map((metric) => {
                    const accountedTotal = breakdown.totals[metric];
                    const difference = breakdown.notAccountedFor[metric];
                    const reportedTotal = breakdown.reportedTotals[metric];
                    const valueText = formatTableCellValue(t, language, metric, accountedTotal);
                    const hasDiscrepancy =
                      difference != null && difference !== 0 && reportedTotal != null;
                    const tooltipText = hasDiscrepancy
                      ? t('readingBreakdown.totalDiscrepancyTooltip', {
                          difference: formatMetricValue(t, language, metric, difference),
                          reported: formatMetricValue(t, language, metric, reportedTotal),
                        })
                      : null;
                    const discrepancyId = `${tableId}-total-discrepancy-${metric}`;
                    return (
                      <td key={metric} className="numeric">
                        {tooltipText ? (
                          <>
                            <span
                              className={`reading-breakdown-total-mismatch${isMarathon ? ' reading-breakdown-total-mismatch--plain' : ''}`}
                              title={tooltipText}
                              aria-describedby={discrepancyId}
                            >
                              {valueText}
                            </span>
                            <span id={discrepancyId} className="sr-only">
                              {tooltipText}
                            </span>
                          </>
                        ) : (
                          valueText
                        )}
                      </td>
                    );
                  })}
                  <td className="numeric">
                    {breakdown.totals[selectedMetric] == null
                      ? ''
                      : formatReadingShare(breakdown.totals[selectedMetric]! > 0 ? 100 : 0)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
