import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import {
  ArrowLeft, KeyRound, Copy, Check, Clock,
  AlertCircle, RefreshCw, Loader2
} from 'lucide-react';
import './ProfilePages.css';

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

const CountdownBadge = ({ expiresAt, t }) => {
  const [time, setTime] = useState(() => getTimeRemaining(expiresAt));

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(getTimeRemaining(expiresAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  if (time.unknown) return null;
  if (time.expired) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          padding: '3px 8px',
          borderRadius: 12,
          fontSize: 11,
          fontWeight: 700,
          background: '#fef2f2',
          color: '#dc2626',
        }}
      >
        <Clock size={12} />
        {t('Expired')}
      </span>
    );
  }

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '3px 8px',
        borderRadius: 12,
        fontSize: 11,
        fontWeight: 700,
        background: '#fef3c7',
        color: '#b45309',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <Clock size={12} />
      {String(time.minutes).padStart(2, '0')}:{String(time.seconds).padStart(2, '0')}
    </span>
  );
};

const OTPRequests = () => {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const fetchRequests = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const res = await makeRequest('/user/otp-requests');
      const data = await safeJson(res);
      if (data?.success && Array.isArray(data.data)) {
        setRequests(data.data);

        // Auto-mark pending OTPs as viewed (matches mobile app behavior)
        for (const otp of data.data) {
          if (otp.status === 'pending' && otp.id) {
            makeRequest(`/user/otp-requests/${otp.id}/viewed`, { method: 'POST' }).catch(() => {});
          }
        }
      } else {
        setRequests([]);
      }
    } catch (e) {
      setError(e.message || t('Failed to fetch OTP requests'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    const initTimer = setTimeout(() => fetchRequests(true), 0);
    // Auto-refresh every 12 seconds (matches mobile app)
    const interval = setInterval(() => fetchRequests(false), 12000);
    const handleRealtime = (event) => {
      if (event?.detail?.notificationType === 'otp_request') {
        fetchRequests(false);
      }
    };
    window.addEventListener('dk-realtime-notification', handleRealtime);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
      window.removeEventListener('dk-realtime-notification', handleRealtime);
    };
  }, [fetchRequests]);

  const handleCopy = async (req) => {
    const code = req.otpCode || req.otp_code || req.otp || '';
    if (!code) return;
    navigator.clipboard.writeText(String(code));
    setCopiedId(req.id);
    setTimeout(() => setCopiedId(null), 2000);

    if (req.status === 'pending') {
      try {
        await makeRequest(`/user/otp-requests/${req.id}/viewed`, { method: 'POST' });
        setRequests((prev) =>
          prev.map((r) => (r.id === req.id ? { ...r, status: 'viewed' } : r))
        );
      } catch {
        // silent
      }
    }
  };

  return (
    <div className="pp-container">
      <div className="pp-header">
        <button className="pp-back-btn" onClick={() => navigate('/user/profile')}>
          <ArrowLeft size={18} />
        </button>
        <div>
          <h2 className="pp-title">{t('Authorization OTP Requests')}</h2>
          <p className="pp-subtitle">
            {t('Secure verification OTP codes issued for chit actions, auction payouts, and changes.')}
          </p>
        </div>
      </div>

      <div className="pp-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>
            {t('Active & Recent OTPs')}
          </h3>
          <button
            onClick={() => fetchRequests(true)}
            disabled={loading}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--border)',
              background: 'var(--surface2)',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            {t('Refresh')}
          </button>
        </div>

        {error && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              borderRadius: 'var(--radius)',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#dc2626',
              fontSize: 13,
              marginBottom: 14,
            }}
          >
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--muted)' }}>
            <Loader2 size={32} className="spin" style={{ margin: '0 auto 12px' }} />
            <p style={{ margin: 0 }}>{t('Checking for new OTP requests...')}</p>
          </div>
        ) : requests.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--muted)' }}>
            <KeyRound size={48} color="var(--subtle)" style={{ margin: '0 auto 14px' }} />
            <h4 style={{ margin: '0 0 6px', color: 'var(--text)', fontSize: 16 }}>{t('No Pending OTP Requests')}</h4>
            <p style={{ margin: 0, fontSize: 13.5 }}>
              {t('Whenever admin requires your authorization, verification OTPs will appear here instantly.')}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {requests.map((req) => {
              const code = req.otpCode || req.otp_code || req.otp || '';
              const groupName = req.groupName || req.group_name || t('Group #{id}', { id: req.groupId || req.group_id || '' });
              const expiresAt = req.expiresAt ?? req.expires_at;
              const timeInfo = getTimeRemaining(expiresAt);
              const isExpired = timeInfo.expired || req.status === 'expired';
              const isVerified = ['verified', 'approved', 'success', 'completed', 'used'].includes(req.status);

              return (
                <div
                  key={req.id}
                  style={{
                    padding: 18,
                    borderRadius: 'var(--radius)',
                    border: '1px solid var(--border)',
                    background: 'var(--surface2)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                    opacity: isExpired ? 0.72 : 1,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
                        {groupName}
                      </span>
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: 12,
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          background: isVerified
                            ? '#ecfdf5'
                            : isExpired
                            ? '#fef2f2'
                            : req.status === 'viewed'
                            ? '#dbeafe'
                            : '#fef3c7',
                          color: isVerified
                            ? '#15803d'
                            : isExpired
                            ? '#dc2626'
                            : req.status === 'viewed'
                            ? '#1d4ed8'
                            : '#b45309',
                        }}
                      >
                        {t(isExpired ? 'expired' : req.status)}
                      </span>
                      {!isVerified && <CountdownBadge expiresAt={expiresAt} t={t} />}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                      {t('Expires: {time}', {
                        time: expiresAt
                          ? new Date(expiresAt).toLocaleTimeString(language === 'ta' ? 'ta-IN' : 'en-IN')
                          : t('In 10 mins'),
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        padding: '8px 16px',
                        borderRadius: 'var(--radius)',
                        background: 'var(--surface)',
                        border: `1.5px dashed ${isExpired ? '#dc2626' : 'var(--primary)'}`,
                        fontSize: 22,
                        fontWeight: 800,
                        letterSpacing: 4,
                        color: isExpired ? '#9ca3af' : 'var(--primary)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {isExpired ? '••••••' : (code || '------')}
                    </div>

                    <button
                      onClick={() => handleCopy(req)}
                      disabled={isExpired || !code}
                      style={{
                        padding: '10px 14px',
                        borderRadius: 'var(--radius)',
                        border: 'none',
                        background: copiedId === req.id ? '#10b981' : isExpired ? '#9ca3af' : 'var(--primary)',
                        color: '#fff',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: isExpired || !code ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      {copiedId === req.id ? <Check size={16} /> : <Copy size={16} />}
                      {copiedId === req.id ? t('Copied') : t('Copy')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default OTPRequests;
