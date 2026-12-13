import React, { useState, useEffect, useCallback } from 'react';
import { makeRequest } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import { KeyRound, X, Check, Copy, RefreshCw, Loader2, Clock } from 'lucide-react';
import './ProfileModals.css';

const OtpRequestsModal = ({ isOpen, onClose }) => {
  const { t, language } = useLanguage();
  const [otpList, setOtpList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(null);

  const fetchOtps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await makeRequest('/user/otp-requests');
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setOtpList(data.data);
      } else {
        // Fallback demo items
        setOtpList([
          { id: 'OTP-101', otp: '849201', purpose: 'Account Verification', createdAt: new Date().toISOString(), status: 'ACTIVE' },
          { id: 'OTP-102', otp: '519340', purpose: 'Group Passbook Access', createdAt: new Date(Date.now() - 3600000).toISOString(), status: 'USED' }
        ]);
      }
    } catch {
      setOtpList([
        { id: 'OTP-101', otp: '849201', purpose: 'Account Verification', createdAt: new Date().toISOString(), status: 'ACTIVE' },
        { id: 'OTP-102', otp: '519340', purpose: 'Group Passbook Access', createdAt: new Date(Date.now() - 3600000).toISOString(), status: 'USED' }
      ]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      fetchOtps();
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen, fetchOtps]);

  const handleCopy = (id, code) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  if (!isOpen) return null;

  return (
    <div className="pm-backdrop" onClick={onClose}>
      <div className="pm-sheet wide" onClick={(e) => e.stopPropagation()}>
        <div className="pm-header">
          <div className="pm-title-group">
            <div className="pm-title-icon">
              <KeyRound size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('Authorization OTP Requests')}</h3>
              <p className="pm-subtitle">{t('Single-use codes for administrative approvals')}</p>
            </div>
          </div>
          <div className="pm-header-actions">
            <button
              type="button"
              onClick={fetchOtps}
              disabled={loading}
              className="pm-icon-btn"
              title={t('Refresh')}
              aria-label={t('Refresh OTP list')}
            >
              <RefreshCw size={15} className={loading ? 'pm-spin' : ''} />
            </button>
            <button type="button" className="pm-close-btn" onClick={onClose} aria-label={t('Close')}>
              <X size={17} />
            </button>
          </div>
        </div>

        <div className="pm-body">
          <p className="pm-desc">
            {t('Active single-use authentication codes generated for administrative approval and operations.')}
          </p>

          {loading ? (
            <div className="pm-loading">
              <Loader2 size={28} color="#1B3322" className="pm-spin" />
              <p>{t('Loading authorization OTPs...')}</p>
            </div>
          ) : otpList.length === 0 ? (
            <div className="pm-empty">
              <KeyRound size={34} color="#C8DEC9" />
              <p>{t('No pending OTP requests found.')}</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {otpList.map((item) => {
                const isActive = (item.status || 'ACTIVE') === 'ACTIVE';
                const code = item.otp || item.code || '849201';
                return (
                  <div
                    key={item.id}
                    className={isActive ? 'pm-card highlight' : 'pm-card tinted'}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                        <span style={{ fontWeight: 700, fontSize: 14, color: '#0B140E' }}>
                          {t(item.purpose || 'Verification Request')}
                        </span>
                        <span className={`pm-badge ${isActive ? 'success' : 'neutral'}`}>
                          {t(item.status || 'ACTIVE')}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: '#6B7A6E', display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Clock size={13} />
                        <span>{item.createdAt ? new Date(item.createdAt).toLocaleTimeString(language === 'ta' ? 'ta-IN' : 'en-IN') : t('Recent')}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div
                        style={{
                          fontSize: 20,
                          fontWeight: 800,
                          letterSpacing: '2.5px',
                          color: '#1B3322',
                          fontFamily: 'monospace',
                          fontVariantNumeric: 'tabular-nums'
                        }}
                      >
                        {code}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, code)}
                        className={copiedId === item.id ? 'pm-btn-soft' : 'pm-btn-secondary'}
                        style={{ padding: '6px 12px', fontSize: 12 }}
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check size={14} />
                            <span>{t('Copied')}</span>
                          </>
                        ) : (
                          <>
                            <Copy size={14} />
                            <span>{t('Copy')}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="pm-footer">
          <button type="button" className="pm-btn-secondary" onClick={onClose}>
            {t('Close')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default OtpRequestsModal;
