import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Lottie from 'lottie-react';
import {
  ArrowLeft,
  ShieldCheck,
  Copy,
  Check,
  Share2,
  Clock,
  AlertCircle,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { makeRequest, safeJson } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import otpAnimation from '../../../../animation/OTP-Verification.json';
import './ProfilePages.css';
import './OTPRequests.css';

const LottieComponent = Lottie?.default || Lottie;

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
      <span className="otp-timer-pill expired">
        <Clock size={12} />
        {t('Expired')}
      </span>
    );
  }

  return (
    <span className="otp-timer-pill">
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
  const [toastMsg, setToastMsg] = useState('');

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 2400);
  }, []);

  const fetchRequests = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const res = await makeRequest('/user/otp-requests');
      const data = await safeJson(res);
      if (data?.success && Array.isArray(data.data)) {
        setRequests(data.data);

        // Auto-mark pending OTPs as viewed (matches mobile app)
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
    try {
      await navigator.clipboard.writeText(String(code));
      setCopiedId(req.id);
      showToast(t('OTP copied to clipboard!'));
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // silent
    }

    if (req.status === 'pending' && req.id) {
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

  const handleShare = async (req) => {
    const code = req.otpCode || req.otp_code || req.otp || '';
    if (!code) return;
    const groupName = req.groupName || req.group_name || t('Chit Group');
    const text = `My OTP verification code for ${groupName} is: ${code}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: t('OTP Verification Code'), text });
        return;
      } catch {
        // user cancelled or unavailable; fall through to copy
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      showToast(t('OTP message copied for sharing!'));
    } catch {
      // silent
    }
  };

  return (
    <div className="otp-page">
      {/* Header */}
      <div className="otp-header">
        <div className="otp-header-left">
          <button
            type="button"
            className="otp-back-btn"
            onClick={() => navigate('/user/profile')}
            aria-label={t('Back')}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h2 className="otp-title">{t('OTP Requests')}</h2>
            <p className="otp-subtitle">
              {t('Secure verification codes for chit month payments & approvals.')}
            </p>
          </div>
        </div>

        <button
          type="button"
          className="otp-refresh-btn"
          onClick={() => fetchRequests(true)}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          <span>{t('Refresh')}</span>
        </button>
      </div>

      {/* Info Banner */}
      <div className="otp-info-banner">
        <div className="otp-info-icon">
          <ShieldCheck size={20} />
        </div>
        <p className="otp-info-text">
          {t('Admin requested OTP verification for chit payment approval. Share the 6-digit code only when confirming your payment.')}
        </p>
      </div>

      {error && (
        <div className="otp-error-banner">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="otp-loading-box">
          <Loader2 size={32} className="spin" color="#1b3322" style={{ margin: '0 auto 12px' }} />
          <p style={{ margin: 0, fontWeight: 600 }}>{t('Fetching OTP requests...')}</p>
        </div>
      ) : (
        <>
          {/* Mobile-style Lottie Animation Hero */}
          <div className="otp-lottie-hero">
            <div className="otp-lottie-box">
              <LottieComponent
                animationData={otpAnimation}
                loop
                autoplay
                style={{ width: '100%', height: '100%' }}
              />
            </div>
            {requests.length === 0 && (
              <>
                <h3 className="otp-empty-title">{t('No Active OTP Requests')}</h3>
                <p className="otp-empty-sub">
                  {t('When your admin requests verification for a chit month payment, your 6-digit OTP code will appear here instantly.')}
                </p>
              </>
            )}
          </div>

          {requests.length > 0 && (
            <div className="otp-list">
              {requests.map((req) => {
                const code = String(req.otpCode || req.otp_code || req.otp || '').trim();
                const digits = code.padEnd(6, '-').slice(0, 6).split('');
                const groupName = req.groupName || req.group_name || t('Group #{id}', { id: req.groupId || req.group_id || '' });
                const expiresAt = req.expiresAt ?? req.expires_at;
                const createdAt = req.createdAt ?? req.created_at;
                const timeInfo = getTimeRemaining(expiresAt);
                const statusLower = String(req.status || 'pending').toLowerCase();
                const isExpired = timeInfo.expired || statusLower === 'expired';
                const isVerified = ['verified', 'approved', 'success', 'completed', 'used'].includes(statusLower);

                return (
                  <div key={req.id} className={`otp-card ${isExpired ? 'expired' : ''}`}>
                    <div
                      className={`otp-card-strip ${
                        isVerified ? 'verified' : isExpired ? 'expired' : ''
                      }`}
                    />

                    <div className="otp-card-head">
                      <div className="otp-card-title-row">
                        <span
                          className={`otp-status-dot ${
                            isVerified ? 'verified' : isExpired ? 'expired' : ''
                          }`}
                        />
                        <h3 className="otp-group-name">{groupName}</h3>
                        <span
                          className={`otp-status-pill ${
                            isVerified ? 'verified' : isExpired ? 'expired' : statusLower === 'viewed' ? 'viewed' : ''
                          }`}
                        >
                          {t(isExpired ? 'expired' : statusLower)}
                        </span>
                      </div>

                      {!isVerified && <CountdownBadge expiresAt={expiresAt} t={t} />}
                    </div>

                    <div className="otp-code-wrap">
                      <div
                        className={`otp-code-panel ${
                          isVerified ? 'verified' : isExpired ? 'expired' : ''
                        }`}
                      >
                        <div className="otp-code-label-row">
                          <span className="otp-code-label">
                            {isVerified
                              ? t('VERIFIED CODE')
                              : isExpired
                              ? t('EXPIRED CODE')
                              : t('ACTIVE OTP CODE')}
                          </span>
                        </div>

                        <div className="otp-digits-row">
                          {digits.map((digit, i) => (
                            <div
                              key={i}
                              className={`otp-digit-box ${isExpired ? 'expired' : ''}`}
                            >
                              {isExpired ? '•' : digit}
                            </div>
                          ))}
                        </div>

                        {!isExpired && !isVerified && (
                          <p className="otp-code-hint">
                            {t('Tap copy or share below to verify with admin')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="otp-actions-row">
                      <button
                        type="button"
                        className={`otp-btn-copy ${copiedId === req.id ? 'copied' : ''}`}
                        onClick={() => handleCopy(req)}
                        disabled={isExpired || !code}
                      >
                        {copiedId === req.id ? <Check size={15} /> : <Copy size={15} />}
                        <span>{copiedId === req.id ? t('Copied') : t('Copy OTP')}</span>
                      </button>

                      <button
                        type="button"
                        className="otp-btn-share"
                        onClick={() => handleShare(req)}
                        disabled={isExpired || !code}
                      >
                        <Share2 size={15} />
                        <span>{t('Share Code')}</span>
                      </button>
                    </div>

                    <div className="otp-meta-bar">
                      <span className="otp-meta-item">
                        <Clock size={13} />
                        {createdAt
                          ? t('Requested at {time}', {
                              time: new Date(createdAt).toLocaleTimeString(
                                language === 'ta' ? 'ta-IN' : 'en-IN',
                                { hour: '2-digit', minute: '2-digit' }
                              ),
                            })
                          : t('Valid for 10 minutes')}
                      </span>

                      <span
                        className={`otp-meta-item otp-meta-status ${
                          isVerified ? 'verified' : isExpired ? 'expired' : ''
                        }`}
                      >
                        {isVerified ? (
                          <CheckCircle2 size={13} />
                        ) : isExpired ? (
                          <XCircle size={13} />
                        ) : (
                          <ShieldCheck size={13} />
                        )}
                        {isVerified
                          ? t('Verified')
                          : isExpired
                          ? t('Expired')
                          : t('Pending Share')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {toastMsg && (
        <div className="otp-toast" role="status">
          <CheckCircle2 size={16} color="#4caf50" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};

export default OTPRequests;
