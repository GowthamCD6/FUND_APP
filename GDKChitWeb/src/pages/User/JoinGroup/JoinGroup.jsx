import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Lottie from 'lottie-react';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import joinAnimation from '../../../animation/join a group.json';
import {
  KeyRound, Users, ShieldCheck, CheckCircle2, AlertCircle, ArrowRight,
  Loader2, Info, Layers, Building2, Search, X, Check, Eye, LockKeyhole
} from 'lucide-react';
import './JoinGroup.css';

const formatINR = (amt) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(amt) || 0);

const containsControlCharacters = (value) =>
  Array.from(value).some((character) => {
    const characterCode = character.charCodeAt(0);
    return characterCode <= 0x1f || characterCode === 0x7f;
  });

const JoinGroup = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const groupCodeInputRef = useRef(null);
  const [groupCode, setGroupCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [availableGroups, setAvailableGroups] = useState([]);
  const [userPortfolio, setUserPortfolio] = useState([]);
  const [loadingAvailable, setLoadingAvailable] = useState(true);
  const [directoryError, setDirectoryError] = useState(null);
  const [directoryRetry, setDirectoryRetry] = useState(0);

  // Directory Filter & Search
  const [filterTier, setFilterTier] = useState('all'); // 'all' | '50k' | '100k' | '200k'
  const [searchQuery, setSearchQuery] = useState('');

  // Result / Certificate Modal State
  const [modalState, setModalState] = useState({
    isOpen: false,
    type: 'success', // 'success' | 'error'
    title: '',
    message: '',
    data: null,
    errorType: null,
  });

  // Fetch active/available chit groups & current user portfolio
  useEffect(() => {
    const controller = new AbortController();

    const fetchAllData = async () => {
      setLoadingAvailable(true);
      try {
        const [groupsRes, portfolioRes] = await Promise.all([
          makeRequest('/user/groups', { signal: controller.signal }),
          makeRequest('/user/portfolio', { signal: controller.signal }),
        ]);
        if (!groupsRes.ok || !portfolioRes.ok) {
          throw new Error('Unable to verify group directory');
        }

        const [gData, pData] = await Promise.all([
          safeJson(groupsRes),
          safeJson(portfolioRes),
        ]);
        if (
          gData?.success !== true ||
          !Array.isArray(gData.data) ||
          pData?.success !== true ||
          !Array.isArray(pData.data)
        ) {
          throw new Error('Group directory response was invalid');
        }

        if (!controller.signal.aborted) {
          setAvailableGroups(
            gData.data.filter(
              (group) => !['completed', 'closed', 'inactive', 'cancelled', 'canceled'].includes(
                String(group.status || '').toLowerCase()
              )
            )
          );
          setUserPortfolio(pData.data);
          setDirectoryError(null);
        }
      } catch {
        if (!controller.signal.aborted) {
          setAvailableGroups([]);
          setUserPortfolio([]);
          setDirectoryError('Unable to load verified group information. Please retry.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingAvailable(false);
        }
      }
    };

    fetchAllData();

    return () => controller.abort();
  }, [directoryRetry]);

  // Set of enrolled group IDs for quick membership detection
  const enrolledGroupIds = useMemo(() => {
    const set = new Set();
    userPortfolio.forEach((p) => {
      if (p.id) set.add(String(p.id));
      if (p.groupId) set.add(String(p.groupId).replace('GRP-', ''));
    });
    return set;
  }, [userPortfolio]);

  // Filtered available groups
  const filteredGroups = useMemo(() => {
    return availableGroups.filter((grp) => {
      const amount = Number(grp.group_amount || grp.groupAmount || grp.total_amount || 0);

      if (filterTier === '50k' && amount > 60000) return false;
      if (filterTier === '100k' && (amount < 60000 || amount > 150000)) return false;
      if (filterTier === '200k' && amount < 150000) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const name = (grp.group_name || grp.name || '').toLowerCase();
        const amtStr = String(amount);
        return name.includes(q) || amtStr.includes(q);
      }

      return true;
    });
  }, [availableGroups, filterTier, searchQuery]);

  const handleJoin = async () => {
    const code = groupCode.trim().toUpperCase();
    if (!code || code.length > 380 || containsControlCharacters(code)) {
      setModalState({
        isOpen: true,
        type: 'error',
        title: t('Group Code Required'),
        message: t('Please enter a valid scheme access code issued by your administrator.'),
        errorType: 'MISSING_CODE',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await makeRequest('/user/groups/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupCode: code }),
      });
      const result = await safeJson(res);

      if (
        res.ok &&
        result?.success === true &&
        result.data &&
        typeof result.data === 'object' &&
        !Array.isArray(result.data)
      ) {
        setModalState({
          isOpen: true,
          type: 'success',
          title: t('Scheme Enrollment Confirmed'),
          message: result.message || t('You have successfully joined the chit fund group.'),
          data: result.data,
          errorType: null,
        });
        setGroupCode('');
      } else {
        const errorTitle =
          result?.errorType === 'GROUP_FULL'
            ? t('Group at Full Capacity')
            : result?.errorType === 'ALREADY_MEMBER'
            ? t('Already an Active Member')
            : result?.errorType === 'GROUP_COMPLETED'
            ? t('Scheme Already Concluded')
            : result?.errorType === 'INVALID_CODE'
            ? t('Invalid Scheme Code')
            : t('Enrollment Unsuccessful');

        setModalState({
          isOpen: true,
          type: 'error',
          title: errorTitle,
          message: result?.message || t('Could not join scheme with provided authorization code.'),
          errorType: result?.errorType || null,
        });
      }
    } catch {
      setModalState({
        isOpen: true,
        type: 'error',
        title: t('Network Communication Error'),
        message: t('Unable to securely verify the invitation code. Please try again.'),
        errorType: 'NETWORK_ERROR',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleModalClose = (redirectToPassbook = false) => {
    const wasSuccess = modalState.type === 'success';
    setModalState({ ...modalState, isOpen: false });
    if (redirectToPassbook || wasSuccess) {
      navigate('/user/group-card');
    }
  };

  return (
    <div className="jg-container">
      {/* ══════════════════════════════════════════════════════════
          MAIN 2-COLUMN ENROLLMENT WORKSPACE
         ══════════════════════════════════════════════════════════ */}
      <div className="jg-main-grid">
        {/* LEFT COLUMN: Interactive Code Verification Portal */}
        <div className="jg-portal-card">
          <div className="jg-portal-header">
            <div className="jg-portal-emblem">
              <LockKeyhole size={22} />
            </div>
            <div>
              <span className="jg-portal-kicker">{t('Authorized Enrollment')}</span>
              <h2 className="jg-portal-title">{t('Enter Scheme Access Code')}</h2>
              <p className="jg-portal-desc">
                {t('Verify your official administrative group code to activate your digital chit passbook.')}
              </p>
            </div>
          </div>

          <div className="jg-hero-visual">
            <div className="jg-hero-lottie">
              {React.createElement(Lottie.default || Lottie, {
                animationData: joinAnimation,
                loop: true,
                style: { width: '100%', height: '100%', margin: '0 auto' },
              })}
            </div>
          </div>

          <form
            className="jg-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleJoin();
            }}
          >
            <div className="jg-input-group">
              <div className="jg-label-row">
                <label className="jg-input-label" htmlFor="groupCodeInput">
                  {t('Official Chit Group Code')}
                </label>
                {groupCode && (
                  <span className="jg-char-badge">{groupCode.length} {t('chars')}</span>
                )}
              </div>

              <div className="jg-input-wrap">
                <KeyRound size={17} className="jg-input-icon" />
                <input
                  id="groupCodeInput"
                  ref={groupCodeInputRef}
                  type="text"
                  className="jg-input"
                  placeholder={t('e.g. DK50K or GRP1')}
                  value={groupCode}
                  onChange={(e) => setGroupCode(e.target.value.toUpperCase())}
                  maxLength={380}
                  disabled={loading}
                  autoComplete="off"
                  spellCheck="false"
                />
                {groupCode && (
                  <button
                    type="button"
                    className="jg-clear-btn"
                    onClick={() => setGroupCode('')}
                    title={t('Clear Code')}
                    aria-label={t('Clear code')}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="jg-btn-submit"
              disabled={loading || !groupCode.trim()}
            >
              {loading ? (
                <>
                  <Loader2 size={17} className="jg-spin" />
                  <span>{t('Verifying Code & Provisioning Passbook...')}</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={17} />
                  <span>{t('Verify Code & Join Scheme')}</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>

          <div className="jg-info-banner">
            <Info size={16} className="jg-info-icon" />
            <div className="jg-info-text">
              <strong>{t('Need an exclusive group code?')}</strong> {t('Group invitation codes are authorized by Sri Periyanayagi Amman Chit Funds upon member identity verification. Contact your branch administrator for assistance.')}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Scheme Directory & Instant Auto-Enroll */}
        <div className="jg-directory-card">
          <div className="jg-directory-header">
            <div>
              <div className="jg-dir-pretitle">{t('Live Central Ledger')}</div>
              <h2 className="jg-directory-title">
                <Layers size={18} className="jg-dir-title-icon" />
                {t('Active Chit Schemes')}
              </h2>
            </div>
            <span className="jg-directory-count-badge">
              {t('{count} Enrolling Plans', { count: availableGroups.length })}
            </span>
          </div>

          {/* Directory Filter Pills & Search */}
          <div className="jg-directory-toolbar">
            <div className="jg-dir-filter-pills" role="tablist" aria-label={t('Filter schemes by pool tier')}>
              <button
                type="button"
                role="tab"
                aria-selected={filterTier === 'all'}
                className={`jg-dir-pill ${filterTier === 'all' ? 'active' : ''}`}
                onClick={() => setFilterTier('all')}
              >
                {t('All Schemes')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTier === '50k'}
                className={`jg-dir-pill ${filterTier === '50k' ? 'active' : ''}`}
                onClick={() => setFilterTier('50k')}
              >
                {t('₹50K Plans')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTier === '100k'}
                className={`jg-dir-pill ${filterTier === '100k' ? 'active' : ''}`}
                onClick={() => setFilterTier('100k')}
              >
                {t('₹1 Lakh Plans')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTier === '200k'}
                className={`jg-dir-pill ${filterTier === '200k' ? 'active' : ''}`}
                onClick={() => setFilterTier('200k')}
              >
                {t('₹2 Lakh+')}
              </button>
            </div>

            <div className="jg-dir-search">
              <Search size={14} className="jg-dir-search-icon" />
              <input
                type="text"
                placeholder={t('Search scheme name or amount...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="jg-dir-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('Clear scheme search')}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Scheme Cards List */}
          {loadingAvailable ? (
            <div className="jg-skeleton-list">
              {[1, 2].map((n) => (
                <div key={n} className="jg-scheme-skeleton">
                  <div className="jg-sk-row">
                    <div className="jg-sk-block title" />
                    <div className="jg-sk-block pill" />
                  </div>
                  <div className="jg-sk-block metrics" />
                  <div className="jg-sk-block bar" />
                </div>
              ))}
            </div>
          ) : directoryError ? (
            <div className="jg-empty-directory" role="alert">
              <div className="jg-empty-icon-wrap">
                <AlertCircle size={24} />
              </div>
              <h4>{t('Group information unavailable')}</h4>
              <p>{t(directoryError)}</p>
              <button
                type="button"
                className="jg-btn-submit"
                onClick={() => {
                  setDirectoryError(null);
                  setDirectoryRetry((attempt) => attempt + 1);
                }}
              >
                {t('Retry')}
              </button>
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="jg-empty-directory">
              <div className="jg-empty-icon-wrap">
                <Users size={24} />
              </div>
              <h4>{t('No matching chit schemes found')}</h4>
              <p>
                {searchQuery || filterTier !== 'all'
                  ? t('Try clearing your search query or filter tier above.')
                  : t('Enter your exclusive administrative code on the left to enroll.')}
              </p>
            </div>
          ) : (
            <div className="jg-schemes-list">
              {filteredGroups.map((grp) => {
                const pool = Number(grp.group_amount || grp.groupAmount || grp.total_amount || 50000);
                const duration = Number(grp.duration || grp.total_months || grp.totalMonths || 20);
                const monthly = Number(grp.monthly_amount || grp.monthlyAmount) || Math.round(pool / duration);
                const totalMembers = Number(grp.total_members ?? grp.totalMembers ?? 20);
                const currentMembers = Number(grp.current_members ?? grp.currentMembers ?? 0);
                const remainingSlots = Math.max(0, totalMembers - currentMembers);
                const percentFull = totalMembers > 0
                  ? Math.min(100, Math.round((currentMembers / totalMembers) * 100))
                  : 0;
                const isMember = enrolledGroupIds.has(String(grp.id));
                const isFull = totalMembers > 0 && remainingSlots === 0;

                return (
                  <div key={grp.id} className={`jg-scheme-card ${isMember ? 'enrolled' : ''}`}>
                    {/* Card Top */}
                    <div className="jg-scheme-head">
                      <div className="jg-scheme-identity">
                        <div className="jg-scheme-icon">
                          <Building2 size={17} />
                        </div>
                        <div>
                          <h3 className="jg-scheme-name">
                            {grp.group_name || grp.name}
                          </h3>
                          <span className="jg-scheme-id-tag">
                            {t('Group ID')}: <strong>#{grp.id}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="jg-scheme-status-wrap">
                        {isMember ? (
                          <span className="jg-badge-status enrolled">
                            <CheckCircle2 size={12} />
                            {t('Already Enrolled')}
                          </span>
                        ) : isFull ? (
                          <span className="jg-badge-status full">
                            {t('Group Full')}
                          </span>
                        ) : (
                          <span className="jg-badge-status open">
                            <span className="jg-micro-pulse" />
                            {t('{count} Slots Open', { count: remainingSlots })}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 4-Metric Executive Grid */}
                    <div className="jg-scheme-metrics-grid">
                      <div className="jg-metric-box">
                        <span className="jg-metric-label">{t('Scheme Target')}</span>
                        <strong className="jg-metric-value">{formatINR(pool)}</strong>
                      </div>
                      <div className="jg-metric-box">
                        <span className="jg-metric-label">{t('Monthly Share')}</span>
                        <strong className="jg-metric-value">{formatINR(monthly)}{t('/mo')}</strong>
                      </div>
                      <div className="jg-metric-box">
                        <span className="jg-metric-label">{t('Tenure Duration')}</span>
                        <strong className="jg-metric-value">{duration} {t('Months')}</strong>
                      </div>
                      <div className="jg-metric-box">
                        <span className="jg-metric-label">{t('Member Capacity')}</span>
                        <strong className="jg-metric-value text-emerald">
                          {currentMembers} / {totalMembers} {t('Slots')}
                        </strong>
                      </div>
                    </div>

                    {/* Occupancy Progress Bar */}
                    <div className="jg-scheme-progress-section">
                      <div className="jg-progress-meta">
                        <span>{t('Enrollment Capacity')}</span>
                        <strong>{t('{pct}% Filled', { pct: percentFull })}</strong>
                      </div>
                      <div className="jg-progress-track">
                        <div
                          className={`jg-progress-bar ${isMember ? 'enrolled' : percentFull > 85 ? 'near-full' : ''}`}
                          style={{ width: `${percentFull}%` }}
                        />
                      </div>
                    </div>

                    {/* Card Action Footer */}
                    <div className="jg-scheme-footer">
                      {isMember ? (
                        <button
                          type="button"
                          className="jg-btn-action enrolled"
                          onClick={() => navigate('/user/group-card')}
                        >
                          <Eye size={14} />
                          <span>{t('View Scheme Passbook')}</span>
                        </button>
                      ) : isFull ? (
                        <button
                          type="button"
                          className="jg-btn-action full"
                          disabled
                        >
                          <span>{t('Full • Waitlist Only')}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="jg-btn-action join"
                          onClick={() => groupCodeInputRef.current?.focus()}
                          disabled={loading}
                        >
                          <span>{t('Enter Invitation Code')}</span>
                          <ArrowRight size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════
          CONFIRMATION / CERTIFICATE MODAL
         ══════════════════════════════════════════════════════════ */}
      {modalState.isOpen && (
        <div className="jg-modal-overlay" onClick={() => handleModalClose(false)}>
          <div className="jg-modal-box" onClick={(e) => e.stopPropagation()}>
            {/* Modal Icon Seal */}
            <div className={`jg-modal-seal ${modalState.type}`}>
              {modalState.type === 'success' ? (
                <CheckCircle2 size={36} />
              ) : (
                <AlertCircle size={36} />
              )}
            </div>

            <div className="jg-modal-org-label">{t('PERIYANAYAGI AMMAN CHIT FUNDS')}</div>
            <h3 className="jg-modal-title">{modalState.title}</h3>
            <p className="jg-modal-desc">{modalState.message}</p>

            {/* Official Confirmation Certificate Box */}
            {modalState.type === 'success' && modalState.data && (
              <div className="jg-modal-certificate">
                <div className="jg-cert-badge">
                  <ShieldCheck size={14} />
                  <span>{t('OFFICIAL ENROLLMENT CERTIFICATE')}</span>
                </div>

                <div className="jg-cert-grid">
                  {modalState.data.groupName && (
                    <div className="jg-cert-row">
                      <span>{t('Chit Scheme')}</span>
                      <strong>{modalState.data.groupName}</strong>
                    </div>
                  )}
                  {modalState.data.groupAmount && (
                    <div className="jg-cert-row">
                      <span>{t('Scheme Target')}</span>
                      <strong className="text-emerald">
                        {formatINR(modalState.data.groupAmount)}
                      </strong>
                    </div>
                  )}
                  {modalState.data.duration && (
                    <div className="jg-cert-row">
                      <span>{t('Duration')}</span>
                      <strong>{modalState.data.duration} {t('Months')}</strong>
                    </div>
                  )}
                  {modalState.data.totalMembers && (
                    <div className="jg-cert-row">
                      <span>{t('Allocated Slot')}</span>
                      <strong>{t('Slot #{cur} of {total}', { cur: modalState.data.currentMembers || 1, total: modalState.data.totalMembers })}</strong>
                    </div>
                  )}
                </div>

                <div className="jg-cert-footer">
                  <Check size={13} />
                  <span>{t('Digital Passbook Ledger issued to your account')}</span>
                </div>
              </div>
            )}

            {/* Modal Action Buttons */}
            <div className="jg-modal-actions">
              {modalState.type === 'success' ? (
                <>
                  <button
                    type="button"
                    className="jg-modal-btn primary"
                    onClick={() => handleModalClose(true)}
                  >
                    <Eye size={16} />
                    <span>{t('Open My Digital Passbook')}</span>
                  </button>
                  <button
                    type="button"
                    className="jg-modal-btn secondary"
                    onClick={() => handleModalClose(false)}
                  >
                    {t('Close & Stay Here')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="jg-modal-btn error"
                  onClick={() => handleModalClose(false)}
                >
                  {t('Close & Try Again')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default JoinGroup;
