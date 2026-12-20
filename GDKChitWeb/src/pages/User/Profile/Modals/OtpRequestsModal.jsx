import React, { useState, useEffect, useCallback } from 'react';
import { makeRequest, safeJson } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import { KeyRound, X, Check, Copy, RefreshCw, Loader2, Clock, AlertCircle } from 'lucide-react';
import './ProfileModals.css';

const getTimeRemaining = (expiresAt) => {
  if (!expiresAt) return { minutes: 0, seconds: 0, expired: false, unknown: true };
  const expiry = typeof expiresAt === 'number' ? expiresAt : new Date(expiresAt).getTime();
  if (Number.isNaN(expiry)) return { minutes: 0, seconds: 0, expired: false, unknown: true };
  let diff = expiry - Date.now();
  if (diff > 10 * 60 * 1000) diff = 10 * 60 * 1000;
  if (diff <= 0) return { minutes: 0, seconds: 0, expired: true, unknown: false };
  return {
    minutes: Math.floor(diff / 60000),
    seconds: Math.floor((diff % 60000) / 1000),
    expired: false,
    unknown: false,
  };
};

const OtpRequestsModal = ({ isOpen, onClose }) => {
  const { t, language } = useLanguage();
  const [otpList, setOtpList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [, setTick] = useState(0);

  const fetchOtps = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const res = await makeRequest('/user/otp-requests');
      const data = await safeJson(res);
      if (data?.success && Array.isArray(data.data)) {
        setOtpList(data.data);

        // Auto-mark pending OTPs as viewed (matches mobile app)
        for (const otp of data.data) {
          if (otp.status === 'pending' && otp.id) {
            makeRequest(`/user/otp-requests/${otp.id}/viewed`, { method: 'POST' }).catch(() => {});
          }
        }
      } else {
        setOtpList([]);
      }
    } catch (err) {
      setError(err?.message || t('Failed to fetch OTP requests'));
      setOtpList([]);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!isOpen) return;
    const initTimer = setTimeout(() => fetchOtps(true), 0);
    const poll = setInterval(() => fetchOtps(false), 12000);
    const countdown = setInterval(() => setTick((n) => n + 1), 1000);
    const handleRealtime = (event) => {
      if (event?.detail?.notificationType === 'otp_request') {
        fetchOtps(false);
      }
    };
    window.addEventListener('dk-realtime-notification', handleRealtime);
    return () => {
      clearTimeout(initTimer);
      clearInterval(poll);
      clearInterval(countdown);
      window.removeEventListener('dk-realtime-notification', handleRealtime);
    };
  }, [isOpen, fetchOtps]);

  const handleCopy = async (item, code) => {
    if (!code) return;
    navigator.clipboard.writeText(String(code));
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1500);

    if (item.status === 'pending' && item.id) {
      try {
        await makeRequest(`/user/otp-requests/${item.id}/viewed`, { method: 'POST' });
        setOtpList((prev) =>
          prev.map((r) => (r.id === item.id ? { ...r, status: 'viewed' } : r))
        );
      } catch {
        // silent
      }
    }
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
              onClick={() => fetchOtps(true)}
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

          {error && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 8, background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', fontSize: 12.5, marginBottom: 12 }}>
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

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
                const code = item.otpCode || item.otp_code || item.otp || item.code || '';
                const expiresAt = item.expiresAt ?? item.expires_at;
                const createdAt = item.createdAt ?? item.created_at;
                const timeInfo = getTimeRemaining(expiresAt);
                const statusLower = String(item.status || 'pending').toLowerCase();
                const isExpired = timeInfo.expired || statusLower === 'expired';
                const isVerified = ['verified', 'approved', 'success', 'completed', 'used'].includes(statusLower);
                const isActive = !isExpired && !isVerified;
                const title = item.groupName || item.group_name || item.purpose || t('Verification Request');

                return (
                  <div
                    key={item.id}
                    className={isActive ? 'pm-card highlight' : 'pm-card tinted'}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap',
                      opacity: isExpired ? 0.72 : 1,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: 14, color: '#0B140E' }}>
                          {t(title)}
                        </span>
                        <span className={`pm-badge ${isActive || isVerified ? 'success' : 'neutral'}`}>
                          {t((isExpired ? 'expired' : statusLower).toUpperCase())}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: '#6B7A6E', display: 'flex', alignItems: 'center', gap: 8, fontVariantNumeric: 'tabular-nums' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Clock size={13} />
                          {!timeInfo.unknown
                            ? (isExpired
                              ? t('Expired')
                              : `${String(timeInfo.minutes).padStart(2, '0')}:${String(timeInfo.seconds).padStart(2, '0')}`)
                            : (createdAt ? new Date(createdAt).toLocaleTimeString(language === 'ta' ? 'ta-IN' : 'en-IN') : t('Recent'))}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div
                        style={{
                          fontSize: 20,
                          fontWeight: 800,
                          letterSpacing: '2.5px',
                          color: isExpired ? '#9ca3af' : '#1B3322',
                          fontFamily: 'monospace',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {isExpired ? '••••••' : (code || '------')}
                      </div>
                      <button
                        type="button"
                        disabled={isExpired || !code}
                        onClick={() => handleCopy(item, code)}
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
