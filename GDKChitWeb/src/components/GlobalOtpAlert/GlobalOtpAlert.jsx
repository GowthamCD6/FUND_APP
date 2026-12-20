import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  Clock,
  X,
  ArrowRight,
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
  const [successNotice, setSuccessNotice] = useState(null);
  const [copied, setCopied] = useState(false);
  const [timeLeft, setTimeLeft] = useState({ minutes: 0, seconds: 0, expired: false, unknown: true });

  const dismissedIdsRef = useRef(new Set());
  const activeOtpRef = useRef(null);
  const successTimerRef = useRef(null);

  useEffect(() => {
    activeOtpRef.current = activeOtp;
  }, [activeOtp]);

  const showSuccessNotification = useCallback((groupName, message) => {
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
    setSuccessNotice({
      groupName: groupName || '',
      message:
        message ||
        t('Admin verified your OTP for {group}. Your chit payment has been marked as PAID.', {
          group: groupName || t('Chit Group'),
        }),
    });
    successTimerRef.current = setTimeout(() => {
      setSuccessNotice(null);
    }, 6000);
  }, [t]);

  useEffect(() => {
    return () => {
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
    };
  }, []);

  // Reset state when user logs out / switches account
  useEffect(() => {
    if (!isUserRole) {
      dismissedIdsRef.current = new Set();
      const resetTimer = setTimeout(() => {
        setActiveOtp(null);
        setSuccessNotice(null);
        setCopied(false);
      }, 0);
      return () => clearTimeout(resetTimer);
    }
  }, [isUserRole, user?.id]);

  const checkPendingOtp = useCallback(async (forceRefresh = false) => {
    if (!isUserRole || !tokenStore.getAccessToken()) return;
    try {
      const res = await makeRequest('/user/otp-requests');
      const data = await safeJson(res);
      if (!data?.success || !Array.isArray(data.data)) return;

      const candidate = data.data.find((otp) => {
        const st = String(otp.status || '').toLowerCase();
        const isActive = st === 'pending' || st === 'viewed';
        const tInfo = getTimeRemaining(otp.expiresAt ?? otp.expires_at);
        if (forceRefresh && tInfo.expired === false && isActive) {
          dismissedIdsRef.current.delete(otp.id);
        }
        return isActive && !tInfo.expired && !dismissedIdsRef.current.has(otp.id);
      });

      if (!candidate) {
        const prevOtp = activeOtpRef.current;
        if (prevOtp && !dismissedIdsRef.current.has(prevOtp.id)) {
          const prevTime = getTimeRemaining(prevOtp.expiresAt);
          if (!prevTime.expired) {
            showSuccessNotification(prevOtp.groupName);
          }
        }
        setActiveOtp(null);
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

      setActiveOtp((prev) => {
        if (!prev || prev.id !== normalized.id) {
          setCopied(false);
        }
        return normalized;
      });
      setTimeLeft(getTimeRemaining(normalized.expiresAt));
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
        setSuccessNotice(null);
        checkPendingOtp(true);
      } else if (detail?.notificationType === 'otp_verified') {
        const prevGroup = detail?.groupName || activeOtpRef.current?.groupName || '';
        setActiveOtp(null);
        showSuccessNotification(prevGroup, detail?.message);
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
  }, [isUserRole, checkPendingOtp, showSuccessNotification]);

  // Live 1s countdown while banner is visible
  useEffect(() => {
    if (!activeOtp?.expiresAt) return;
    const timer = setInterval(() => {
      const next = getTimeRemaining(activeOtp.expiresAt);
      setTimeLeft(next);
      if (next.expired) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [activeOtp?.expiresAt]);

  // Show success toast banner even if there is no active OTP
  if (!isUserRole) return null;

  if (successNotice && !activeOtp) {
    return (
      <div className="goa-banner success" role="status" aria-live="polite">
        <div className="goa-banner-icon success">
          <CheckCircle2 size={20} />
        </div>
        <div className="goa-banner-content">
          <p className="goa-banner-title">
            <span>{t('OTP Verified Successfully')}</span>
          </p>
          <p className="goa-banner-sub">{successNotice.message}</p>
        </div>
        <button
          type="button"
          className="goa-banner-close"
          onClick={() => setSuccessNotice(null)}
          aria-label={t('Dismiss')}
          title={t('Dismiss')}
        >
          <X size={15} />
        </button>
      </div>
    );
  }

  // Hide active OTP banner when already on OTP Requests page or no active OTP
  if (!activeOtp || isOnOtpPage) return null;

  const isExpired = timeLeft.expired;
  const formattedTime = timeLeft.unknown
    ? '10:00'
    : `${String(timeLeft.minutes).padStart(2, '0')}:${String(timeLeft.seconds).padStart(2, '0')}`;

  const handleCopy = async (e) => {
    e.stopPropagation();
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

  const handleOpenOtpModal = (e) => {
    if (e) e.stopPropagation();
    if (activeOtp?.id) {
      makeRequest(`/user/otp-requests/${activeOtp.id}/viewed`, { method: 'POST' }).catch(() => {});
    }
    navigate('/user/profile?modal=otp');
  };

  const handleDismiss = (e) => {
    e.stopPropagation();
    if (activeOtp?.id) {
      dismissedIdsRef.current.add(activeOtp.id);
    }
    setActiveOtp(null);
  };

  return (
    <div className="goa-banner" role="alert" aria-live="assertive">
      <div className="goa-banner-icon">
        <ShieldCheck size={20} />
      </div>

      <div className="goa-banner-content">
        <p className="goa-banner-title">
          <span>{t('OTP Authorization')}</span>
          <span className={`goa-banner-timer ${isExpired ? 'expired' : ''}`}>
            <Clock size={11} />
            {isExpired ? t('Expired') : formattedTime}
          </span>
        </p>
        <p className="goa-banner-sub">
          {t('Admin requested OTP for {group}. Share code to verify payment.', {
            group: activeOtp.groupName,
          })}
        </p>
      </div>

      {!isExpired && activeOtp.otpCode && (
        <div className="goa-banner-otp-pill" aria-label={t('OTP Code')}>
          {activeOtp.otpCode}
        </div>
      )}

      <div className="goa-banner-actions">
        <button
          type="button"
          className={`goa-banner-btn ${copied ? 'copied' : ''}`}
          onClick={handleCopy}
          disabled={isExpired || !activeOtp.otpCode}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          <span>{copied ? t('Copied') : t('Copy')}</span>
        </button>

        <button
          type="button"
          className="goa-banner-link"
          onClick={handleOpenOtpModal}
        >
          <span>{t('Open')}</span>
          <ArrowRight size={13} />
        </button>

        <button
          type="button"
          className="goa-banner-close"
          onClick={handleDismiss}
          aria-label={t('Dismiss OTP alert')}
          title={t('Dismiss')}
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
};

export default GlobalOtpAlert;
