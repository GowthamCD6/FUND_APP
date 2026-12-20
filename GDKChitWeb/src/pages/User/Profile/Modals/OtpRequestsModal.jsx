import React, { useState, useEffect, useCallback } from 'react';
import Lottie from 'lottie-react';
import {
  KeyRound,
  X,
  Check,
  Copy,
  RefreshCw,
  Loader2,
  Clock,
  AlertCircle,
  Share2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { makeRequest, safeJson } from '../../../../api/apiClient.js';
import { useLanguage } from '../../../../context/LanguageContext.jsx';
import otpAnimation from '../../../../animation/OTP-Verification.json';
import './ProfileModals.css';
import '../Pages/OTPRequests.css';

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

const OtpRequestsModal = ({ isOpen, onClose }) => {
  const { t, language } = useLanguage();
  const [otpList, setOtpList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [toastMsg, setToastMsg] = useState('');
  const [, setTick] = useState(0);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 2400);
  }, []);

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
    try {
      await navigator.clipboard.writeText(String(code));
      setCopiedId(item.id);
      showToast(t('OTP copied to clipboard!'));
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // silent
    }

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

  const handleShare = async (item, code) => {
    if (!code) return;
    const groupName = item.groupName || item.group_name || t('Chit Group');
    const text = `My OTP verification code for ${groupName} is: ${code}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: t('OTP Verification Code'), text });
        return;
      } catch {
        // cancelled or unavailable
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      showToast(t('OTP message copied for sharing!'));
    } catch {
      // silent
    }
  };

  if (!isOpen) return null;

  return (
    <div className="pm-backdrop" onClick={onClose} style={{ zIndex: 99999 }}>
      <div
        className="pm-sheet wide"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 640, background: 'var(--bg, #F4F6F4)' }}
      >
        <div className="pm-header" style={{ background: 'var(--surface, #FFFFFF)' }}>
          <div className="pm-title-group">
            <div
              className="pm-title-icon"
              style={{
                background: 'var(--primary-light, #EBF3ED)',
                color: 'var(--primary, #1B3322)',
                border: '1px solid var(--primary-border, #C8DEC9)',
              }}
            >
              <KeyRound size={18} />
            </div>
            <div>
              <h3 className="pm-title">{t('OTP Requests')}</h3>
              <p className="pm-subtitle">
                {t('Secure verification codes for chit month payments & approvals.')}
              </p>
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

        <div className="pm-body" style={{ padding: '16px 20px 20px', maxHeight: '72vh', overflowY: 'auto' }}>
          {/* Info Banner */}
          <div className="otp-info-banner" style={{ marginBottom: 14 }}>
            <div className="otp-info-icon">
              <ShieldCheck size={19} />
            </div>
            <p className="otp-info-text">
              {t('Admin requested OTP verification for chit payment approval. Share the 6-digit code only when confirming your payment.')}
            </p>
          </div>

          {error && (
            <div className="otp-error-banner">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="otp-loading-box">
              <Loader2 size={28} className="spin" color="#1B3322" style={{ margin: '0 auto 10px' }} />
              <p style={{ margin: 0, fontWeight: 600 }}>{t('Fetching OTP requests...')}</p>
            </div>
          ) : (
            <>
              {/* Lottie Hero */}
              <div className="otp-lottie-hero" style={{ padding: '10px 16px', marginBottom: 14 }}>
                <div className="otp-lottie-box" style={{ width: 130, height: 130 }}>
                  <LottieComponent
                    animationData={otpAnimation}
                    loop
                    autoplay
                    style={{ width: '100%', height: '100%' }}
                  />
                </div>
                {otpList.length === 0 && (
                  <>
                    <h4 className="otp-empty-title" style={{ fontSize: 16 }}>
                      {t('No Active OTP Requests')}
                    </h4>
                    <p className="otp-empty-sub" style={{ fontSize: 12.5 }}>
                      {t('When your admin requests verification for a chit month payment, your 6-digit OTP code will appear here instantly.')}
                    </p>
                  </>
                )}
              </div>

              {otpList.length > 0 && (
                <div className="otp-list" style={{ gap: 14 }}>
                  {otpList.map((item) => {
                    const code = String(item.otpCode || item.otp_code || item.otp || item.code || '').trim();
                    const digits = code.padEnd(6, '-').slice(0, 6).split('');
                    const expiresAt = item.expiresAt ?? item.expires_at;
                    const createdAt = item.createdAt ?? item.created_at;
                    const timeInfo = getTimeRemaining(expiresAt);
                    const statusLower = String(item.status || 'pending').toLowerCase();
                    const isExpired = timeInfo.expired || statusLower === 'expired';
                    const isVerified = ['verified', 'approved', 'success', 'completed', 'used'].includes(statusLower);
                    const groupName =
                      item.groupName ||
                      item.group_name ||
                      item.purpose ||
                      t('Group #{id}', { id: item.groupId || item.group_id || '' });

                    return (
                      <div key={item.id} className={`otp-card ${isExpired ? 'expired' : ''}`}>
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
                            <h4 className="otp-group-name">{t(groupName)}</h4>
                            <span
                              className={`otp-status-pill ${
                                isVerified ? 'verified' : isExpired ? 'expired' : statusLower === 'viewed' ? 'viewed' : ''
                              }`}
                            >
                              {t(isExpired ? 'expired' : statusLower)}
                            </span>
                          </div>

                          {!isVerified && !timeInfo.unknown && (
                            <span className={`otp-timer-pill ${isExpired ? 'expired' : ''}`}>
                              <Clock size={12} />
                              {isExpired
                                ? t('Expired')
                                : `${String(timeInfo.minutes).padStart(2, '0')}:${String(timeInfo.seconds).padStart(2, '0')}`}
                            </span>
                          )}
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
                            className={`otp-btn-copy ${copiedId === item.id ? 'copied' : ''}`}
                            onClick={() => handleCopy(item, code)}
                            disabled={isExpired || !code}
                          >
                            {copiedId === item.id ? <Check size={15} /> : <Copy size={15} />}
                            <span>{copiedId === item.id ? t('Copied') : t('Copy OTP')}</span>
                          </button>

                          <button
                            type="button"
                            className="otp-btn-share"
                            onClick={() => handleShare(item, code)}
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
        </div>

        <div className="pm-footer" style={{ background: 'var(--surface, #FFFFFF)' }}>
          <button type="button" className="pm-btn-secondary" onClick={onClose}>
            {t('Close')}
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="otp-toast" role="status" style={{ zIndex: 100001 }}>
          <CheckCircle2 size={16} color="#4CAF50" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};

export default OtpRequestsModal;
