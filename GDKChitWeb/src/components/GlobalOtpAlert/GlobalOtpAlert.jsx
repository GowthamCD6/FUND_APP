import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldAlert,
  Copy,
  Check,
  Clock,
  X,
  ArrowRight,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { makeRequest, safeJson, tokenStore } from '../../api/apiClient.js';
import './GlobalOtpAlert.css';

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

const GlobalOtpAlert = () => {
  const { user, status, isAdminRole } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  const isUserRole = status === 'authed' && Boolean(user?.id) && !isAdminRole(user?.role);
  const isOnOtpPage = location.pathname.startsWith('/user/profile/otp-requests');

  const [activeOtp, setActiveOtp] = useState(null);
  const [mode, setMode] = useState('hidden'); // 'hidden' | 'modal' | 'banner'
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState({ minutes: 0, seconds: 0, expired: false, unknown: true });

  const dismissedIdsRef = useRef(new Set());
  const seenModalIdsRef = useRef(new Set());
  const isOnOtpPageRef = useRef(isOnOtpPage);

  useEffect(() => {
    isOnOtpPageRef.current = isOnOtpPage;
  }, [isOnOtpPage]);

  // Reset refs when user logs out / switches account
  useEffect(() => {
    if (!isUserRole) {
      dismissedIdsRef.current = new Set();
      seenModalIdsRef.current = new Set();
      const resetTimer = setTimeout(() => {
        setActiveOtp(null);
        setMode('hidden');
        setCopied(false);
      }, 0);
      return () => clearTimeout(resetTimer);
    }
  }, [isUserRole, user?.id]);

  const checkPendingOtp = useCallback(async (forceOpenModal = false) => {
    if (!isUserRole || !tokenStore.getAccessToken()) return;
    try {
      const res = await makeRequest('/user/otp-requests');
      const data = await safeJson(res);
      if (!data?.success || !Array.isArray(data.data)) return;

      const candidate = data.data.find((otp) => {
        const st = String(otp.status || '').toLowerCase();
        const isActive = st === 'pending' || st === 'viewed';
        const tInfo = getTimeRemaining(otp.expiresAt ?? otp.expires_at);
        return isActive && !tInfo.expired && !dismissedIdsRef.current.has(otp.id);
      });

      if (!candidate) {
        setActiveOtp(null);
        setMode('hidden');
        return;
      }

      const normalized = {
        id: candidate.id,
        groupId: candidate.groupId ?? candidate.group_id,
        groupName: candidate.groupName || candidate.group_name || t('Chit Group'),
        otpCode: String(candidate.otpCode || candidate.otp_code || candidate.otp || '').trim(),
        status: candidate.status || 'pending',
        expiresAt: candidate.expiresAt ?? candidate.expires_at,
      };

      setActiveOtp(normalized);
      setTimeLeft(getTimeRemaining(normalized.expiresAt));

      const isNewForModal = !seenModalIdsRef.current.has(normalized.id);
      if (isNewForModal || forceOpenModal) {
        seenModalIdsRef.current.add(normalized.id);
        setCopied(false);
        setMode(isOnOtpPageRef.current && !forceOpenModal ? 'banner' : 'modal');

        if (normalized.status === 'pending' && normalized.id) {
          makeRequest(`/user/otp-requests/${normalized.id}/viewed`, { method: 'POST' }).catch(() => {});
        }
      } else {
        setMode((prev) => (prev === 'hidden' ? 'banner' : prev));
      }
    } catch {
      // Silent catch for background OTP checks
    }
  }, [isUserRole, t]);

  // Initial check, polling every 12s, visibility change, and instant WS event
  useEffect(() => {
    if (!isUserRole) return;

    const initTimer = setTimeout(() => {
      checkPendingOtp(false);
    }, 300);

    const pollInterval = setInterval(() => {
      checkPendingOtp(false);
    }, 12000);

    const handleRealtime = (event) => {
      const detail = event?.detail;
      if (detail?.notificationType === 'otp_request') {
        checkPendingOtp(true);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkPendingOtp(false);
      }
    };

    window.addEventListener('dk-realtime-notification', handleRealtime);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearTimeout(initTimer);
      clearInterval(pollInterval);
      window.removeEventListener('dk-realtime-notification', handleRealtime);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isUserRole, checkPendingOtp]);

  // Live 1s countdown while OTP is active
  useEffect(() => {
    if (!activeOtp?.expiresAt || mode === 'hidden') return;
    const timer = setInterval(() => {
      const next = getTimeRemaining(activeOtp.expiresAt);
      setTimeLeft(next);
      if (next.expired) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeOtp?.expiresAt, mode]);

  const effectiveMode = isOnOtpPage && mode === 'modal' ? 'banner' : mode;

  if (!isUserRole || !activeOtp || effectiveMode === 'hidden') return null;

  const isExpired = timeLeft.expired;
  const digits = (activeOtp.otpCode || '').padEnd(6, '-').slice(0, 6).split('');
  const formattedTime = timeLeft.unknown
    ? t('10:00')
    : `${String(timeLeft.minutes).padStart(2, '0')}:${String(timeLeft.seconds).padStart(2, '0')}`;

  const handleCopy = async () => {
    if (!activeOtp.otpCode || isExpired) return;
    try {
      await navigator.clipboard.writeText(activeOtp.otpCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
    if (activeOtp.id) {
      makeRequest(`/user/otp-requests/${activeOtp.id}/viewed`, { method: 'POST' }).catch(() => {});
    }
  };

  const handleMinimize = () => {
    setMode('banner');
  };

  const handleDismissBanner = (e) => {
    if (e) e.stopPropagation();
    if (activeOtp?.id) {
      dismissedIdsRef.current.add(activeOtp.id);
    }
    setMode('hidden');
    setActiveOtp(null);
  };

  const handleOpenOtpPage = () => {
    setMode('banner');
    navigate('/user/profile/otp-requests');
  };

  if (effectiveMode === 'banner') {
    return (
      <div
        className="goa-banner"
        role="alert"
        onClick={() => setMode('modal')}
      >
        <div className="goa-banner-icon">
          <ShieldAlert size={20} color="#ffffff" />
        </div>

        <div className="goa-banner-content">
          <p className="goa-banner-title">
            <span>{t('OTP Authorization Request')}</span>
            {!isExpired && <span className="goa-banner-timer">{formattedTime}</span>}
          </p>
          <p className="goa-banner-sub">
            {t('Admin requested OTP for {group}. Click to view code.', {
              group: activeOtp.groupName,
            })}
          </p>
        </div>

        <div className="goa-banner-actions">
          <button
            type="button"
            className="goa-banner-pill"
            onClick={(e) => {
              e.stopPropagation();
              setMode('modal');
            }}
          >
            <span>{t('View Code')}</span>
            <ArrowRight size={13} />
          </button>
          <button
            type="button"
            className="goa-banner-close"
            onClick={handleDismissBanner}
            aria-label={t('Dismiss OTP alert')}
            title={t('Dismiss')}
          >
            <X size={15} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="goa-backdrop" onClick={handleMinimize}>
      <div
        className="goa-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="goa-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="goa-modal-topstrip" />
        <div className="goa-modal-body">
          <div className="goa-header">
            <div className="goa-header-left">
              <div className="goa-shield-badge">
                <KeyRound size={22} />
              </div>
              <div>
                <h3 id="goa-dialog-title" className="goa-title">
                  {t('OTP Authorization Required')}
                </h3>
                <p className="goa-subtitle">
                  {t('Admin requested verification for your chit payment')}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="goa-close-btn"
              onClick={handleMinimize}
              aria-label={t('Minimize')}
              title={t('Minimize to top bar')}
            >
              <X size={16} />
            </button>
          </div>

          <div className="goa-meta-row">
            <div>
              <span className="goa-group-label">{t('Chit Group')}</span>
              <span className="goa-group-name">{activeOtp.groupName}</span>
            </div>
            <span className={`goa-timer-chip ${isExpired ? 'expired' : ''}`}>
              <Clock size={13} />
              <span>{isExpired ? t('Expired') : formattedTime}</span>
            </span>
          </div>

          <div className={`goa-code-card ${isExpired ? 'expired' : ''}`}>
            <div className="goa-code-label">
              {isExpired ? t('EXPIRED OTP CODE') : t('ACTIVE 6-DIGIT OTP CODE')}
            </div>
            <div className="goa-digits-row">
              {digits.map((d, idx) => (
                <div key={idx} className="goa-digit-box">
                  {isExpired ? '•' : d}
                </div>
              ))}
            </div>
            {!isExpired && (
              <p className="goa-code-hint">
                {t('Share this code with the admin to mark your chit month as paid.')}
              </p>
            )}
          </div>

          <div className="goa-security-note">
            <ShieldCheck size={16} color="#059669" style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              {t('Only share this OTP if you are making a payment right now. It expires automatically in 10 minutes.')}
            </span>
          </div>

          <div className="goa-actions">
            <button
              type="button"
              className="goa-btn-secondary"
              onClick={handleMinimize}
            >
              {t('Minimize')}
            </button>
            <button
              type="button"
              className={`goa-btn-primary ${copied ? 'copied' : ''}`}
              onClick={handleCopy}
              disabled={isExpired || !activeOtp.otpCode}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              <span>{copied ? t('Copied!') : t('Copy OTP')}</span>
            </button>
          </div>

          <button
            type="button"
            className="goa-footer-link"
            onClick={handleOpenOtpPage}
          >
            <span>{t('Open OTP Requests Page')}</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default GlobalOtpAlert;
