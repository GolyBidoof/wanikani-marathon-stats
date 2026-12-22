import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getSiteCredits, SITE } from '../constants';

export default function InfoPanel() {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const credits = getSiteCredits(i18n.resolvedLanguage ?? i18n.language);

  return (
    <div className="info-toggle">
      <button
        id="infoBtn"
        type="button"
        className="info-btn"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen(!isOpen)}
      >
        {isOpen ? t('info.hide') : t('info.show')}
      </button>

      {isOpen && (
        <div
          id={panelId}
          className="info-panel"
          role="region"
          aria-labelledby="infoBtn"
          style={{ display: 'block', animation: 'slideDown 0.3s ease' }}
        >
          <div className="info-content">
            <p>{t('info.description', credits)}</p>
            <p>{t('info.contribution')}</p>
            <a
              href={SITE.latestMarathon.threadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="info-link"
            >
              {t('info.forumLink')}
            </a>
            <p className="info-footnote">
              <a
                href={SITE.organizationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="info-link info-link-subtle"
              >
                {t('info.organizationLink')}
              </a>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
