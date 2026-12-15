import React, { useState, useEffect } from 'react';
import { makeRequest, safeJson } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import {
  Sliders,
  X,
  Check,
  Loader2,
  AlertCircle,
  Building2,
  ShieldCheck,
  Percent,
  Calendar
} from 'lucide-react';
import './AdminModals.css';

const AdminPlatformConfigModal = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const [form, setForm] = useState({
    companyName: 'DK Chit Funds',
    tagline: 'Trusted Community Chit & Reverse Auction Platform',
    receiptPrefix: 'DK-RCP',
    defaultDueDay: 15,
    latePenaltyPercent: 2,
    allowPartialPayments: true,
    enableLiveBetting: true,
    enableRandomDraw: true,
    enableUserSelfJoin: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const loadConfig = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await makeRequest('/admin/settings/platform');
        const data = await safeJson(res);
        if (data.success && data.data) {
          setForm(prev => ({ ...prev, ...data.data }));
        }
      } catch (e) {
        setErrorMsg(t('Failed to load platform settings.'));
      } finally {
        setLoading(false);
      }
    };
    loadConfig();
  }, [isOpen, t]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await makeRequest('/admin/settings/platform', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      const data = await safeJson(res);
      if (res.ok && data.success) {
        setSuccessMsg(t('Platform customization saved successfully!'));
        setTimeout(() => {
          setSuccessMsg('');
          onClose();
        }, 1200);
      } else {
        setErrorMsg(data.message || t('Failed to save settings.'));
      }
    } catch (err) {
      setErrorMsg(t('Network error while saving settings.'));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="adm-modal-backdrop" onClick={onClose}>
      <div className="adm-modal-card" style={{ maxWidth: 600 }} onClick={e => e.stopPropagation()}>
        <div className="adm-modal-header">
          <div className="adm-modal-title-group">
            <div className="adm-modal-icon-badge" style={{ background: '#ecfdf5', color: '#059669' }}>
              <Sliders size={20} />
            </div>
            <div>
              <h2 className="adm-modal-title">{t('Platform Governance & Customization')}</h2>
              <p className="adm-modal-subtitle">{t('Admin privilege controls for branding, billing cycles & feature toggles')}</p>
            </div>
          </div>
          <button className="adm-modal-close-btn" onClick={onClose} aria-label={t('Close modal')}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div className="adm-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: 32, color: '#64748b' }}>
                <Loader2 size={24} className="spin-anim" />
              </div>
            ) : (
              <>
                {errorMsg && (
                  <div className="adm-alert adm-alert-error">
                    <AlertCircle size={15} /> {errorMsg}
                  </div>
                )}
                {successMsg && (
                  <div className="adm-alert adm-alert-success">
                    <Check size={15} /> {successMsg}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label className="adm-form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Building2 size={13} /> {t('Organization Name')}
                    </label>
                    <input
                      type="text"
                      className="adm-form-input"
                      value={form.companyName}
                      onChange={e => setForm(prev => ({ ...prev, companyName: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="adm-form-label">{t('Receipt Number Prefix')}</label>
                    <input
                      type="text"
                      className="adm-form-input"
                      value={form.receiptPrefix}
                      onChange={e => setForm(prev => ({ ...prev, receiptPrefix: e.target.value }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="adm-form-label">{t('Portal Tagline')}</label>
                  <input
                    type="text"
                    className="adm-form-input"
                    value={form.tagline}
                    onChange={e => setForm(prev => ({ ...prev, tagline: e.target.value }))}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label className="adm-form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Calendar size={13} /> {t('Default Monthly Due Day')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      className="adm-form-input"
                      value={form.defaultDueDay}
                      onChange={e => setForm(prev => ({ ...prev, defaultDueDay: Number(e.target.value) }))}
                    />
                  </div>
                  <div>
                    <label className="adm-form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Percent size={13} /> {t('Late Penalty Rate (%)')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={25}
                      step="0.5"
                      className="adm-form-input"
                      value={form.latePenaltyPercent}
                      onChange={e => setForm(prev => ({ ...prev, latePenaltyPercent: Number(e.target.value) }))}
                    />
                  </div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ShieldCheck size={14} color="#059669" /> {t('Feature Permissions & Toggles')}
                  </div>
                  {[
                    { key: 'allowPartialPayments', label: t('Allow custom / partial installment collections in Reports & Defaulters') },
                    { key: 'enableLiveBetting', label: t('Enable Live Reverse Betting Auctions') },
                    { key: 'enableRandomDraw', label: t('Enable Live Random Draw & Admin Privilege Mode') },
                    { key: 'enableUserSelfJoin', label: t('Allow subscribers to browse & join open Chit Groups') },
                  ].map(item => (
                    <label key={item.key} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#1e293b', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(form[item.key])}
                        onChange={e => setForm(prev => ({ ...prev, [item.key]: e.target.checked }))}
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="adm-modal-footer">
            <button type="button" className="adm-btn-secondary" onClick={onClose} disabled={saving}>
              {t('Cancel')}
            </button>
            <button type="submit" className="adm-btn-primary" disabled={saving || loading}>
              {saving ? <Loader2 size={15} className="spin-anim" /> : <Check size={15} />}
              <span>{saving ? t('Saving...') : t('Save Configuration')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AdminPlatformConfigModal;
