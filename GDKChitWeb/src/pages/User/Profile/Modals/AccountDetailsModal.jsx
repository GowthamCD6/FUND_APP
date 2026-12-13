import React, { useState, useEffect } from 'react';
import { makeRequest } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import { User, X, Check, Loader2, AlertCircle } from 'lucide-react';
import './ProfileModals.css';

const TAMIL_NADU_CITIES = [
  'Tiruppur', 'Coimbatore', 'Chennai', 'Madurai', 'Salem', 'Erode',
  'Tiruchirappalli', 'Dindigul', 'Karur', 'Namakkal', 'Pollachi',
  'Tirunelveli', 'Thanjavur', 'Vellore', 'Other'
];

const SOUTH_STATES = [
  'Tamil Nadu', 'Kerala', 'Karnataka', 'Andhra Pradesh', 'Telangana'
];

const AccountDetailsModal = ({ isOpen, onClose, onUpdated }) => {
  const { t } = useLanguage();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    streetAddress: '',
    city: 'Tiruppur',
    state: 'Tamil Nadu'
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const fetchProfile = async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const res = await makeRequest('/auth/profile');
        const data = await res.json();
        if (data.success && data.data) {
          const u = data.data.user || data.data;
          const p = data.data.profile || {};
          setFormData({
            name: p.name || u.name || u.username || '',
            email: p.email || u.email || '',
            phone: u.phone || '',
            dateOfBirth: p.dateOfBirth
              ? (p.dateOfBirth.includes('T') ? new Date(p.dateOfBirth).toLocaleDateString('en-CA') : p.dateOfBirth.split('T')[0])
              : '',
            streetAddress: p.streetAddress || '',
            city: p.city || 'Tiruppur',
            state: p.state || 'Tamil Nadu'
          });
        }
      } catch (err) {
        console.error('Failed to load profile:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setErrorMsg(t('Full name is required'));
      return;
    }
    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await makeRequest('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: formData.name.trim(),
          email: formData.email.trim(),
          dateOfBirth: formData.dateOfBirth,
          streetAddress: formData.streetAddress.trim(),
          city: formData.city,
          state: formData.state
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMsg(t('Account details saved successfully!'));
        if (onUpdated) onUpdated();
        setTimeout(() => {
          setSuccessMsg('');
          onClose();
        }, 1200);
      } else {
        setErrorMsg(data.message || t('Failed to update account details.'));
      }
    } catch {
      setErrorMsg(t('Network error. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <User size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('Account Details')}</h3>
              <p className="pm-subtitle">{t('Update your personal contact & residential profile')}</p>
            </div>
          </div>
          <button type="button" className="pm-close-btn" onClick={onClose} aria-label={t('Close')}>
            <X size={17} />
          </button>
        </div>

        {loading ? (
          <div className="pm-loading">
            <Loader2 size={28} color="#1B3322" className="pm-spin" />
            <p>{t('Loading account profile...')}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="pm-form">
            <div className="pm-body">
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

              <div className="pm-form-row">
                <div className="pm-form-group">
                  <label className="pm-label">{t('Full Name *')}</label>
                  <input
                    type="text"
                    className="pm-input"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="pm-form-group">
                  <label className="pm-label">{t('Registered Phone')}</label>
                  <input
                    type="text"
                    className="pm-input"
                    value={formData.phone}
                    disabled
                  />
                </div>
              </div>

              <div className="pm-form-row">
                <div className="pm-form-group">
                  <label className="pm-label">{t('Email Address')}</label>
                  <input
                    type="email"
                    className="pm-input"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="name@example.com"
                  />
                </div>
                <div className="pm-form-group">
                  <label className="pm-label">{t('Date of Birth')}</label>
                  <input
                    type="date"
                    className="pm-input"
                    value={formData.dateOfBirth}
                    onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                  />
                </div>
              </div>

              <div className="pm-form-group">
                <label className="pm-label">{t('Residential Street Address')}</label>
                <input
                  type="text"
                  className="pm-input"
                  value={formData.streetAddress}
                  onChange={(e) => setFormData({ ...formData, streetAddress: e.target.value })}
                  placeholder={t('Door No, Street Name, Area')}
                />
              </div>

              <div className="pm-form-row">
                <div className="pm-form-group">
                  <label className="pm-label">{t('City / District')}</label>
                  <select
                    className="pm-input"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  >
                    {TAMIL_NADU_CITIES.map((c) => (
                      <option key={c} value={c}>{t(c)}</option>
                    ))}
                  </select>
                </div>
                <div className="pm-form-group">
                  <label className="pm-label">{t('State')}</label>
                  <select
                    className="pm-input"
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  >
                    {SOUTH_STATES.map((s) => (
                      <option key={s} value={s}>{t(s)}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="pm-footer">
              <button type="button" className="pm-btn-secondary" onClick={onClose}>
                {t('Cancel')}
              </button>
              <button type="submit" className="pm-btn-primary" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 size={15} className="pm-spin" />
                    <span>{t('Saving...')}</span>
                  </>
                ) : (
                  <span>{t('Save Changes')}</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default AccountDetailsModal;
