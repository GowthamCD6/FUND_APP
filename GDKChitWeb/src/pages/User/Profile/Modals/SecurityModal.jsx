import React, { useState } from 'react';
import Lottie from 'lottie-react';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import { AlertCircle, X, Check, Shield } from 'lucide-react';
import lockAuthAnimation from '../../../../animation/Lock_Authentication.1.json';
import './ProfileModals.css';

const LottieComponent = Lottie?.default || Lottie;

const SecurityModal = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const [passcodeEnabled, setPasscodeEnabled] = useState(
    localStorage.getItem('webPasscodeEnabled') === 'true'
  );
  const [pinCode, setPinCode] = useState(
    localStorage.getItem('webPasscodePIN') || '1234'
  );
  const [confirmPin, setConfirmPin] = useState(
    localStorage.getItem('webPasscodePIN') || '1234'
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSave = (e) => {
    e.preventDefault();
    if (passcodeEnabled) {
      if (pinCode.length !== 4) {
        setErrorMsg(t('PIN code must be exactly 4 digits.'));
        return;
      }
      if (pinCode !== confirmPin) {
        setErrorMsg(t('PIN codes do not match.'));
        return;
      }
    }
    localStorage.setItem('webPasscodeEnabled', String(passcodeEnabled));
    localStorage.setItem('webPasscodePIN', pinCode);
    setSuccessMsg(t('Security permissions & session PIN updated!'));
    setTimeout(() => {
      setSuccessMsg('');
      onClose();
    }, 1200);
  };

  if (!isOpen) return null;

  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <Shield size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('Security & Permissions')}</h3>
              <p className="pm-subtitle">{t('Protect portal sessions with a 4-digit PIN lock')}</p>
            </div>
          </div>
          <button type="button" className="pm-close-btn" onClick={onClose} aria-label={t('Close')}>
            <X size={17} />
          </button>
        </div>

        <form onSubmit={handleSave} className="pm-form">
          <div className="pm-body">
            <div className="pm-lottie-hero">
              <div className="pm-lottie-box sm">
                <LottieComponent
                  animationData={lockAuthAnimation}
                  loop
                  autoplay
                  style={{ width: '100%', height: '100%' }}
                />
              </div>
            </div>

            <p className="pm-desc">
              {t('Protect your portal session with local 4-digit PIN authentication to prevent unauthorized physical access.')}
            </p>

            {successMsg && (
              <div className="pm-alert-success">
                <Check size={16} />
                <span>{successMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div className="pm-alert-error">
                <AlertCircle size={16} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div
              className="pm-card tinted"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 14
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: '#0B140E' }}>
                  {t('Enable Session PIN Lock')}
                </div>
                <div style={{ fontSize: 12.5, color: '#6B7A6E', marginTop: 2 }}>
                  {t('Requires 4-digit PIN verification on tab wake-up')}
                </div>
              </div>
              <label className="pm-switch" aria-label={t('Enable Session PIN Lock')}>
                <input
                  type="checkbox"
                  checked={passcodeEnabled}
                  onChange={(e) => setPasscodeEnabled(e.target.checked)}
                />
                <span className="pm-switch-track" />
              </label>
            </div>

            {passcodeEnabled && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="pm-form-group">
                  <label className="pm-label">{t('New 4-Digit Passcode PIN')}</label>
                  <input
                    type="password"
                    maxLength={4}
                    className="pm-input"
                    style={{ fontSize: 18, letterSpacing: '8px', textAlign: 'center', fontWeight: 700 }}
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    required
                  />
                </div>

                <div className="pm-form-group">
                  <label className="pm-label">{t('Confirm 4-Digit Passcode PIN')}</label>
                  <input
                    type="password"
                    maxLength={4}
                    className="pm-input"
                    style={{ fontSize: 18, letterSpacing: '8px', textAlign: 'center', fontWeight: 700 }}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    required
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pm-footer">
            <button type="button" className="pm-btn-secondary" onClick={onClose}>
              {t('Cancel')}
            </button>
            <button type="submit" className="pm-btn-primary">
              {t('Save Security Settings')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SecurityModal;
