import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from '../hooks/StoreContext';
import { seasonEmojis } from '../constants';
import { formatMarathonUiLabel } from '../constants/cardCopy';
import { getMarathonOrder } from '../utils/helpers';
import { getLastYearMarathonNames } from '../utils/statsQueries';
import ToggleGroup from './a11y/ToggleGroup';
import type { AllStats, CommunityView } from '../types';

const SEASON_GROUPS = [
  { season: 'Spring', labelKey: 'communityScope.seasonSprings' },
  { season: 'Summer', labelKey: 'communityScope.seasonSummers' },
  { season: 'Autumn', labelKey: 'communityScope.seasonAutumns' },
  { season: 'Winter', labelKey: 'communityScope.seasonWinters' },
] as const;

function normalizeSeason(season: string): string {
  return season === 'Fall' ? 'Autumn' : season;
}

export default function CommunityViewControls({ allStats }: { allStats: AllStats }) {
  const { t } = useTranslation();
  const {
    communityView,
    setCommunityView,
    communityExcludedMarathons,
    setCommunityExcludedMarathons,
    toggleCommunityMarathon,
    cardLanguage,
    cardJaNumberStyle,
  } = useStore();

  const allMarathons = useMemo(() => getMarathonOrder(allStats), [allStats]);
  const availableSeasons = useMemo(
    () => new Set(allMarathons.map((marathonName) => normalizeSeason(marathonName.split(' ')[0]))),
    [allMarathons],
  );
  const lastYearMarathons = useMemo(() => getLastYearMarathonNames(allStats), [allStats]);
  const includedMarathons = useMemo(
    () => new Set(allMarathons.filter((name) => !communityExcludedMarathons.has(name))),
    [allMarathons, communityExcludedMarathons],
  );

  const sameMarathons = (expected: Set<string>) =>
    expected.size === includedMarathons.size &&
    [...expected].every((name) => includedMarathons.has(name));
  const seasonMarathons = (season: string) =>
    new Set(
      allMarathons.filter((marathonName) => normalizeSeason(marathonName.split(' ')[0]) === season),
    );

  const applyAll = () => setCommunityExcludedMarathons(new Set());
  const applyNone = () => setCommunityExcludedMarathons(new Set(allMarathons));
  const applySet = (selected: Set<string>) =>
    setCommunityExcludedMarathons(new Set(allMarathons.filter((name) => !selected.has(name))));

  const viewOptions: Array<{ value: CommunityView; label: string }> = [
    { value: 'marathon', label: t('communityScope.singleMarathon') },
    { value: 'allTime', label: t('communityScope.allTime') },
  ];

  return (
    <div className="community-scope" role="group" aria-label={t('communityScope.sectionLabel')}>
      <ToggleGroup
        label={t('communityScope.viewLabel')}
        value={communityView}
        options={viewOptions}
        onChange={setCommunityView}
      />

      {communityView === 'allTime' && (
        <div
          className="customizer-group community-filter-group"
          role="group"
          aria-label={t('communityScope.filterLabel')}
        >
          <div className="filter-header-row">
            <span>{t('customizer.includedMarathons')}</span>
            <div
              className="quick-select-buttons"
              role="group"
              aria-label={t('customizer.quickSelectMarathons')}
            >
              <button
                type="button"
                className={`quick-btn ${sameMarathons(new Set(allMarathons)) ? 'active' : ''}`}
                aria-pressed={sameMarathons(new Set(allMarathons))}
                onClick={applyAll}
              >
                {t('customizer.all')}
              </button>
              <button
                type="button"
                className={`quick-btn ${sameMarathons(lastYearMarathons) ? 'active' : ''}`}
                aria-pressed={sameMarathons(lastYearMarathons)}
                onClick={() => applySet(lastYearMarathons)}
              >
                {t('customizer.lastYear')}
              </button>
              {SEASON_GROUPS.filter(({ season }) => availableSeasons.has(season)).map(
                ({ season, labelKey }) => {
                  const matchesSeason = sameMarathons(seasonMarathons(season));
                  return (
                    <button
                      key={season}
                      type="button"
                      className={`quick-btn ${matchesSeason ? 'active' : ''}`}
                      aria-pressed={matchesSeason}
                      onClick={() => applySet(seasonMarathons(season))}
                    >
                      {t(labelKey)}
                    </button>
                  );
                },
              )}
              <button
                type="button"
                className={`quick-btn ${includedMarathons.size === 0 ? 'active' : ''}`}
                aria-pressed={includedMarathons.size === 0}
                onClick={applyNone}
              >
                {t('customizer.none')}
              </button>
            </div>
          </div>

          <p className="community-filter-hint">{t('communityScope.filterHint')}</p>

          <div className="marathon-checkboxes">
            {allMarathons.map((marathonName) => {
              const season = marathonName.split(' ')[0];
              const emoji = seasonEmojis[season] || '';
              const label = formatMarathonUiLabel(marathonName, cardLanguage, cardJaNumberStyle);
              const pillLabel = `${emoji} ${label}`;
              const isIncluded = includedMarathons.has(marathonName);

              return (
                <label
                  key={marathonName}
                  aria-label={pillLabel}
                  className={`checkbox-pill-label checkbox-pill-label--simple ${
                    isIncluded ? '' : 'excluded'
                  }`}
                >
                  <div className="checkbox-pill-content">
                    <input
                      type="checkbox"
                      checked={isIncluded}
                      onChange={() => toggleCommunityMarathon(marathonName)}
                    />
                    <span className="pill-text">{pillLabel}</span>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
