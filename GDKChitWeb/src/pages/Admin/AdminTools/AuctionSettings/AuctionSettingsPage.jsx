import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Gavel, ArrowLeft, Check, Timer, TrendingDown, ShieldAlert,
  Percent, Save, RotateCcw, AlertCircle, Info, Zap, Loader2
} from 'lucide-react';
import { makeRequest, safeJson } from '../../../../api/apiClient';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import './AuctionSettingsPage.css';

const DEFAULT_AUCTION_CONFIG = {
  defaultDurationMinutes: 5,
  defaultDurationSeconds: 300,
  minBidStep: 1000,
  maxDiscountPercent: 30,
  autoExtendOnLastSeconds: true,
  extendMinutes: 1,
  extendSeconds: 60,
  foremanCommissionPercent: 5
};

const AuctionSettingsPage = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [settings, setSettings] = useState(DEFAULT_AUCTION_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    // 1. Initial local cache check for instant render
    const stored = localStorage.getItem('admin_auction_settings');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        const mins = parsed.defaultDurationMinutes || Math.round((parsed.defaultDurationSeconds || 300) / 60);
        const extMins = parsed.extendMinutes || (parsed.extendSeconds ? Math.max(1, Math.round(parsed.extendSeconds / 60)) : 1);
        setSettings({
          ...DEFAULT_AUCTION_CONFIG,
          ...parsed,
          defaultDurationMinutes: mins,
          defaultDurationSeconds: mins * 60,
          extendMinutes: extMins,
          extendSeconds: extMins * 60
        });
      } catch (e) {}
    }

    // 2. Fetch fresh live settings from Database
    const fetchDbSettings = async () => {
      try {
        const res = await makeRequest('/admin/settings/auction');
        const json = await safeJson(res);
        if (json.success && json.data) {
          const dbData = json.data;
          const mins = dbData.defaultDurationMinutes || Math.round((dbData.defaultDurationSeconds || 300) / 60);
          const extMins = dbData.extendMinutes || (dbData.extendSeconds ? Math.max(1, Math.round(dbData.extendSeconds / 60)) : 1);
          const merged = {
            ...DEFAULT_AUCTION_CONFIG,
            ...dbData,
            defaultDurationMinutes: mins,
            defaultDurationSeconds: mins * 60,
            extendMinutes: extMins,
            extendSeconds: extMins * 60
          };
          setSettings(merged);
          localStorage.setItem('admin_auction_settings', JSON.stringify(merged));
        }
      } catch (err) {
        console.warn('Could not fetch auction settings from DB, using cached:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchDbSettings();
  }, []);

  const handleChange = (field, val) => {
    setSettings(prev => ({ ...prev, [field]: val }));
    setIsDirty(true);
  };

  const handleDurationMinutesChange = (mins) => {
    const validMins = Math.max(1, Math.min(60, mins));
    setSettings(prev => ({
      ...prev,
      defaultDurationMinutes: validMins,
      defaultDurationSeconds: validMins * 60
    }));
    setIsDirty(true);
  };

  const handleExtendMinutesChange = (mins) => {
    const validMins = Math.max(1, Math.min(10, mins));
    setSettings(prev => ({
      ...prev,
      extendMinutes: validMins,
      extendSeconds: validMins * 60
    }));
    setIsDirty(true);
  };

  const handleSave = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    const durationMins = settings.defaultDurationMinutes || Math.round(settings.defaultDurationSeconds / 60);
    if (durationMins < 1 || durationMins > 60) {
      alert(t('Auction duration must be between 1 minute and 60 minutes.'));
      return;
    }
    const extMins = settings.extendMinutes || Math.max(1, Math.round((settings.extendSeconds || 60) / 60));
    if (settings.autoExtendOnLastSeconds && (extMins < 1 || extMins > 10)) {
      alert(t('Dynamic clock extension must be between 1 minute and 10 minutes.'));
      return;
    }
    if (settings.minBidStep < 100) {
      alert(t('Minimum bid decrement step cannot be less than ₹100.'));
      return;
    }
    if (settings.foremanCommissionPercent < 1 || settings.foremanCommissionPercent > 10) {
      alert(t('Statutory Foreman Commission must be between 1% and 10%.'));
      return;
    }
    if (settings.maxDiscountPercent < 5 || settings.maxDiscountPercent > 40) {
      alert(t('Maximum permissible discount cap must be between 5% and 40%.'));
      return;
    }

    const payload = {
      ...settings,
      defaultDurationMinutes: durationMins,
      defaultDurationSeconds: durationMins * 60,
      extendMinutes: extMins,
      extendSeconds: extMins * 60
    };

    setSaving(true);
    try {
      // 1. Save to Database
      const res = await makeRequest('/admin/settings/auction', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const data = await safeJson(res);
      if (!data.success) {
        throw new Error(data.message || t('Database save failed'));
      }

      // 2. Update local storage cache
      localStorage.setItem('admin_auction_settings', JSON.stringify(data.data || payload));
      setSavedMsg(true);
      setIsDirty(false);
      setTimeout(() => {
        setSavedMsg(false);
      }, 2500);
    } catch (err) {
      console.error('Failed to save to database:', err);
      // Fallback: save to localStorage if offline/network error
      localStorage.setItem('admin_auction_settings', JSON.stringify(payload));
      alert(t('Saved locally. (Note: Database sync error: {error})', { error: err.message || t('Network error') }));
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (window.confirm(t('Reset auction parameters to factory defaults?'))) {
      setSettings(DEFAULT_AUCTION_CONFIG);
      try {
        await makeRequest('/admin/settings/auction', {
          method: 'POST',
          body: JSON.stringify(DEFAULT_AUCTION_CONFIG)
        });
      } catch (e) {}
      localStorage.setItem('admin_auction_settings', JSON.stringify(DEFAULT_AUCTION_CONFIG));
      setIsDirty(false);
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 2000);
    }
  };

  return (
    <div className="asp-page">
      {/* ── HEADER ── */}
      <div className="asp-header">
        <div className="asp-header-left">
          <button
            type="button"
            className="asp-back-btn"
            onClick={() => navigate('/admin/admintool')}
            title={t('Back to Admin Tools')}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="asp-title">{t('Reverse Auction Engine Configuration')}</h1>
            <p className="asp-subtitle">{t('Set global bidding parameters, time extensions, foreman commission rate, and dividend limits')}</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="asp-reset-btn"
            onClick={handleReset}
          >
            <RotateCcw size={15} />
            <span>{t('Reset Defaults')}</span>
          </button>

          <button
            type="button"
            className="asp-save-btn"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? <Loader2 size={16} className="asp-spin" /> : savedMsg ? <Check size={16} /> : <Save size={16} />}
            <span>{saving ? t('Saving to Database...') : savedMsg ? t('Saved to Database!') : t('Save Configuration')}</span>
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="asp-success-banner">
          <Check size={18} />
          <span>{t('Auction engine parameters updated and synced to database!')}</span>
        </div>
      )}

      {/* ── FORM SECTIONS ── */}
      <form onSubmit={handleSave} className="asp-form-grid">
        {/* Card 1: Bidding & Time Parameters */}
        <div className="asp-card">
          <div className="asp-card-header">
            <div className="asp-icon-badge" style={{ background: '#ebf3ed', color: '#1b3322' }}>
              <Timer size={20} />
            </div>
            <div>
              <h2 className="asp-card-title">{t('Timing & Extension Engine')}</h2>
              <p className="asp-card-desc">{t('Duration and anti-sniping dynamic clock extensions')}</p>
            </div>
          </div>

          <div className="asp-form-body">
            <div className="asp-field">
              <label className="asp-label">
                {t('Default Auction Duration (Minutes)')}
                <span className="asp-hint">{t('{seconds} seconds total', { seconds: (settings.defaultDurationMinutes || 5) * 60 })}</span>
              </label>
              <div className="asp-input-wrapper">
                <input
                  type="number"
                  min="1"
                  max="60"
                  step="1"
                  className="asp-input"
                  value={settings.defaultDurationMinutes || 5}
                  onChange={e => handleDurationMinutesChange(Number(e.target.value))}
                />
                <span className="asp-unit-tag">{t('min')}</span>
              </div>
              <div className="asp-preset-pills">
                {[3, 5, 10, 15, 20, 30].map(mins => (
                  <button
                    key={mins}
                    type="button"
                    className={`asp-pill ${(settings.defaultDurationMinutes || 5) === mins ? 'active' : ''}`}
                    onClick={() => handleDurationMinutesChange(mins)}
                  >
                    {mins === 5 ? t('{mins} mins (Standard)', { mins }) : t('{mins} mins', { mins })}
                  </button>
                ))}
              </div>
            </div>

            <div className="asp-field">
              <label className="asp-checkbox-label">
                <input
                  type="checkbox"
                  checked={settings.autoExtendOnLastSeconds}
                  onChange={e => handleChange('autoExtendOnLastSeconds', e.target.checked)}
                />
                <div>
                  <strong>{t('Enable Dynamic Clock Extension (Anti-Sniping)')}</strong>
                  <p>{t('Extends remaining timer by {mins} min ({secs}s) if a bid is placed in closing minutes', { mins: settings.extendMinutes || 1, secs: (settings.extendMinutes || 1) * 60 })}</p>
                </div>
              </label>
            </div>

            {settings.autoExtendOnLastSeconds && (
              <div className="asp-field">
                <label className="asp-label">
                  {t('Extension Duration (Minutes)')}
                  <span className="asp-hint">{t('+{seconds} seconds per late bid', { seconds: (settings.extendMinutes || 1) * 60 })}</span>
                </label>
                <div className="asp-input-wrapper">
                  <input
                    type="number"
                    min="1"
                    max="10"
                    step="1"
                    className="asp-input"
                    value={settings.extendMinutes || 1}
                    onChange={e => handleExtendMinutesChange(Number(e.target.value))}
                  />
                  <span className="asp-unit-tag">{t('min')}</span>
                </div>
                <div className="asp-preset-pills">
                  {[1, 2, 3, 5].map(mins => (
                    <button
                      key={mins}
                      type="button"
                      className={`asp-pill ${(settings.extendMinutes || 1) === mins ? 'active' : ''}`}
                      onClick={() => handleExtendMinutesChange(mins)}
                    >
                      {mins === 1 ? t('+1 min (Standard)') : t('+{mins} mins', { mins })}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Financial & Commission Rules */}
        <div className="asp-card">
          <div className="asp-card-header">
            <div className="asp-icon-badge" style={{ background: '#f0fdf4', color: '#2e7d32' }}>
              <Percent size={20} />
            </div>
            <div>
              <h2 className="asp-card-title">{t('Financial & Commission Rules')}</h2>
              <p className="asp-card-desc">{t('Statutory Foreman commission and minimum bid decrements')}</p>
            </div>
          </div>

          <div className="asp-form-body">
            {/* Minimum Bid Step */}
            <div className="asp-field">
              <label className="asp-label">
                {t('Minimum Bid Decrement Step (₹)')}
                <span className="asp-hint">{t('Smallest reduction permitted per bid')}</span>
              </label>
              <div className="asp-input-wrapper">
                <input
                  type="number"
                  min="100"
                  step="100"
                  className="asp-input"
                  value={settings.minBidStep}
                  onChange={e => handleChange('minBidStep', Number(e.target.value))}
                />
                <span className="asp-unit-tag">₹</span>
              </div>
              <div className="asp-preset-pills">
                {[500, 1000, 2000, 5000].map(step => (
                  <button
                    key={step}
                    type="button"
                    className={`asp-pill ${settings.minBidStep === step ? 'active' : ''}`}
                    onClick={() => handleChange('minBidStep', step)}
                  >
                    {step === 1000 ? t('₹{amount} (Standard)', { amount: step.toLocaleString('en-IN') }) : `₹${step.toLocaleString('en-IN')}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Foreman Commission */}
            <div className="asp-field">
              <label className="asp-label">
                {t('Statutory Foreman Commission (%)')}
                <span className="asp-hint">{t('Under Chit Funds Act 1982 (Standard: 5%)')}</span>
              </label>
              <div className="asp-input-wrapper">
                <input
                  type="number"
                  min="1"
                  max="10"
                  step="0.5"
                  className="asp-input"
                  value={settings.foremanCommissionPercent}
                  onChange={e => handleChange('foremanCommissionPercent', Number(e.target.value))}
                />
                <span className="asp-unit-tag">%</span>
              </div>
              <div className="asp-preset-pills">
                {[4, 5, 7, 10].map(pct => (
                  <button
                    key={pct}
                    type="button"
                    className={`asp-pill ${settings.foremanCommissionPercent === pct ? 'active' : ''}`}
                    onClick={() => handleChange('foremanCommissionPercent', pct)}
                  >
                    {pct === 5 ? t('{pct}% (Statutory Std)', { pct }) : `${pct}%`}
                  </button>
                ))}
              </div>
            </div>

            {/* Maximum Bid Discount */}
            <div className="asp-field">
              <label className="asp-label">
                {t('Maximum Bid Discount Ceiling (%)')}
                <span className="asp-hint">{t('Maximum allowable discount bid ({percent}%)', { percent: settings.maxDiscountPercent })}</span>
              </label>
              <div className="asp-input-wrapper">
                <input
                  type="number"
                  min="5"
                  max="40"
                  step="1"
                  className="asp-input"
                  value={settings.maxDiscountPercent}
                  onChange={e => handleChange('maxDiscountPercent', Math.max(5, Math.min(40, Number(e.target.value))))}
                />
                <span className="asp-unit-tag">%</span>
              </div>
              <div className="asp-preset-pills">
                {[20, 25, 30, 35, 40].map(pct => (
                  <button
                    key={pct}
                    type="button"
                    className={`asp-pill ${settings.maxDiscountPercent === pct ? 'active' : ''}`}
                    onClick={() => handleChange('maxDiscountPercent', pct)}
                  >
                    {pct === 30 ? t('{pct}% (Standard)', { pct }) : pct === 40 ? t('{pct}% (Statutory Max)', { pct }) : `${pct}%`}
                  </button>
                ))}
              </div>

              {/* Live Calculation Preview */}
              <div className="asp-calc-preview">
                <div className="asp-calc-title">
                  <span>💡 {t('Live Calculation Preview (Example on ₹1,00,000 Scheme)')}</span>
                </div>
                <div className="asp-calc-grid">
                  <div className="asp-calc-item">
                    <span className="asp-calc-label">{t('Max Bid Discount')}</span>
                    <span className="asp-calc-value">₹{Math.round((100000 * (settings.maxDiscountPercent || 30)) / 100).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="asp-calc-item">
                    <span className="asp-calc-label">{t('Min Prize Money')}</span>
                    <span className="asp-calc-value highlight">₹{Math.round(100000 - (100000 * (settings.maxDiscountPercent || 30)) / 100).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="asp-calc-item">
                    <span className="asp-calc-label">{t('Est. Dividend Pool')}</span>
                    <span className="asp-calc-value">₹{Math.round(Math.max(0, (100000 * (settings.maxDiscountPercent || 30)) / 100 - (100000 * (settings.foremanCommissionPercent || 5)) / 100)).toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};

export default AuctionSettingsPage;
