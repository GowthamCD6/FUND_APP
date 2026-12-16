import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { formatDate } from '../../../utils/formatters.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import {
  Coins, Building2, TrendingUp, CircleDollarSign, CheckCircle2,
  Calendar, ChevronRight, RefreshCw, Landmark, Users,
  Layers, AlertTriangle, Search, X
} from 'lucide-react';
import './Portfolio.css';
import GroupDetailedInfo from './GroupDetailedInfo.jsx';

const formatINR = (amt) => {
  if (amt == null || amt === '' || isNaN(Number(amt))) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amt));
};

const Portfolio = () => {
  const { t } = useLanguage();
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'active' | 'completed'
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [detailGroup, setDetailGroup] = useState(null);

  const fetchPortfolio = useCallback(async () => {
    const res = await makeRequest('/user/portfolio');
    const data = await safeJson(res);
    if (!res.ok || !data?.success) throw new Error(data?.message || t('Failed to load portfolio'));
    if (!Array.isArray(data.data)) throw new Error(t('Failed to load portfolio'));
    return data.data;
  }, [t]);

  const updateGroups = useCallback((groupList) => {
    setGroups(groupList);
    if (groupList.length > 0) {
      setSelectedGroupId((prev) => (prev && groupList.some((g) => g.id === prev) ? prev : groupList[0].id));
    } else {
      setSelectedGroupId(null);
    }
  }, []);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      updateGroups(await fetchPortfolio());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [fetchPortfolio, updateGroups]);

  useEffect(() => {
    let active = true;
    const loadInitialPortfolio = async () => {
      try {
        const groupList = await fetchPortfolio();
        if (active) updateGroups(groupList);
      } catch (e) {
        if (active) setError(e.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadInitialPortfolio();
    return () => {
      active = false;
    };
  }, [fetchPortfolio, updateGroups]);

  const totalInvested = useMemo(() => {
    return groups.reduce((s, g) => s + (Number(g.totalPaid) || 0), 0);
  }, [groups]);

  const totalPoolValue = useMemo(() => {
    return groups.reduce((s, g) => s + (Number(g.investmentAmount) || 0), 0);
  }, [groups]);

  const selectedGroup = useMemo(() => {
    return groups.find((g) => g.id === selectedGroupId) || groups[0] || null;
  }, [groups, selectedGroupId]);

  const selectedPaid = Number(selectedGroup?.totalPaid) || 0;
  const selectedPool = Number(selectedGroup?.investmentAmount) || 0;
  const selectedRemaining = Math.max(0, selectedPool - selectedPaid);
  const selectedMaturityPct = selectedPool > 0 ? Math.min(100, Math.round((selectedPaid / selectedPool) * 100)) : 0;

  const activeGroups = useMemo(() => {
    return groups.filter((g) => !['completed', 'paid'].includes(String(g.paymentStatus || '').toLowerCase()));
  }, [groups]);

  const completedGroups = useMemo(() => {
    return groups.filter((g) => ['completed', 'paid'].includes(String(g.paymentStatus || '').toLowerCase()));
  }, [groups]);

  const currentGroups = useMemo(() => {
    const base =
      activeTab === 'active'
        ? activeGroups
        : activeTab === 'completed'
        ? completedGroups
        : groups;

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((g) =>
      String(g.groupName || g.group_name || '').toLowerCase().includes(q)
    );
  }, [activeTab, activeGroups, completedGroups, groups, searchQuery]);

  if (loading) {
    return (
      <div className="pf-container">
        <div className="pf-kpi-grid">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="pf-kpi-card pf-skeleton-card">
              <div className="pf-sk-line sm" />
              <div className="pf-sk-line lg" />
              <div className="pf-sk-line md" />
            </div>
          ))}
        </div>
        <div className="pf-cards-grid">
          {[1, 2].map((n) => (
            <div key={n} className="pf-scheme-card pf-skeleton-card">
              <div className="pf-sk-line md" />
              <div className="pf-sk-box" />
              <div className="pf-sk-line sm" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="pf-container">
        <div className="pf-empty-card">
          <div className="pf-empty-icon-wrap error">
            <AlertTriangle size={26} />
          </div>
          <h3>{t('Unable to Load Investment Portfolio')}</h3>
          <p>{t(error)}</p>
          <button type="button" className="pf-btn-primary" onClick={load}>
            <RefreshCw size={14} />
            <span>{t('Try Again')}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pf-container">
      {/* ── 1. Compact Filter, Search & Refresh Toolbar ── */}
      <div className="pf-toolbar-row">
        <div className="pf-filter-pills" role="tablist" aria-label={t('Filter portfolio schemes')}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            className={`pf-filter-pill ${activeTab === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            {t('All Schemes')} ({groups.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'active'}
            className={`pf-filter-pill ${activeTab === 'active' ? 'active' : ''}`}
            onClick={() => setActiveTab('active')}
          >
            {t('Active')} ({activeGroups.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'completed'}
            className={`pf-filter-pill ${activeTab === 'completed' ? 'active' : ''}`}
            onClick={() => setActiveTab('completed')}
          >
            {t('Completed')} ({completedGroups.length})
          </button>
        </div>

        <div className="pf-toolbar-actions">
          {groups.length > 0 && (
            <div className="pf-search-wrap">
              <Search size={14} className="pf-search-icon" />
              <input
                type="text"
                className="pf-search-input"
                placeholder={t('Search enrolled scheme...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="pf-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('Clear scheme search')}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            className="pf-btn-refresh"
            onClick={load}
            disabled={loading}
            title={t('Refresh Portfolio Records')}
          >
            <RefreshCw size={13} className={loading ? 'pf-spin' : ''} />
            <span>{t('Refresh')}</span>
          </button>
        </div>
      </div>

      {/* ── 2. Top Executive KPI Metrics Row ── */}
      <div className="pf-kpi-grid">
        {/* Metric 1: Total Invested */}
        <div className="pf-kpi-card">
          <div className="pf-kpi-top">
            <span className="pf-kpi-label">{t('Total Amount Invested')}</span>
            <div className="pf-kpi-icon-wrap forest">
              <Coins size={15} />
            </div>
          </div>
          <div className="pf-kpi-value emerald">
            {formatINR(totalInvested)}
          </div>
          <div className="pf-kpi-meta">
            <span className="pf-kpi-tag forest">
              {groups.length} {groups.length === 1 ? t('Scheme') : t('Schemes')}
            </span>
            <span className="pf-kpi-subtext">{t('Cumulative Remitted')}</span>
          </div>
        </div>

        {/* Metric 2: Paid in Selected Scheme */}
        <div className="pf-kpi-card">
          <div className="pf-kpi-top">
            <span
              className="pf-kpi-label"
              title={selectedGroup ? (selectedGroup.groupName || selectedGroup.group_name) : ''}
            >
              {t('Paid')}: <strong>{selectedGroup ? (selectedGroup.groupName || selectedGroup.group_name) : t('Select Scheme')}</strong>
            </span>
            <div className="pf-kpi-icon-wrap neutral">
              <CircleDollarSign size={15} />
            </div>
          </div>
          <div className="pf-kpi-value">
            {formatINR(selectedPaid)}
          </div>
          <div className="pf-kpi-meta">
            <span className="pf-kpi-tag neutral">
              {t('Target')}: {formatINR(selectedPool)}
            </span>
            <span className="pf-kpi-subtext">{t('Balance')}: {formatINR(selectedRemaining)}</span>
          </div>
        </div>

        {/* Metric 3: Subscribed Chit Pool Value */}
        <div className="pf-kpi-card">
          <div className="pf-kpi-top">
            <span className="pf-kpi-label">{t('Subscribed Chit Value')}</span>
            <div className="pf-kpi-icon-wrap neutral">
              <Building2 size={15} />
            </div>
          </div>
          <div className="pf-kpi-value">
            {formatINR(totalPoolValue)}
          </div>
          <div className="pf-kpi-meta">
            <span className="pf-kpi-tag forest">
              {activeGroups.length} {t('Active')}
            </span>
            <span className="pf-kpi-subtext">{t('Total Maturity Pool')}</span>
          </div>
        </div>

        {/* Metric 4: Pool Remittance Ratio */}
        <div className="pf-kpi-card">
          <div className="pf-kpi-top">
            <span className="pf-kpi-label">{t('Maturity Remittance')}</span>
            <div className="pf-kpi-icon-wrap forest">
              <TrendingUp size={15} />
            </div>
          </div>
          <div className="pf-kpi-value emerald">
            {selectedMaturityPct}%
          </div>
          <div className="pf-kpi-meta">
            <span className="pf-kpi-tag neutral">
              {t('Cycle {cur} of {total}', { cur: selectedGroup?.currentMonth || 0, total: selectedGroup?.totalMonths || 20 })}
            </span>
            <span className="pf-kpi-subtext">{t('Of Pool Value')}</span>
          </div>
        </div>
      </div>

      {/* ── 3. Quick-Inspect Scheme Selector Strip ── */}
      {groups.length > 0 && (
        <div className="pf-selector-strip">
          <div className="pf-strip-label">
            <Layers size={14} className="pf-strip-icon" />
            <span>{t('Inspect Scheme Ledger:')}</span>
          </div>
          <div className="pf-chips-scroll">
            {groups.map((g) => {
              const isSelected = selectedGroupId === g.id;
              const spent = Number(g.totalPaid) || 0;
              const pool = Number(g.investmentAmount) || 0;
              return (
                <button
                  key={g.id}
                  type="button"
                  className={`pf-plan-chip ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedGroupId(g.id)}
                  title={t('Inspect contribution summary for {group}', { group: g.groupName || g.group_name })}
                >
                  <span className="pf-plan-chip-dot" />
                  <span className="pf-plan-chip-name">{g.groupName || g.group_name}</span>
                  <strong className="pf-plan-chip-spent">{formatINR(spent)} {t('paid')}</strong>
                  <span className="pf-plan-chip-pool">{t('of')} {formatINR(pool)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 4. Enrolled Scheme Cards Grid ── */}
      {currentGroups.length === 0 ? (
        <div className="pf-empty-card">
          <div className="pf-empty-icon-wrap">
            <Landmark size={26} />
          </div>
          <h3>{searchQuery ? t('No Matching Schemes Found') : t('No Chit Groups Found')}</h3>
          <p>
            {searchQuery
              ? t('No enrolled chit groups match your current search filter.')
              : activeTab === 'active'
              ? t('You have no active chit schemes in your portfolio yet.')
              : activeTab === 'completed'
              ? t('You have no completed chit schemes yet.')
              : t('You have not joined any chit schemes yet.')}
          </p>
          {searchQuery ? (
            <button
              type="button"
              className="pf-btn-primary"
              onClick={() => setSearchQuery('')}
            >
              {t('Clear Search')}
            </button>
          ) : (
            <a href="/user/join-group" className="pf-btn-primary">
              {t('Join a Chit Group')}
            </a>
          )}
        </div>
      ) : (
        <div className="pf-cards-grid">
          {currentGroups.map((group) => {
            const totalMonths = Number(group.totalMonths) || 20;
            const currentMonth = Number(group.currentMonth) || 1;
            const progressPercent = Math.min(100, Math.max(0, Math.round((currentMonth / totalMonths) * 100)));
            const poolValue = Number(group.investmentAmount) || 100000;
            const monthlyShare = Number(group.monthlyContribution) || Math.round(poolValue / totalMonths);
            const userPaid = Number(group.totalPaid) || 0;
            const rawStatus = String(group.paymentStatus || '').toLowerCase();
            const isPaid = ['completed', 'paid'].includes(rawStatus);
            const isOverdue = rawStatus === 'overdue';
            const isPending = rawStatus === 'pending';

            const statusClass = isPaid
              ? 'completed'
              : isOverdue
              ? 'overdue'
              : isPending
              ? 'pending'
              : 'active';
            const statusLabel = isPaid
              ? t('COMPLETED')
              : isOverdue
              ? t('DUE OVERDUE')
              : isPending
              ? t('PAYMENT DUE')
              : t('ACTIVE');
            const isSelected = selectedGroupId === group.id;
            const dueDisplay =
              group.estimatedPayDate || group.endDate
                ? formatDate(group.estimatedPayDate || group.endDate)
                : t('Standard Schedule');

            return (
              <div
                key={group.id}
                className={`pf-scheme-card ${isSelected ? 'selected' : ''}`}
                onClick={() => {
                  setSelectedGroupId(group.id);
                  setDetailGroup(group);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedGroupId(group.id);
                    setDetailGroup(group);
                  }
                }}
                role="button"
                tabIndex={0}
                title={t('Open monthly breakdown and auction statement')}
              >
                {/* Card Header */}
                <div className="pf-card-header">
                  <div className="pf-card-header-left">
                    <h3 className="pf-card-title">{group.groupName || group.group_name}</h3>
                    <div className="pf-card-badges-row">
                      <span className={`pf-status-pill ${statusClass}`}>
                        <span className="pf-status-dot" />
                        {statusLabel}
                      </span>
                      <span className="pf-cycle-pill">
                        <Calendar size={11} />
                        {group.currentMonthDisplay
                          ? `${group.currentMonthDisplay}${group.currentMonthName ? ` (${group.currentMonthName})` : ''}`
                          : t('Cycle {cur} of {total}', { cur: currentMonth, total: totalMonths })}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="pf-card-arrow-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedGroupId(group.id);
                      setDetailGroup(group);
                    }}
                    aria-label={`Open ${group.groupName || group.group_name} monthly breakdown`}
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>

                {/* Uniform 2x2 Financial Matrix */}
                <div className="pf-metrics-box">
                  <div className="pf-metric-item">
                    <span className="pf-metric-lbl">
                      <Landmark size={12} />
                      {t('Chit Value')}
                    </span>
                    <strong className="pf-metric-val">{formatINR(poolValue)}</strong>
                  </div>

                  <div className="pf-metric-item">
                    <span className="pf-metric-lbl">
                      <CircleDollarSign size={12} />
                      {t('Monthly Share')}
                    </span>
                    <strong className="pf-metric-val">{formatINR(monthlyShare)}{t('/mo')}</strong>
                  </div>

                  <div className="pf-metric-item">
                    <span className="pf-metric-lbl">
                      <Users size={12} />
                      {t('Subscribers')}
                    </span>
                    <strong className="pf-metric-val">{group.totalMembers || totalMonths} {t('Members')}</strong>
                  </div>

                  <div className="pf-metric-item">
                    <span className="pf-metric-lbl">
                      <CheckCircle2 size={12} className="pf-emerald-icon" />
                      {t('My Total Paid')}
                    </span>
                    <strong className="pf-metric-val emerald">{formatINR(userPaid)}</strong>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="pf-progress-section">
                  <div className="pf-progress-header">
                    <span>{t('Cycle Progress')}</span>
                    <strong>{t('{pct}% Complete', { pct: progressPercent })}</strong>
                  </div>
                  <div className="pf-progress-track">
                    <div
                      className={`pf-progress-fill ${isPaid ? 'completed' : ''}`}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Card Footer */}
                <div className="pf-card-footer">
                  <span className="pf-due-info">
                    {t('Maturity / Due')}: <strong>{dueDisplay}</strong>
                  </span>
                  <span className="pf-enter-cta">
                    {t('View Statement')} <ChevronRight size={14} />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── 5. Monthly Breakdown Side Drawer ── */}
      {detailGroup && (
        <GroupDetailedInfo
          group={detailGroup}
          onClose={() => setDetailGroup(null)}
        />
      )}
    </div>
  );
};

export default Portfolio;
