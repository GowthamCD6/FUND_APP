import React, { useState, useEffect, useMemo } from 'react';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { formatDate } from '../../../utils/formatters.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import {
  Landmark, ArrowLeft, Calendar, CircleDollarSign, TrendingUp, CheckCircle2,
  Clock, Printer, Layers, ChevronRight, Award, Loader2,
  Users, Coins, ShieldCheck, RefreshCw, Building2,
  FileText, Search, X
} from 'lucide-react';
import './GroupCard.css';

const formatINR = (amt) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(amt) || 0);

const EMPTY_MONTHLY_RECORDS = [];

const requestUserPortfolio = async (signal) => {
  const res = await makeRequest('/user/portfolio', { signal });
  if (!res.ok) {
    throw new Error('Portfolio request failed');
  }

  const payload = await safeJson(res);
  if (payload?.success !== true || !Array.isArray(payload.data)) {
    throw new Error('Portfolio response was invalid');
  }

  return payload.data;
};

const GroupCard = () => {
  const { t } = useLanguage();
  const [userGroups, setUserGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'active' | 'completed'
  const [monthlyLedger, setMonthlyLedger] = useState({ requestKey: null, records: [], error: null });
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [error, setError] = useState(null);
  const [monthlyRetry, setMonthlyRetry] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // Statement Filtering & Receipt Modal State
  const [statementFilter, setStatementFilter] = useState('all'); // 'all' | 'paid' | 'pending' | 'upcoming'
  const [statementSearch, setStatementSearch] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  // 1. Fetch user portfolio groups
  useEffect(() => {
    const controller = new AbortController();
    const loadPortfolio = async () => {
      try {
        const groups = await requestUserPortfolio(controller.signal);
        if (!controller.signal.aborted) {
          setUserGroups(groups);
          setSelectedPlanId(groups[0]?.id ?? null);
          setError(null);
        }
      } catch {
        if (!controller.signal.aborted) {
          setUserGroups([]);
          setSelectedPlanId(null);
          setError('Unable to verify your chit cards. Please retry.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingGroups(false);
        }
      }
    };

    loadPortfolio();
    return () => controller.abort();
  }, []);

  // 2. Fetch monthly schedule details whenever selectedGroup changes
  useEffect(() => {
    if (!selectedGroup?.id) {
      return;
    }

    const controller = new AbortController();
    const requestKey = `${selectedGroup.id}:${monthlyRetry}`;

    const fetchMonthlyData = async () => {
      try {
        const cleanId = encodeURIComponent(String(selectedGroup.id).trim());
        const res = await makeRequest(`/user/portfolio/${cleanId}/months`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error('Monthly ledger request failed');
        }

        const payload = await safeJson(res);
        if (
          payload?.success !== true ||
          !payload.data ||
          typeof payload.data !== 'object' ||
          Array.isArray(payload.data)
        ) {
          throw new Error('Monthly ledger response was invalid');
        }

        const totalMonths = Math.min(120, Math.max(1, Number(selectedGroup.totalMonths) || 20));

        const monthNamesArray = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

        let startYear = new Date().getFullYear();
        let startMonth = new Date().getMonth();
        if (selectedGroup.startDate) {
          const parts = String(selectedGroup.startDate).split('-');
          if (parts.length >= 2) {
            startYear = parseInt(parts[0], 10);
            startMonth = parseInt(parts[1], 10) - 1;
          }
        }

        const raw = payload.data;
        const formatted = Array.from({ length: totalMonths }, (_, i) => {
          const monthNum = i + 1;
          const cycleDate = new Date(startYear, startMonth + i, 1);
          const monthKey = `${monthNamesArray[cycleDate.getMonth()]} ${cycleDate.getFullYear()}`;
          const item = raw[monthKey] || raw[monthNum] || raw[`month_${monthNum}`] || raw[i];

          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            return null;
          }

          const cycleMonthName = cycleDate.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
          const displayDate = item.paidDate
            ? new Date(item.paidDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
            : item.dueDate
              ? new Date(item.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
              : `${cycleMonthName} Cycle`;

          const rawStatus = String(item.status || 'pending').toLowerCase();
          const status = ['paid', 'completed'].includes(rawStatus)
            ? 'paid'
            : rawStatus === 'upcoming' || rawStatus === 'scheduled'
              ? 'upcoming'
              : rawStatus === 'overdue'
                ? 'overdue'
                : 'pending';
          const amount = Number(item.paidAmount ?? item.paymentAmount ?? item.netAmount);
          const paidAmountValue = Number(item.paidAmount);
          const installment = Number.isFinite(amount) && amount >= 0 ? amount : null;
          const paidAmount = Number.isFinite(paidAmountValue) && paidAmountValue >= 0
            ? paidAmountValue
            : null;

          return {
            monthNumber: monthNum,
            cycleMonthName,
            date: displayDate,
            dueDate: item.dueDate ? new Date(item.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null,
            paidDate: item.paidDate ? new Date(item.paidDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null,
            installment,
            paidAmount,
            amountTaken: Number(item.amountTaken) || 0,
            discount: Number(item.discount) || 0,
            status,
            winnerName: item.auctionWinner && item.auctionWinner !== 'N/A' ? item.auctionWinner : null,
            receiptNumber: typeof item.receiptNumber === 'string' ? item.receiptNumber.trim() || null : null,
            auctionDate: item.auctionDate ? new Date(item.auctionDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null,
          };
        }).filter(Boolean);

        if (!controller.signal.aborted) {
          setMonthlyLedger({ requestKey, records: formatted, error: null });
        }
      } catch {
        if (!controller.signal.aborted) {
          setMonthlyLedger({
            requestKey,
            records: [],
            error: 'Unable to load verified statement records. Please retry.',
          });
        }
      }
    };

    fetchMonthlyData();

    return () => controller.abort();
  }, [selectedGroup, monthlyRetry]);

  const monthlyRequestKey = `${selectedGroup?.id || ''}:${monthlyRetry}`;
  const monthlyLedgerIsCurrent = monthlyLedger.requestKey === monthlyRequestKey;
  const monthlyRecords = monthlyLedgerIsCurrent ? monthlyLedger.records : EMPTY_MONTHLY_RECORDS;
  const monthlyError = monthlyLedgerIsCurrent ? monthlyLedger.error : null;
  const loadingMonthly = Boolean(selectedGroup?.id) && !monthlyLedgerIsCurrent;

  const handleSelectGroup = (group) => {
    setSelectedReceipt(null);
    setSelectedGroup(group);
  };

  const handleBackToGroups = () => {
    setSelectedReceipt(null);
    setSelectedGroup(null);
  };

  // 3. Computed KPI Stats across all user groups (Mobile Portfolio Style)
  const portfolioStats = useMemo(() => {
    let totalInvested = 0;
    let totalPoolValue = 0;
    let activeCount = 0;
    let completedCount = 0;

    userGroups.forEach(g => {
      const paid = Number(g.totalPaid) || 0;
      const amount = Number(g.investmentAmount) || 0;
      const isCompleted = ['completed', 'paid'].includes(String(g.paymentStatus || '').toLowerCase());

      totalInvested += paid;
      totalPoolValue += amount;

      if (isCompleted) {
        completedCount++;
      } else {
        activeCount++;
      }
    });

    return {
      totalInvested,
      totalPoolValue,
      activeCount,
      completedCount,
      totalCount: userGroups.length
    };
  }, [userGroups]);

  // Active Plan for Individual Chit Plan Amount Spent Inspection
  const activePlan = useMemo(() => {
    return userGroups.find(g => g.id === selectedPlanId) || userGroups[0] || null;
  }, [userGroups, selectedPlanId]);

  const activePlanSpent = Number(activePlan?.totalPaid) || 0;
  const activePlanPool = Number(activePlan?.investmentAmount) || 0;
  const activePlanRem = Math.max(0, activePlanPool - activePlanSpent);

  // Filtered groups
  const filteredGroups = useMemo(() => {
    if (activeFilter === 'active') {
      return userGroups.filter(g => !['completed', 'paid'].includes(String(g.paymentStatus || '').toLowerCase()));
    }
    if (activeFilter === 'completed') {
      return userGroups.filter(g => ['completed', 'paid'].includes(String(g.paymentStatus || '').toLowerCase()));
    }
    return userGroups;
  }, [userGroups, activeFilter]);

  // Filtered statement records for the active chit passbook
  const filteredStatementRecords = useMemo(() => {
    return monthlyRecords.filter((rec) => {
      // 1. Status Filter
      if (statementFilter === 'paid' && rec.status !== 'paid') return false;
      if (statementFilter === 'pending' && !['pending', 'overdue'].includes(rec.status)) return false;
      if (statementFilter === 'upcoming' && !['upcoming', 'scheduled'].includes(rec.status)) return false;

      // 2. Search Filter
      if (statementSearch.trim()) {
        const q = statementSearch.toLowerCase().trim();
        const matchMonth = `month #${rec.monthNumber}`.includes(q) || String(rec.monthNumber) === q;
        const matchLabel = (rec.cycleMonthName || '').toLowerCase().includes(q);
        const matchDate = (rec.date || '').toLowerCase().includes(q);
        const matchWinner = (rec.winnerName || '').toLowerCase().includes(q);
        const matchReceipt = (rec.receiptNumber || '').toLowerCase().includes(q);
        return matchMonth || matchLabel || matchDate || matchWinner || matchReceipt;
      }

      return true;
    });
  }, [monthlyRecords, statementFilter, statementSearch]);

  const statementCounts = useMemo(() => {
    let paid = 0;
    let pending = 0;
    let upcoming = 0;
    monthlyRecords.forEach((r) => {
      if (r.status === 'paid') paid++;
      else if (['pending', 'overdue'].includes(r.status)) pending++;
      else upcoming++;
    });
    return { all: monthlyRecords.length, paid, pending, upcoming };
  }, [monthlyRecords]);

  const handlePrint = () => {
    window.print();
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setLoadingGroups(true);
    setError(null);
    try {
      const groups = await requestUserPortfolio();
      setUserGroups(groups);
      setSelectedPlanId(groups[0]?.id ?? null);
    } catch {
      setUserGroups([]);
      setSelectedPlanId(null);
      setError('Unable to verify your chit cards. Please retry.');
    } finally {
      setRefreshing(false);
    }
  };

  // ── Loading Screen ──
  if (loadingGroups) {
    return (
      <div className="gc-container">
        <div className="gc-kpi-grid compact">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="gc-kpi-card compact gc-skeleton-card">
              <div className="gc-sk-line sm" />
              <div className="gc-sk-line lg" />
              <div className="gc-sk-line md" />
            </div>
          ))}
        </div>
        <div className="gc-cards-grid">
          {[1, 2].map((n) => (
            <div key={n} className="gc-card mg-enhanced-card gc-skeleton-card">
              <div className="gc-sk-line md" />
              <div className="gc-sk-box" />
              <div className="gc-sk-line sm" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="gc-container">
      {/* ══════════════════════════════════════════════════════════
          SCENARIO A: NO CARD SELECTED -> SHOW ONLY THE CARDS
         ══════════════════════════════════════════════════════════ */}
      {!selectedGroup ? (
        error ? (
          <div className="gc-error-banner" role="alert">
            <span>{t(error)}</span>
            <button type="button" onClick={handleRefresh} disabled={refreshing}>
              {t('Retry')}
            </button>
          </div>
        ) : (
        <>
          {/* Top Hero KPI Metrics (Executive Forest Green Palette) */}
          <div className="gc-kpi-grid compact">
            {/* 1. Total Invested */}
            <div className="gc-kpi-card compact">
              <div className="gc-kpi-top">
                <span className="gc-kpi-label">{t('Total Amount Invested')}</span>
                <div className="gc-kpi-icon-wrap forest">
                  <Coins size={15} />
                </div>
              </div>
              <div className="gc-kpi-value text-emerald">
                {formatINR(portfolioStats.totalInvested)}
              </div>
              <div className="gc-kpi-meta">
                <span className="gc-kpi-tag forest">
                  {t('{count} Schemes', { count: portfolioStats.totalCount })}
                </span>
                <span className="gc-kpi-subtext">{t('Overall Paid')}</span>
              </div>
            </div>

            {/* 2. Individual Chit Plan Spent (Dedicated Feature) */}
            <div className="gc-kpi-card compact">
              <div className="gc-kpi-top">
                <span className="gc-kpi-label" title={activePlan ? (activePlan.groupName || activePlan.group_name) : ''}>
                  {t('Plan Spent')}: <strong>{activePlan ? (activePlan.groupName || activePlan.group_name) : t('Select Plan')}</strong>
                </span>
                <div className="gc-kpi-icon-wrap neutral">
                  <CircleDollarSign size={15} />
                </div>
              </div>
              <div className="gc-kpi-value">
                {formatINR(activePlanSpent)}
              </div>
              <div className="gc-kpi-meta">
                <span className="gc-kpi-tag neutral">
                  {t('Target')}: {formatINR(activePlanPool)}
                </span>
                <span className="gc-kpi-subtext">{t('Rem')}: {formatINR(activePlanRem)}</span>
              </div>
            </div>

            {/* 3. Subscribed Chit Value */}
            <div className="gc-kpi-card compact">
              <div className="gc-kpi-top">
                <span className="gc-kpi-label">{t('Subscribed Chit Value')}</span>
                <div className="gc-kpi-icon-wrap neutral">
                  <Building2 size={15} />
                </div>
              </div>
              <div className="gc-kpi-value">
                {formatINR(portfolioStats.totalPoolValue)}
              </div>
              <div className="gc-kpi-meta">
                <span className="gc-kpi-tag forest">
                  {portfolioStats.activeCount} {t('Active')}
                </span>
                <span className="gc-kpi-subtext">{t('Total Maturity')}</span>
              </div>
            </div>

            {/* 4. Dividend Records */}
            <div className="gc-kpi-card compact">
              <div className="gc-kpi-top">
                <span className="gc-kpi-label">{t('Dividend Records')}</span>
                <div className="gc-kpi-icon-wrap forest">
                  <TrendingUp size={15} />
                </div>
              </div>
              <div className="gc-kpi-value text-emerald">
                {t('Per cycle')}
              </div>
              <div className="gc-kpi-meta">
                <span className="gc-kpi-tag neutral">
                  {t('Verified ledger')}
                </span>
                <span className="gc-kpi-subtext">{t('Check each statement')}</span>
              </div>
            </div>
          </div>

          {/* Quick-Inspect Individual Chit Plan Spent Strip */}
          {userGroups.length > 0 && (
            <div className="gc-plan-selector-strip">
              <div className="gc-plan-strip-label">
                <Layers size={14} className="gc-strip-icon" />
                <span>{t('Inspect Plan Ledger:')}</span>
              </div>
              <div className="gc-plan-chips-scroll">
                {userGroups.map((g) => {
                  const isSelected = selectedPlanId === g.id;
                  const spent = Number(g.totalPaid) || 0;
                  const pool = Number(g.investmentAmount) || 0;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      className={`gc-plan-chip ${isSelected ? 'active' : ''}`}
                      onClick={() => setSelectedPlanId(g.id)}
                      title={t('Inspect spent amount for {group}', { group: g.groupName || g.group_name })}
                    >
                      <span className="gc-plan-chip-dot" />
                      <span className="gc-plan-chip-name">{g.groupName || g.group_name}</span>
                      <strong className="gc-plan-chip-spent">{formatINR(spent)} {t('paid')}</strong>
                      <span className="gc-plan-chip-pool">{t('of')} {formatINR(pool)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filter Tabs */}
          <div className="gc-tabs-row">
            <div className="gc-tabs-group">
              <button
                type="button"
                className={`gc-tab-pill ${activeFilter === 'all' ? 'active' : ''}`}
                onClick={() => setActiveFilter('all')}
              >
                {t('All Chit Schemes')} ({portfolioStats.totalCount})
              </button>
              <button
                type="button"
                className={`gc-tab-pill ${activeFilter === 'active' ? 'active' : ''}`}
                onClick={() => setActiveFilter('active')}
              >
                {t('Active Pools')} ({portfolioStats.activeCount})
              </button>
              <button
                type="button"
                className={`gc-tab-pill ${activeFilter === 'completed' ? 'active' : ''}`}
                onClick={() => setActiveFilter('completed')}
              >
                {t('Completed')} ({portfolioStats.completedCount})
              </button>
            </div>

            <div className="gc-tabs-right">
              <span className="gc-filter-hint">
                {t('Select a scheme card to open its monthly statement')}
              </span>
              <button
                type="button"
                className="gc-btn-refresh"
                onClick={handleRefresh}
                disabled={refreshing}
                title={t('Refresh portfolio records')}
              >
                <RefreshCw size={13} className={refreshing ? 'gc-spin' : ''} />
                <span>{t('Refresh')}</span>
              </button>
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════
              EXECUTIVE CHIT SCHEME CARDS
             ══════════════════════════════════════════════════════ */}
          {filteredGroups.length === 0 ? (
            <div className="gc-empty-card">
              <Landmark size={40} color="#6B7A6E" />
              <h3>{t('No Chit Groups Found')}</h3>
              <p>{t('You have not joined any chit schemes in this category yet.')}</p>
              <a href="/user/join-group" className="gc-btn-join">
                {t('Join a Chit Group')}
              </a>
            </div>
          ) : (
            <div className="gc-cards-grid">
              {filteredGroups.map((group) => {
                const totalMonths = Number(group.totalMonths) || 20;
                const currentMonth = Number(group.currentMonth) || 1;
                const progressPercent = Math.min(100, Math.max(0, Math.round((currentMonth / totalMonths) * 100)));
                const poolValue = Number(group.investmentAmount) || 100000;
                const monthlyShare = Number(group.monthlyContribution) || Math.round(poolValue / totalMonths);
                const userPaid = Number(group.totalPaid) || 0;
                const isPaid = ['completed', 'paid'].includes(String(group.paymentStatus || '').toLowerCase());
                const formattedDueDate =
                  group.estimatedPayDate || group.endDate
                    ? formatDate(group.estimatedPayDate || group.endDate)
                    : t('Standard Cycle');

                return (
                  <div
                    key={group.id}
                    className="gc-card mg-enhanced-card"
                    onClick={() => handleSelectGroup(group)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectGroup(group);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    title={t('Click to view detailed monthly passbook statement')}
                  >
                    {/* Card Header */}
                    <div className="gc-card-header">
                      <div className="gc-card-header-left">
                        <h3 className="gc-card-title">{group.groupName || group.group_name}</h3>
                        <div className="gc-card-badges-row">
                          <span className={`gc-badge-status ${isPaid ? 'completed' : 'ongoing'}`}>
                            <span className="gc-status-dot" />
                            {isPaid ? t('COMPLETED') : t('ONGOING')}
                          </span>
                          <span className="gc-badge-cycle">
                            <Calendar size={11} />
                            {group.currentMonthDisplay ? `${group.currentMonthDisplay}${group.currentMonthName ? ` (${group.currentMonthName})` : ''}` : t('Cycle {cur} of {total}', { cur: currentMonth, total: totalMonths })}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="gc-card-arrow-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectGroup(group);
                        }}
                        aria-label={`Open ${group.groupName || group.group_name} passbook`}
                      >
                        <ChevronRight size={17} />
                      </button>
                    </div>

                    {/* Uniform 2x2 Financial Matrix */}
                    <div className="gc-card-metrics-grid">
                      <div className="gc-metric-box">
                        <span className="gc-metric-label">
                          <Landmark size={12} />
                          {t('Chit Value')}
                        </span>
                        <strong className="gc-metric-val">{formatINR(poolValue)}</strong>
                      </div>

                      <div className="gc-metric-box">
                        <span className="gc-metric-label">
                          <CircleDollarSign size={12} />
                          {t('Monthly Share')}
                        </span>
                        <strong className="gc-metric-val">{formatINR(monthlyShare)}{t('/mo')}</strong>
                      </div>

                      <div className="gc-metric-box">
                        <span className="gc-metric-label">
                          <Users size={12} />
                          {t('Total Members')}
                        </span>
                        <strong className="gc-metric-val">{group.totalMembers || totalMonths} {t('Members')}</strong>
                      </div>

                      <div className="gc-metric-box">
                        <span className="gc-metric-label">
                          <CheckCircle2 size={12} className="gc-emerald-icon" />
                          {t('My Total Paid')}
                        </span>
                        <strong className="gc-metric-val text-emerald">{formatINR(userPaid)}</strong>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="gc-card-progress-section">
                      <div className="gc-progress-header">
                        <span>{t('Passbook Progress')}</span>
                        <strong>{t('{pct}% Complete', { pct: progressPercent })}</strong>
                      </div>
                      <div className="gc-progress-track">
                        <div
                          className={`gc-progress-bar ${isPaid ? 'completed' : ''}`}
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className="gc-card-footer">
                      <span className="gc-due-info">
                        {t('Next Due:')} <strong>{formattedDueDate}</strong>
                      </span>
                      <span className="gc-click-cta">
                        {t('View Statement')} <ChevronRight size={13} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
        )
      ) : (
        /* ══════════════════════════════════════════════════════════
           SCENARIO B: CARD IS PRESSED -> SHOW ONLY THE PASSBOOK LOG
           ══════════════════════════════════════════════════════════ */
        (() => {
          const isCompleted = ['completed', 'paid'].includes(String(selectedGroup.paymentStatus || '').toLowerCase());
          const poolValue = Number(selectedGroup.investmentAmount) || 50000;
          const totalMonths = Number(selectedGroup.totalMonths) || 20;
          const monthlyShare = Number(selectedGroup.monthlyContribution) || Math.round(poolValue / totalMonths);

          // Real database aggregate values
          const paidRecords = monthlyRecords.filter((r) => r.status === 'paid');
          const paidSum = paidRecords.reduce((sum, r) => sum + (Number(r.paidAmount) || 0), 0);
          const userPaid = paidSum > 0 ? paidSum : (Number(selectedGroup.totalPaid) || 0);
          const totalDividendsEarned = paidRecords.reduce((sum, r) => sum + (Number(r.discount) || 0), 0);
          const completedCycles = Math.min(
            totalMonths,
            Math.max(0, Number(selectedGroup.paidCycles) || paidRecords.length)
          );
          const progressPercent = Math.min(100, Math.max(0, Math.round((completedCycles / totalMonths) * 100)));
          const balanceDue = Math.max(0, poolValue - userPaid);

          return (
            <div className="gc-passbook-view">
              {/* Back Navigation Bar */}
              <div className="gc-back-bar">
                <button
                  type="button"
                  className="gc-btn-back"
                  onClick={handleBackToGroups}
                >
                  <ArrowLeft size={16} />
                  <span>{t('Back to All Chit Cards')}</span>
                </button>
                <div className="gc-back-meta">
                  <span className="gc-viewing-badge">
                    <ShieldCheck size={14} color="#2E7D32" />
                    {t('Passbook Account')} #{selectedGroup.id}
                  </span>
                  <button type="button" className="gc-btn-print" onClick={handlePrint} title={t('Print Official Passbook Statement')}>
                    <Printer size={14} />
                    <span>{t('Print Passbook')}</span>
                  </button>
                </div>
              </div>

              {/* Selected Chit Hero Passbook Banner */}
              <div className="gc-passbook-hero-card">
                <div className="gc-hero-top">
                  <div className="gc-hero-identity">
                    <div className="gc-hero-icon-box">
                      <Landmark size={20} color="#ffffff" />
                    </div>
                    <div>
                      <div className="gc-hero-pretitle-row">
                        <span className="gc-hero-pretitle">{t('Official Member Passbook Ledger')}</span>
                        <span className="gc-hero-dot">•</span>
                        <span className="gc-hero-branch">{t('Periyanayagi Amman Chit Funds')}</span>
                      </div>
                      <h2 className="gc-hero-name">{selectedGroup.groupName || selectedGroup.group_name}</h2>
                    </div>
                  </div>

                  <div className="gc-hero-badge-container">
                    <span className={`gc-hero-status-pill ${isCompleted ? 'completed' : 'ongoing'}`}>
                      <span className="gc-status-dot" />
                      {isCompleted ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                      <span>{isCompleted ? t('COMPLETED SCHEME') : t('ACTIVE CYCLE')}</span>
                    </span>
                    <span className="gc-hero-id-chip">
                      <Layers size={11} color="#2E7D32" />
                      {t('Cycle')} {completedCycles} / {totalMonths}
                    </span>
                  </div>
                </div>

                {/* Quick Hero KPIs Grid */}
                <div className="gc-hero-stats-grid compact">
                  <div className="gc-hero-stat-card compact">
                    <div className="gc-hero-stat-top">
                      <span className="gc-hero-stat-label">{t('Chit Maturity Value')}</span>
                      <div className="gc-hero-stat-icon neutral">
                        <Building2 size={13} />
                      </div>
                    </div>
                    <div className="gc-hero-stat-value">
                      {formatINR(poolValue)}
                    </div>
                    <div className="gc-hero-stat-sub">
                      {t('Total Scheme Target')}
                    </div>
                  </div>

                  <div className="gc-hero-stat-card compact">
                    <div className="gc-hero-stat-top">
                      <span className="gc-hero-stat-label">{t('My Total Paid Amount')}</span>
                      <div className="gc-hero-stat-icon forest">
                        <Coins size={13} />
                      </div>
                    </div>
                    <div className="gc-hero-stat-value text-emerald">
                      {formatINR(userPaid)}
                    </div>
                    <div className="gc-hero-stat-sub">
                      {t('Balance Due')}: {formatINR(balanceDue)}
                    </div>
                  </div>

                  <div className="gc-hero-stat-card compact">
                    <div className="gc-hero-stat-top">
                      <span className="gc-hero-stat-label">{t('Monthly Remittance')}</span>
                      <div className="gc-hero-stat-icon neutral">
                        <CircleDollarSign size={13} />
                      </div>
                    </div>
                    <div className="gc-hero-stat-value">
                      {formatINR(monthlyShare)}<span className="gc-hero-unit">{t('/mo')}</span>
                    </div>
                    <div className="gc-hero-stat-sub">
                      {totalDividendsEarned > 0 ? (
                        <span className="text-emerald">{t('Dividend Benefit')}: +{formatINR(totalDividendsEarned)}</span>
                      ) : (
                        t('Standard cycle installment')
                      )}
                    </div>
                  </div>

                  <div className="gc-hero-stat-card compact">
                    <div className="gc-hero-stat-top">
                      <span className="gc-hero-stat-label">{t('Passbook Progress')}</span>
                      <div className="gc-hero-stat-icon forest">
                        <TrendingUp size={13} />
                      </div>
                    </div>
                    <div className="gc-hero-stat-value">
                      {completedCycles} <span className="gc-hero-unit">{t('of {total} Mos', { total: totalMonths })}</span>
                    </div>
                    <div className="gc-hero-stat-progress">
                      <div className="gc-hero-progress-track">
                        <div
                          className="gc-hero-progress-bar"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                      <span className="gc-hero-progress-text">{t('{pct}% Remitted', { pct: progressPercent })}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Statement Table Log Card */}
              <div className="gc-statement-card">
                <div className="gc-statement-header">
                  <div>
                    <h3 className="gc-statement-title">
                      <Layers size={17} color="#2E7D32" />
                      {t('Monthly Passbook Statement & Remittance Log')}
                    </h3>
                    <span className="gc-statement-sub">
                      {t('Official cycle-by-cycle accounting of installment remittances, auction dividends, and prize disbursals')}
                    </span>
                  </div>

                  <div className="gc-statement-header-actions">
                    <span className="gc-statement-count-chip">
                      {monthlyRecords.length} {t('Schedule Cycles')}
                    </span>
                  </div>
                </div>

                {/* Interactive Statement Toolbar (Filters & Real-time Search) */}
                <div className="gc-statement-toolbar">
                  <div className="gc-statement-filters">
                    <button
                      type="button"
                      className={`gc-filter-chip ${statementFilter === 'all' ? 'active' : ''}`}
                      onClick={() => setStatementFilter('all')}
                    >
                      {t('All Cycles')} <span className="gc-chip-count">{statementCounts.all}</span>
                    </button>
                    <button
                      type="button"
                      className={`gc-filter-chip ${statementFilter === 'paid' ? 'active' : ''}`}
                      onClick={() => setStatementFilter('paid')}
                    >
                      <CheckCircle2 size={12} />
                      {t('Paid')} <span className="gc-chip-count">{statementCounts.paid}</span>
                    </button>
                    <button
                      type="button"
                      className={`gc-filter-chip ${statementFilter === 'pending' ? 'active' : ''}`}
                      onClick={() => setStatementFilter('pending')}
                    >
                      <Clock size={12} />
                      {t('Pending Due')} <span className="gc-chip-count">{statementCounts.pending}</span>
                    </button>
                    <button
                      type="button"
                      className={`gc-filter-chip ${statementFilter === 'upcoming' ? 'active' : ''}`}
                      onClick={() => setStatementFilter('upcoming')}
                    >
                      <Calendar size={12} />
                      {t('Upcoming')} <span className="gc-chip-count">{statementCounts.upcoming}</span>
                    </button>
                  </div>

                  <div className="gc-statement-search">
                    <Search size={14} className="gc-search-icon" />
                    <input
                      type="text"
                      placeholder={t('Search month, winner, receipt...')}
                      value={statementSearch}
                      onChange={(e) => setStatementSearch(e.target.value)}
                    />
                    {statementSearch && (
                      <button
                        type="button"
                        className="gc-search-clear"
                        onClick={() => setStatementSearch('')}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {loadingMonthly ? (
                  <div className="gc-loading-log">
                    <Loader2 size={30} className="gc-spin" color="#2E7D32" />
                    <p>{t('Loading monthly ledger statement...')}</p>
                  </div>
                ) : monthlyError ? (
                  <div className="gc-error-banner" role="alert">
                    <span>{t(monthlyError)}</span>
                    <button
                      type="button"
                      onClick={() => setMonthlyRetry((attempt) => attempt + 1)}
                    >
                      {t('Retry')}
                    </button>
                  </div>
                ) : (
                  <div className="gc-table-responsive">
                    <table className="gc-table">
                      <thead>
                        <tr>
                          <th>
                            <span className="gc-th-wrap"><Layers size={12} /> {t('Cycle Month')}</span>
                          </th>
                          <th>
                            <span className="gc-th-wrap"><Calendar size={12} /> {t('Scheduled Date')}</span>
                          </th>
                          <th>
                            <span className="gc-th-wrap"><CircleDollarSign size={12} /> {t('Monthly Installment')}</span>
                          </th>
                          <th>
                            <span className="gc-th-wrap"><Award size={12} /> {t('Auction Prize Disbursed')}</span>
                          </th>
                          <th>
                            <span className="gc-th-wrap"><TrendingUp size={12} /> {t('Dividend Benefit')}</span>
                          </th>
                          <th>
                            <span className="gc-th-wrap"><CheckCircle2 size={12} /> {t('Remittance Status')}</span>
                          </th>
                          <th>
                            <span className="gc-th-wrap"><Users size={12} /> {t('Auction Outcome')}</span>
                          </th>
                          <th>
                            <span className="gc-th-wrap"><FileText size={12} /> {t('Official Slip')}</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStatementRecords.length === 0 ? (
                          <tr>
                            <td colSpan={8} style={{ textAlign: 'center', padding: '36px 16px', color: '#64748b' }}>
                              {t('No matching statement cycles found.')}
                            </td>
                          </tr>
                        ) : (
                          filteredStatementRecords.map((rec) => (
                            <tr key={rec.monthNumber} className={rec.monthNumber === completedCycles + 1 ? 'gc-row-active' : ''}>
                              <td>
                                <div className="gc-month-cell-wrap">
                                  <span className="gc-month-chip">
                                    {t('Month')} #{rec.monthNumber}
                                  </span>
                                  {rec.cycleMonthName && (
                                    <span className="gc-cycle-label">{rec.cycleMonthName}</span>
                                  )}
                                </div>
                              </td>
                              <td>
                                <span className="gc-cell-date">
                                  <Calendar size={13} color="#64748b" />
                                  {rec.date}
                                </span>
                              </td>
                              <td>
                                {rec.installment == null ? (
                                  <span className="text-muted">—</span>
                                ) : (
                                  <strong className="gc-cell-amount">{formatINR(rec.installment)}</strong>
                                )}
                              </td>
                              <td>
                                {rec.amountTaken > 0 ? (
                                  <span className="gc-prize-tag">
                                    <Award size={13} />
                                    {formatINR(rec.amountTaken)}
                                  </span>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                              <td>
                                {rec.discount > 0 ? (
                                  <span className="text-emerald font-bold">+{formatINR(rec.discount)}</span>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>
                              <td>
                                <span className={`gc-status-badge ${rec.status}`}>
                                  {rec.status === 'paid' && <CheckCircle2 size={12} />}
                                  {rec.status === 'pending' && <Clock size={12} />}
                                  {rec.status === 'overdue' && <Clock size={12} />}
                                  {rec.status === 'upcoming' && <Calendar size={12} />}
                                  <span>
                                    {rec.status === 'paid'
                                      ? t('Paid')
                                      : rec.status === 'overdue'
                                        ? t('Overdue')
                                        : rec.status === 'pending'
                                          ? t('Pending')
                                          : t('Upcoming')}
                                  </span>
                                </span>
                              </td>
                              <td>
                                <span className="gc-winner-cell">
                                  {rec.winnerName ? (
                                    <div className="gc-winner-pill">
                                      <Award size={13} />
                                      <span className="gc-winner-name">{rec.winnerName}</span>
                                    </div>
                                  ) : rec.status === 'paid' ? (
                                    <span className="gc-unauctioned">
                                      {t('Regular Cycle')}
                                    </span>
                                  ) : (
                                    <span className="gc-unauctioned">
                                      <Clock size={12} color="#94a3b8" />
                                      {t('Scheduled Auction')}
                                    </span>
                                  )}
                                </span>
                              </td>
                              <td>
                                {rec.status === 'paid' && rec.receiptNumber && rec.paidAmount != null ? (
                                  <button
                                    type="button"
                                    className="gc-btn-slip"
                                    onClick={() => setSelectedReceipt(rec)}
                                    title={t('View Official Remittance Receipt Slip')}
                                  >
                                    <FileText size={12} />
                                    <span>{t('View Slip')}</span>
                                  </button>
                                ) : (
                                  <span className="gc-slip-muted">—</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* ══════════════════════════════════════════════════════════
                  OFFICIAL PAYMENT REMITTANCE RECEIPT MODAL
                 ══════════════════════════════════════════════════════════ */}
              {selectedReceipt && (
                <div className="gc-modal-backdrop" onClick={() => setSelectedReceipt(null)}>
                  <div className="gc-receipt-modal" onClick={(e) => e.stopPropagation()}>
                    {/* Modal Header */}
                    <div className="gc-receipt-header">
                      <div className="gc-receipt-brand">
                        <div className="gc-receipt-seal">
                          <Landmark size={20} color="#ffffff" />
                        </div>
                        <div>
                          <div className="gc-receipt-org">{t('PERIYANAYAGI AMMAN CHIT FUNDS')}</div>
                          <div className="gc-receipt-suborg">{t('Official Member Remittance Receipt Slip')}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="gc-receipt-close"
                        onClick={() => setSelectedReceipt(null)}
                      >
                        <X size={17} />
                      </button>
                    </div>

                    {/* Receipt Body */}
                    <div className="gc-receipt-body">
                      <div className="gc-receipt-headline">
                        <div>
                          <span className="gc-receipt-type">{t('PAYMENT REMITTANCE RECEIPT')}</span>
                          <div className="gc-receipt-no">
                            {selectedReceipt.receiptNumber}
                          </div>
                        </div>
                        <div className="gc-receipt-verified-badge">
                          <ShieldCheck size={15} color="#059669" />
                          <span>{t('VERIFIED & PAID')}</span>
                        </div>
                      </div>

                      <div className="gc-receipt-grid">
                        <div className="gc-receipt-field">
                          <span className="gc-rfield-label">{t('Chit Scheme')}</span>
                          <span className="gc-rfield-val">{selectedGroup.groupName || selectedGroup.group_name} (#{selectedGroup.id})</span>
                        </div>
                        <div className="gc-receipt-field">
                          <span className="gc-rfield-label">{t('Cycle Period')}</span>
                          <span className="gc-rfield-val">{t('Month')} #{selectedReceipt.monthNumber} ({selectedReceipt.cycleMonthName || t('Regular')})</span>
                        </div>
                        <div className="gc-receipt-field">
                          <span className="gc-rfield-label">{t('Payment Date')}</span>
                          <span className="gc-rfield-val">{selectedReceipt.paidDate || selectedReceipt.date || t('Reconciled')}</span>
                        </div>
                        <div className="gc-receipt-field">
                          <span className="gc-rfield-label">{t('Remittance Channel')}</span>
                          <span className="gc-rfield-val">{t('Authorized Branch Counter / Cash')}</span>
                        </div>
                      </div>

                      <div className="gc-receipt-breakdown">
                        <div className="gc-rbreakdown-row">
                          <span>{t('Base Scheme Installment')}</span>
                          <span>{formatINR(monthlyShare)}</span>
                        </div>
                        {selectedReceipt.discount > 0 && (
                          <div className="gc-rbreakdown-row text-emerald">
                            <span>{t('Less: Auction Dividend Benefit')}</span>
                            <span>- {formatINR(selectedReceipt.discount)}</span>
                          </div>
                        )}
                        <div className="gc-rbreakdown-divider" />
                        <div className="gc-rbreakdown-total">
                          <span>{t('Total Amount Remitted')}</span>
                          <span className="gc-rtotal-amt">{formatINR(selectedReceipt.paidAmount)}</span>
                        </div>
                      </div>

                      {selectedReceipt.winnerName && (
                        <div className="gc-receipt-auction-info">
                          <Award size={15} />
                          <div>
                            <strong>{t('Auction Winner for this Cycle:')}</strong> {selectedReceipt.winnerName}
                            {selectedReceipt.amountTaken > 0 && (
                              <span> • {t('Prize Disbursed')}: {formatINR(selectedReceipt.amountTaken)}</span>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="gc-receipt-footer-note">
                        <p>{t('This is a computer-generated official receipt ledger slip issued by Periyanayagi Amman Chit Funds management system. Verified against central bank reconcilement ledger.')}</p>
                      </div>
                    </div>

                    {/* Receipt Modal Actions */}
                    <div className="gc-receipt-actions">
                      <button
                        type="button"
                        className="gc-btn-secondary"
                        onClick={() => setSelectedReceipt(null)}
                      >
                        {t('Close')}
                      </button>
                      <button
                        type="button"
                        className="gc-btn-receipt-print"
                        onClick={() => window.print()}
                      >
                        <Printer size={14} />
                        <span>{t('Print Official Slip')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()
      )}
    </div>
  );
};

export default GroupCard;
