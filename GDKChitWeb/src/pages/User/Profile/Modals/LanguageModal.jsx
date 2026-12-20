import React, { useState } from 'react';
import Lottie from 'lottie-react';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import { Languages, X, Check } from 'lucide-react';
import languageAnimation from '../../../../animation/language.json';
import './ProfileModals.css';

const LottieComponent = Lottie?.default || Lottie;

const LANGUAGES = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    flag: '🇬🇧',
    description: 'Standard English interface for all Chit Fund services',
    isDefault: true
  },
  {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    flag: '🇮🇳',
    description: 'முழுமையான தமிழ் மொழி இடைமுகம் மற்றும் அறிவிப்புகள்',
    isDefault: false
  }
];

const LanguageModal = ({ isOpen, onClose, onLanguageChanged }) => {
  const { language, changeLanguage, t } = useLanguage();
  const [selectedLang, setSelectedLang] = useState(null);
  const currentLang = selectedLang || language;

  const handleSelect = async (code) => {
    setSelectedLang(code);
    await changeLanguage(code);

    if (onLanguageChanged) {
      onLanguageChanged(code);
    }
  };

  if (!isOpen) return null;


  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet compact" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <Languages size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('Language Preferences')}</h3>
              <p className="pm-subtitle">{t('Choose your preferred portal language')}</p>
            </div>
          </div>
          <button type="button" className="pm-close-btn" onClick={onClose} aria-label={t('Close modal')}>
            <X size={17} />
          </button>
        </div>

        <div className="pm-body">
          <div className="pm-lottie-hero">
            <div className="pm-lottie-box sm">
              <LottieComponent
                animationData={languageAnimation}
                loop
                autoplay
                style={{ width: '100%', height: '100%' }}
              />
            </div>
          </div>

          <p className="pm-desc">
            {t('Select the primary language for your dashboard, chit contracts, notices, and payment receipts.')}
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {LANGUAGES.map((lang) => {
              const isSelected = currentLang === lang.code;
              return (
                <div
                  key={lang.code}
                  onClick={() => handleSelect(lang.code)}
                  className={`pm-option-card${isSelected ? ' selected' : ''}`}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && handleSelect(lang.code)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                    <div
                      style={{
                        fontSize: 22,
                        width: 42,
                        height: 42,
                        borderRadius: 10,
                        background: isSelected ? '#EBF3ED' : '#F4F7F4',
                        border: isSelected ? '1px solid #C8DEC9' : '1px solid #DCE3DC',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      {lang.flag}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 14.5, fontWeight: 700, color: '#0B140E' }}>
                          {t(lang.name)}
                        </span>
                        <span style={{ fontSize: 12.5, color: '#6B7A6E' }}>
                          ({lang.nativeName})
                        </span>
                        {lang.isDefault && (
                          <span className="pm-badge neutral">{t('DEFAULT')}</span>
                        )}
                      </div>
                      <p style={{ margin: '2px 0 0', fontSize: 12, color: '#536457', lineHeight: 1.4 }}>
                        {lang.description}
                      </p>
                    </div>
                  </div>

                  <div className="pm-radio-dot">
                    {isSelected && <Check size={13} strokeWidth={3} />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pm-footer">
          <button type="button" className="pm-btn-primary" onClick={onClose} style={{ width: '100%' }}>
            {t('Apply & Close')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default LanguageModal;
