import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from '../hooks/StoreContext';
import { useExactUser } from '../hooks/useExactUser';
import { useAchievementCardVisible } from '../hooks/useAchievementCardVisible';
import { accentColors } from '../theme/colors';
import { seasonEmojis } from '../constants';
import { formatMarathonUiLabel } from '../constants/cardCopy';
import { getAvailableThemes } from '../utils/marathonTheme';
import ColorRadioGroup from './a11y/ColorRadioGroup';
import CommunityViewControls from './CommunityViewControls';
import FadeSection from './FadeSection';
import type { DataProps } from '../types';

export default function AppearanceControls({ allStats, allUsers }: DataProps) {
  const { t } = useTranslation();
  const {
    currentBg,
    setCurrentBg,
    currentAccentColor,
    setCurrentAccentColor,
    cardLanguage,
    cardJaNumberStyle,
  } = useStore();
  const { searchQuery, exactUsername } = useExactUser(allUsers);
  const isCardVisible = useAchievementCardVisible(allStats, allUsers);

  const availableThemes = useMemo(
    () => getAvailableThemes(allStats, exactUsername || searchQuery),
    [allStats, exactUsername, searchQuery],
  );

  useEffect(() => {
    if (availableThemes.length === 0) return;
    if (availableThemes.some((theme) => theme.gif === currentBg)) return;
    setCurrentBg(availableThemes[availableThemes.length - 1].gif);
  }, [availableThemes, currentBg, setCurrentBg]);

  return (
    <FadeSection
      show={isCardVisible}
      as="section"
      className="appearance-controls"
      aria-label={t('appearance.sectionLabel')}
    >
      <ColorRadioGroup
        label={t('appearance.accentColor')}
        colors={accentColors}
        value={currentAccentColor}
        onChange={setCurrentAccentColor}
      />

      <div className="appearance-controls-column">
        {!exactUsername && <CommunityViewControls allStats={allStats} />}

        <div className="customizer-group" role="group" aria-label={t('appearance.backgroundTheme')}>
          <span>{t('appearance.backgroundTheme')}</span>
          <div
            id="bgButtons"
            className="bg-buttons"
            role="radiogroup"
            aria-label={t('appearance.backgroundTheme')}
          >
            {availableThemes.map((theme) => {
              const season = theme.name.split(' ')[0];
              const emoji = seasonEmojis[season] || '';
              const label = formatMarathonUiLabel(theme.name, cardLanguage, cardJaNumberStyle);
              const isSelected = theme.gif === currentBg;

              return (
                <button
                  key={theme.gif}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`bg-btn ${isSelected ? 'active' : ''}`}
                  onClick={() => setCurrentBg(theme.gif)}
                >
                  {emoji} {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </FadeSection>
  );
}
