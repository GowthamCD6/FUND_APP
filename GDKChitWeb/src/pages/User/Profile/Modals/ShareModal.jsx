import React, { useState } from 'react';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import { Share2, X, Copy, Check, MessageCircle, Send } from 'lucide-react';
import './ProfileModals.css';

const ShareModal = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  if (!isOpen) return null;

  const shareUrl = window.location.origin;
  const shareText = t('Start saving with Sri Periyanayagi Amman Chit Fund! Join verified chit groups and grow your investments safely. Check out: {url}', { url: shareUrl });

  const handleCopy = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleWhatsApp = () => {
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
  };

  const handleTelegram = () => {
    window.open(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet compact" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <Share2 size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('Share DK Chit Fund')}</h3>
              <p className="pm-subtitle">{t('Invite family and colleagues to invest together')}</p>
            </div>
          </div>
          <button type="button" className="pm-close-btn" onClick={onClose} aria-label={t('Close modal')}>
            <X size={17} />
          </button>
        </div>

        <div className="pm-body">
          <p className="pm-desc">
            {t('Share the official portal link below so trusted contacts can explore active chit schemes and enroll with a branch invitation code.')}
          </p>

          {/* Copy Link Field */}
          <div
            className="pm-card tinted"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 10px 8px 14px',
            }}
          >
            <input
              type="text"
              readOnly
              value={shareUrl}
              style={{
                flex: 1,
                minWidth: 0,
                background: 'none',
                border: 'none',
                outline: 'none',
                fontSize: 13,
                fontWeight: 600,
                color: '#0B140E',
              }}
            />
            <button
              type="button"
              onClick={handleCopy}
              className={copied ? 'pm-btn-soft' : 'pm-btn-primary'}
              style={{ padding: '7px 13px', fontSize: 12.5, flexShrink: 0 }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? t('Copied') : t('Copy Link')}</span>
            </button>
          </div>

          {/* Quick Social Buttons */}
          <div className="pm-form-row">
            <button
              type="button"
              onClick={handleWhatsApp}
              className="pm-btn-primary"
              style={{ padding: '11px 14px' }}
            >
              <MessageCircle size={16} />
              <span>{t('Share on WhatsApp')}</span>
            </button>

            <button
              type="button"
              onClick={handleTelegram}
              className="pm-btn-soft"
              style={{ padding: '11px 14px' }}
            >
              <Send size={16} />
              <span>{t('Share on Telegram')}</span>
            </button>
          </div>
        </div>

        <div className="pm-footer">
          <button type="button" className="pm-btn-secondary" onClick={onClose} style={{ width: '100%' }}>
            {t('Close')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ShareModal;
