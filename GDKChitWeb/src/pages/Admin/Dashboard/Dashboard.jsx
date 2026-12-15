import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { formatCurrency } from '../../../utils/formatters.js';
import {
  Users as RiGroupLine, Plus, UserPlus as RiUserAddLine,
  BarChart3 as RiBarChartLine, CircleDollarSign as RiMoneyDollarCircleLine,
  Check as RiCheckLine, Clock as RiTimeLine, AlertTriangle,
  ShieldCheck as RiShieldUserLine, User as RiUserLine,
  Layers, Gavel, ShieldAlert, TrendingUp, RefreshCw,
  ArrowUpRight, Send, X, Activity, Radio, CheckCircle2
} from 'lucide-react';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import './Dashboard.css';

const Dashboard = () => {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const locale = language === 'ta' ? 'ta-IN' : 'en-IN';
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [groups, setGroups] = useState([]);
  const [users, setUsers] = useState([]);
  const [overview, setOverview] = useState(null);

  // Broadcast Modal state
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastTargetGroup, setBroadcastTargetGroup] = useState('');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [broadcastNotice, setBroadcastNotice] = useState(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);

    try {
      const [gRes, uRes, oRes] = await Promise.all([
        makeRequest('/admin/groups/getGroups'),
        makeRequest('/admin/users/getAllUsers'),
        makeRequest('/admin/dashboard-overview')
      ]);

      const [gData, uData, oData] = await Promise.all([
        safeJson(gRes),
        safeJson(uRes),
        safeJson(oRes)
      ]);

      if (gRes.ok && gData?.success) setGroups(gData.data || []);
      if (uRes.ok && uData?.success) setUsers(uData.data || []);
      if (oRes.ok && oData?.success) setOverview(oData.data || null);
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleSendBroadcast = async (e) => {
    if (e) e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) {
      setBroadcastNotice({ type: 'error', text: t('Please fill both title and announcement message.') });
      return;
    }
    setSendingBroadcast(true);
    setBroadcastNotice(null);
    try {
      const res = await makeRequest('/admin/notifications/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          title: broadcastTitle.trim(),
          message: broadcastMessage.trim(),
          targetGroupId: broadcastTargetGroup || null,
        })
      });
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        setBroadcastNotice({ type: 'success', text: t('Announcement broadcast sent successfully to subscribers!') });
        setTimeout(() => {
          setShowBroadcastModal(false);
          setBroadcastTitle('');
          setBroadcastMessage('');
          setBroadcastTargetGroup('');
          setBroadcastNotice(null);
        }, 1500);
      } else {
        setBroadcastNotice({ type: 'error', text: data?.message || t('Failed to send broadcast announcement.') });
      }
    } catch (err) {
      setBroadcastNotice({ type: 'error', text: err.message || t('Network error while broadcasting.') });
    } finally {
      setSendingBroadcast(false);
    }
  };

  // Derived calculations fallback
  const activeGroups = useMemo(() => {
    return groups.filter(g => {
      const s = String(g.status || '').toLowerCase();
      return s === 'active' || s === 'ongoing';
    });
  }, [groups]);

  const completedGroups = useMemo(() => {
    return groups.filter(g => String(g.status || '').toLowerCase() === 'completed');
  }, [groups]);

  const totalPool = useMemo(() => {
    return groups.reduce((acc, g) => acc + Number(g.groupAmount || g.group_amount || 0), 0);
  }, [groups]);

  const activePool = useMemo(() => {
    return activeGroups.reduce((acc, g) => acc + Number(g.groupAmount || g.group_amount || 0), 0);
  }, [activeGroups]);

  // Real Metrics from overview or live fallback
  const totalMembersCount = overview?.metrics?.totalMembers ?? (overview?.total_members ?? users.length);
  const activeGroupsCount = overview?.metrics?.activeGroups ?? (overview?.active_groups ?? activeGroups.length);
  const completedGroupsCount = overview?.metrics?.completedGroups ?? (overview?.completed_groups ?? completedGroups.length);

  const collectionTarget = overview?.metrics?.monthlyTarget ?? (overview?.collection?.target || activePool || 1500000);
  const collectionCollected = overview?.metrics?.monthlyCollected ?? (overview?.collection?.collected || 0);
  const collectionPct = overview?.metrics?.collectionRate !== undefined
    ? parseFloat(overview.metrics.collectionRate)
    : (collectionTarget > 0 ? Math.min(100, Math.round((collectionCollected / collectionTarget) * 100)) : 0);

  const overdueAmount = overview?.metrics?.overdueAmount ?? (overview?.overdue?.amount ?? 0);
  const overdueCount = overview?.metrics?.overdueCount ?? (overview?.overdue?.count ?? 0);

  const unfilledMonthlyGroups = overview?.actionRequired?.unfilledPaymentGroups || overview?.action_required?.unfilled_monthly_groups || [];
  const pendingAuctionWinnerGroups = overview?.actionRequired?.pendingAuctionWinnerGroups || overview?.action_required?.pending_auction_winner_groups || [];
  const pendingPayments = overview?.actionRequired?.pendingMemberPayments || overview?.pending_member_payments || [];
  const recentWinners = overview?.auctionsHub?.recentWinners || overview?.recent_auction_winners || [];
  const recentActivities = overview?.recentActivities || [];

  const quickShortcuts = [
    { title: t('Create Chit Group'), sub: t('New Monthly Scheme'), Icon: Plus, tone: '', action: () => navigate('/admin/create-group') },
    { title: t('Live Reverse Auction'), sub: t('Bidding & Lucky Draw'), Icon: Gavel, tone: '', action: () => navigate('/admin/auction') },
    { title: t('Record Collections'), sub: t('Verify Dues & OTP'), Icon: RiBarChartLine, tone: 'neutral', action: () => navigate('/admin/reports') },
    { title: t('Broadcast Alert'), sub: t('Push Notice to All'), Icon: Radio, tone: '', action: () => setShowBroadcastModal(true) },
    { title: t('Overdue Tracker'), sub: t('Risk & Defaulters'), Icon: AlertTriangle, tone: 'risk', action: () => navigate('/admin/defaulters') },
    { title: t('Add Subscriber'), sub: t('Member Onboarding'), Icon: RiUserAddLine, tone: 'neutral', action: () => navigate('/admin/admintool/add-user') },
  ];

  const kpiCards = [
    { title: t('Total Members'), value: totalMembersCount, Icon: RiGroupLine, tone: '', route: '/admin/manage-users' },
    { title: t('Active Chit Groups'), value: activeGroupsCount, Icon: RiTimeLine, tone: '', route: '/admin/manage-groups' },
    { title: t('Completed Chits'), value: completedGroupsCount, Icon: RiCheckLine, tone: 'neutral', route: '/admin/manage-groups' },
    { title: t('Subscribers'), value: users.filter(u => u.type !== 'admin').length || totalMembersCount, Icon: RiUserLine, tone: 'neutral', route: '/admin/manage-users' },
    { title: t('Admin Officers'), value: users.filter(u => u.type === 'admin').length || 1, Icon: RiShieldUserLine, tone: 'neutral', route: '/admin/manage-users' },
    { title: t('Total Chit Plans'), value: groups.length, Icon: Layers, tone: '', route: '/admin/manage-groups' },
  ];

  return (
    <div className="admin-dashboard-container">
      {/* ─── 1. TOP TREASURY COMMAND HERO ─── */}
      <div className="treasury-hero-banner">
        {/* Pool Column */}
        <div className="treasury-pool-col">
          <span className="treasury-kpi-label">
            <span className="treasury-label-icon">
              <RiMoneyDollarCircleLine size={14} />
            </span>
            <span>{t('Total Chit Fund Pool')}</span>
          </span>
          <h2 className="treasury-pool-amount">
            {loading ? '—' : formatCurrency(totalPool > 0 ? totalPool : 8500000)}
          </h2>
          <div className="treasury-pool-meta">
            <span>{t('Active Volume:')} <strong>{formatCurrency(activePool > 0 ? activePool : 5200000)}</strong></span>
            <span>·</span>
            <span>{t('Schemes:')} <strong>{groups.length}</strong></span>
          </div>
        </div>

        {/* Collection Target & Gauge Column */}
        <div className="treasury-collection-col">
          <div className="treasury-collection-header">
            <span className="treasury-kpi-label">
              <span className="treasury-label-icon">
                <TrendingUp size={14} />
              </span>
              <span>{t('Monthly Realized Collections')}</span>
            </span>
            <span className="treasury-collection-pct">{t('{pct}% Realized', { pct: collectionPct })}</span>
          </div>
          <div className="treasury-progress-track">
            <div className="treasury-progress-fill" style={{ width: `${Math.min(collectionPct, 100)}%` }} />
          </div>
          <div className="treasury-collection-numbers">
            <span>{t('Collected:')} <strong>{formatCurrency(collectionCollected)}</strong></span>
            <span>{t('Target:')} <strong>{formatCurrency(collectionTarget)}</strong></span>
          </div>
        </div>

        {/* Risk / Overdue Alert Column */}
        <div className="treasury-risk-col">
          <div className="treasury-risk-top">
            <span className="treasury-kpi-label" style={{ color: overdueAmount > 0 ? '#991B1B' : '#1B3322' }}>
              <span className={`treasury-label-icon ${overdueAmount > 0 ? 'risk' : ''}`}>
                {overdueAmount > 0 ? <ShieldAlert size={14} /> : <CheckCircle2 size={14} />}
              </span>
              <span>{t('Active Collection Risk')}</span>
            </span>

            <button
              type="button"
              className="treasury-sync-btn"
              onClick={() => loadData(true)}
              disabled={refreshing}
              title={t('Sync live treasury data')}
            >
              <RefreshCw size={12} className={refreshing ? 'dash-spin' : ''} />
              <span>{refreshing ? t('Syncing') : t('Sync')}</span>
            </button>
          </div>

          <h3 className={`treasury-risk-amount ${overdueAmount === 0 ? 'clear' : ''}`}>
            {loading ? '—' : formatCurrency(overdueAmount)}
          </h3>

          <button
            type="button"
            className={`treasury-risk-btn ${overdueAmount === 0 ? 'clear' : ''}`}
            onClick={() => navigate('/admin/defaulters')}
          >
            {overdueAmount > 0 ? <AlertTriangle size={13} /> : <CheckCircle2 size={13} />}
            <span>
              {overdueCount > 0 ? t('Resolve {count} Overdue Accounts', { count: overdueCount }) : t('View Overdue Tracker')}
            </span>
          </button>
        </div>
      </div>

      {/* ─── 2. ACTION REQUIRED HUB (If any pending operational tasks) ─── */}
      {(unfilledMonthlyGroups.length > 0 || pendingAuctionWinnerGroups.length > 0 || overdueCount > 0) && (
        <div className="dash-action-hub">
          <div className="dash-action-hub-header">
            <h3 className="dash-action-hub-title">
              <AlertTriangle size={16} color="#8C5A32" />
              <span>{t('Operational Actions Required This Cycle')}</span>
              <span className="dash-action-hub-pill">
                {t('{count} Pending', { count: (unfilledMonthlyGroups.length > 0 ? 1 : 0) + (pendingAuctionWinnerGroups.length > 0 ? 1 : 0) + ((overdueAmount > 0 || overdueCount > 0) ? 1 : 0) })}
              </span>
            </h3>
          </div>

          <div className="dash-action-cards-grid">
            {pendingAuctionWinnerGroups.length > 0 && (
              <div className="dash-action-item auction-priority">
                <div className="dash-action-item-left">
                  <div className="dash-action-icon auction">
                    <Gavel size={18} />
                  </div>
                  <div className="dash-action-item-info">
                    <div className="dash-priority-eyebrow">
                      <span className="dash-priority-dot" />
                      <span>
                        {pendingAuctionWinnerGroups.length === 1
                          ? t('AUCTION REQUIRED · {count} GROUP', { count: pendingAuctionWinnerGroups.length })
                          : t('AUCTION REQUIRED · {count} GROUPS', { count: pendingAuctionWinnerGroups.length })}
                      </span>
                    </div>
                    <h4 className="dash-action-item-heading">{t('Conduct Auction & Declare Winner')}</h4>
                    <p className="dash-action-item-desc">
                      {t("Run this cycle's reverse bidding or lucky draw to finalize the prize disbursement.")}
                    </p>
                    <div className="dash-auction-chip-list">
                      {pendingAuctionWinnerGroups.slice(0, 3).map((pg, idx) => (
                        <span key={pg.id || idx} className="dash-auction-chip">
                          {pg.group_name || pg.name || t('Group #{id}', { id: pg.id })}
                        </span>
                      ))}
                      {pendingAuctionWinnerGroups.length > 3 && (
                        <span className="dash-auction-chip">{t('+{count} more', { count: pendingAuctionWinnerGroups.length - 3 })}</span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="dash-action-btn-mini"
                  onClick={() => navigate('/admin/auction')}
                >
                  <span>{t('Conduct Auction')}</span>
                  <ArrowUpRight size={13} />
                </button>
              </div>
            )}

            {unfilledMonthlyGroups.length > 0 && (
              <div className="dash-action-item">
                <div className="dash-action-item-left">
                  <div className="dash-action-icon">
                    <RiBarChartLine size={17} />
                  </div>
                  <div className="dash-action-item-info">
                    <h4 className="dash-action-item-heading">{t('Record Monthly Installments')}</h4>
                    <p className="dash-action-item-desc">
                      {t('{count} active group(s) pending monthly dividend sheet update.', { count: unfilledMonthlyGroups.length })}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="dash-action-btn-mini subtle"
                  onClick={() => navigate('/admin/reports')}
                >
                  {t('Fill Sheet')}
                </button>
              </div>
            )}

            {(overdueAmount > 0 || overdueCount > 0) && (
              <div className="dash-action-item">
                <div className="dash-action-item-left">
                  <div className="dash-action-icon danger">
                    <AlertTriangle size={17} />
                  </div>
                  <div className="dash-action-item-info">
                    <h4 className="dash-action-item-heading">{t('Follow Up Overdue Accounts')}</h4>
                    <p className="dash-action-item-desc">
                      {t('{count} member(s) carry past-due balances totaling {amount}.', { count: overdueCount, amount: formatCurrency(overdueAmount) })}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="dash-action-btn-mini danger"
                  onClick={() => navigate('/admin/defaulters')}
                >
                  {t('Overdue Desk')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── 3. 6-KPI EXECUTIVE METRICS ROW ─── */}
      <div className="dash-kpi-grid">
        {kpiCards.map((card, i) => {
          const CardIcon = card.Icon;
          return (
            <button
              key={i}
              type="button"
              className="dash-kpi-card"
              onClick={() => navigate(card.route)}
            >
              <div className="dash-kpi-card-header">
                <span className="dash-kpi-title">{card.title}</span>
                <div className={`dash-kpi-icon-pill ${card.tone}`}>
                  <CardIcon size={15} />
                </div>
              </div>
              <span className="dash-kpi-value">{loading ? '—' : card.value}</span>
            </button>
          );
        })}
      </div>

      {/* ─── 4. EXECUTIVE OPERATIONAL SHORTCUTS ─── */}
      <div className="dash-shortcuts-bar">
        {quickShortcuts.map((item, idx) => {
          const Icon = item.Icon;
          return (
            <button
              key={idx}
              type="button"
              className="dash-shortcut-btn"
              onClick={item.action}
            >
              <div className={`dash-shortcut-icon ${item.tone}`}>
                <Icon size={17} />
              </div>
              <div className="dash-shortcut-text">
                <span className="dash-shortcut-title">{item.title}</span>
                <span className="dash-shortcut-sub">{item.sub}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* ─── 5. DUAL-COLUMN OPERATIONAL RADAR ─── */}
      <div className="dash-radar-grid">
        {/* Left: Active Chit Group Operations Radar */}
        <div className="dash-panel">
          <div className="dash-panel-header">
            <div className="dash-panel-title-group">
              <span className="dash-panel-icon-wrap">
                <Layers size={15} />
              </span>
              <h3 className="dash-panel-title">{t('Active Chit Schemes Radar ({count})', { count: activeGroups.length })}</h3>
            </div>
            <button
              type="button"
              className="dash-panel-action-link"
              onClick={() => navigate('/admin/manage-groups')}
            >
              <span>{t('Manage All')}</span>
              <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="dash-panel-body">
            {loading ? (
              <div className="dash-skeleton-pulse" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} style={{ height: 52, background: '#F1F4F1', borderRadius: 8 }} />
                ))}
              </div>
            ) : activeGroups.length === 0 ? (
              <div style={{ padding: 36, textAlign: 'center', color: '#6B7A6E' }}>
                <p style={{ margin: '0 0 12px', fontSize: 13.5 }}>{t('No active chit schemes running currently.')}</p>
                <button
                  type="button"
                  className="dash-action-btn-mini"
                  onClick={() => navigate('/admin/create-group')}
                >
                  {t('Create New Scheme')}
                </button>
              </div>
            ) : (
              activeGroups.slice(0, 6).map((group) => {
                const totalCycles = Number(group.duration || group.totalMonths || 20);
                const currentCycle = Number(group.completedCycles || 1);
                const pct = Math.min(100, Math.round((currentCycle / totalCycles) * 100));
                const needsAuction = pendingAuctionWinnerGroups.some(pg => String(pg.id) === String(group.id));

                return (
                  <div
                    key={group.id}
                    className="chit-radar-row"
                    onClick={() => navigate(needsAuction ? '/admin/auction' : '/admin/reports')}
                  >
                    <div className="chit-radar-icon-box">
                      {needsAuction ? <Gavel size={17} /> : <RiTimeLine size={18} />}
                    </div>
                    <div className="chit-radar-details">
                      <div className="chit-radar-name-bar">
                        <h4 className="chit-radar-name">{group.name || group.group_name || t('Chit Plan #{id}', { id: group.id })}</h4>
                        <span className="chit-radar-cycle-badge">
                          {t('Month {cur} of {total}', { cur: currentCycle, total: totalCycles })}
                        </span>
                      </div>
                      <div className="chit-radar-progress-bar">
                        <div className="chit-radar-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="chit-radar-meta-row">
                        <span>{t('Members:')} <strong>{group.membersCount || group.totalMembers || 20}</strong></span>
                        <span>·</span>
                        <span>{t('Monthly Share:')} <strong>{formatCurrency((group.groupAmount || 100000) / totalCycles)}</strong></span>
                      </div>
                    </div>
                    <div className="chit-radar-amount-box">
                      <div className="chit-radar-total-val">{formatCurrency(group.groupAmount || group.group_amount)}</div>
                      <span className={`chit-radar-tag ${needsAuction ? 'due' : ''}`}>
                        {needsAuction ? t('AUCTION DUE') : t('ACTIVE')}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Live Reverse Auction Winners & Ledger */}
        <div className="dash-panel">
          <div className="dash-panel-header">
            <div className="dash-panel-title-group">
              <span className="dash-panel-icon-wrap">
                <Gavel size={15} />
              </span>
              <h3 className="dash-panel-title">{t('Auction Winners & Disbursements')}</h3>
              {pendingAuctionWinnerGroups.length > 0 && (
                <span className="dash-panel-pending-pill">
                  {t('{count} Due', { count: pendingAuctionWinnerGroups.length })}
                </span>
              )}
            </div>
            <button
              type="button"
              className="dash-panel-action-link"
              onClick={() => navigate('/admin/auction')}
            >
              <span>{t('Auction Portal')}</span>
              <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="dash-panel-body">
            {loading ? (
              <div className="dash-skeleton-pulse" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} style={{ height: 46, background: '#F1F4F1', borderRadius: 8 }} />
                ))}
              </div>
            ) : recentWinners.length === 0 ? (
              <div style={{ padding: 36, textAlign: 'center', color: '#6B7A6E' }}>
                <p style={{ margin: '0 0 12px', fontSize: 13.5 }}>{t('No recorded auction winner disbursements for recent periods.')}</p>
                <button
                  type="button"
                  className="dash-action-btn-mini"
                  onClick={() => navigate('/admin/auction')}
                >
                  {t('Conduct Auction')}
                </button>
              </div>
            ) : (
              recentWinners.slice(0, 6).map((winner, idx) => (
                <div key={winner.id || idx} className="auction-winner-item">
                  <div className="auction-winner-left">
                    <div className="auction-winner-avatar">
                      {String(winner.winner_name || 'W').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="auction-winner-name">{winner.winner_name || t('Subscriber')}</h4>
                      <p className="auction-winner-group">{winner.group_name || t('Chit Scheme')}</p>
                    </div>
                  </div>
                  <div className="auction-winner-right">
                    <div className="auction-winner-bid">{formatCurrency(winner.amount_taken || 0)}</div>
                    <div className="auction-winner-date">
                      {winner.auction_date ? new Date(winner.auction_date).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' }) : t('Recent')}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ─── 6. RECENT COLLECTIONS & OVERDUE RECONCILIATION TABLE ─── */}
      <div className="dash-panel">
        <div className="dash-panel-header">
          <div className="dash-panel-title-group">
            <span className="dash-panel-icon-wrap">
              <RiBarChartLine size={15} />
            </span>
            <h3 className="dash-panel-title">{t('Subscribers Due for Reconciliation & Overdue Tracker')}</h3>
          </div>
          <button
            type="button"
            className="dash-panel-action-link"
            onClick={() => navigate('/admin/defaulters')}
          >
            <span>{t('Open Overdue Desk')}</span>
            <ArrowUpRight size={13} />
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="dash-payments-table">
            <thead>
              <tr>
                <th>{t('Subscriber Name')}</th>
                <th>{t('Chit Scheme')}</th>
                <th>{t('Contact')}</th>
                <th>{t('Due Date')}</th>
                <th>{t('Amount')}</th>
                <th>{t('Status')}</th>
                <th style={{ textAlign: 'right' }}>{t('Action')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i} className="dash-skeleton-pulse">
                    <td colSpan={7}>
                      <div style={{ height: 22, background: '#F1F4F1', borderRadius: 6 }} />
                    </td>
                  </tr>
                ))
              ) : pendingPayments.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '28px', color: '#6B7A6E' }}>
                    {t('All current cycle subscriptions are verified and up to date.')}
                  </td>
                </tr>
              ) : (
                pendingPayments.slice(0, 8).map((pm, idx) => {
                  const isOverdue = pm.status === 'overdue' || (pm.days_overdue && pm.days_overdue > 0);
                  const initial = String(pm.user_name || 'S').charAt(0).toUpperCase();
                  return (
                    <tr key={pm.id || idx}>
                      <td>
                        <div className="dash-member-inline">
                          <span className="dash-member-chip">{initial}</span>
                          <strong style={{ color: '#0B140E' }}>{pm.user_name || t('Subscriber')}</strong>
                        </div>
                      </td>
                      <td>{pm.group_name || '--'}</td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', color: '#536457' }}>{pm.user_phone || '--'}</td>
                      <td style={{ fontVariantNumeric: 'tabular-nums', color: '#536457' }}>
                        {pm.due_date ? new Date(pm.due_date).toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' }) : t('Current Cycle')}
                      </td>
                      <td>
                        <strong style={{ color: isOverdue ? '#B91C1C' : '#0B140E', fontVariantNumeric: 'tabular-nums' }}>
                          {formatCurrency(pm.amount)}
                        </strong>
                      </td>
                      <td>
                        <span className={`dash-status-pill ${isOverdue ? 'dash-status-overdue' : 'dash-status-pending'}`}>
                          {isOverdue ? t('Overdue ({days}d)', { days: pm.days_overdue || 1 }) : t('Pending')}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className={`dash-action-btn-mini ${isOverdue ? 'danger' : 'subtle'}`}
                          style={{ padding: '5px 12px', fontSize: 11.5 }}
                          onClick={() => navigate(isOverdue ? '/admin/defaulters' : '/admin/reports')}
                        >
                          {isOverdue ? t('Collect') : t('Verify')}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── 7. RECENT TRANSACTIONS / LIVE ACTIVITY STREAM ─── */}
      <div className="dash-panel">
        <div className="dash-panel-header">
          <div className="dash-panel-title-group">
            <span className="dash-panel-icon-wrap">
              <Activity size={15} />
            </span>
            <h3 className="dash-panel-title">{t('Recent Real-Time Collections Feed')}</h3>
          </div>
          <button
            type="button"
            className="dash-panel-action-link"
            onClick={() => navigate('/admin/reports')}
          >
            <span>{t('All Ledger Reports')}</span>
            <ArrowUpRight size={13} />
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="dash-payments-table">
            <thead>
              <tr>
                <th>{t('Subscriber')}</th>
                <th>{t('Chit Scheme')}</th>
                <th>{t('Transaction Amount')}</th>
                <th>{t('Status')}</th>
                <th>{t('Timestamp')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 3 }).map((_, i) => (
                  <tr key={i} className="dash-skeleton-pulse">
                    <td colSpan={5}>
                      <div style={{ height: 22, background: '#F1F4F1', borderRadius: 6 }} />
                    </td>
                  </tr>
                ))
              ) : recentActivities.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '26px', color: '#6B7A6E' }}>
                    {t('No recent payment records logged yet.')}
                  </td>
                </tr>
              ) : (
                recentActivities.slice(0, 6).map((act, idx) => {
                  const initial = String(act.user_name || 'S').charAt(0).toUpperCase();
                  return (
                    <tr key={act.id || idx}>
                      <td>
                        <div className="dash-member-inline">
                          <span className="dash-member-chip">{initial}</span>
                          <strong style={{ color: '#0B140E' }}>{act.user_name || t('Subscriber')}</strong>
                        </div>
                      </td>
                      <td>{act.group_name || t('Chit Group')}</td>
                      <td>
                        <strong style={{ color: '#1B3322', fontVariantNumeric: 'tabular-nums' }}>
                          {formatCurrency(act.amount)}
                        </strong>
                      </td>
                      <td>
                        <span className="dash-status-pill dash-status-paid">
                          {t((act.status || 'PAID').toUpperCase())}
                        </span>
                      </td>
                      <td style={{ color: '#6B7A6E', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
                        {act.updated_at ? new Date(act.updated_at).toLocaleString(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : t('Recently')}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── BROADCAST ANNOUNCEMENT MODAL ─── */}
      {showBroadcastModal && (
        <div className="dash-modal-backdrop" onClick={() => !sendingBroadcast && setShowBroadcastModal(false)}>
          <div className="dash-modal-card" onClick={e => e.stopPropagation()}>
            <div className="dash-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="dash-modal-icon">
                  <Radio size={18} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0B140E' }}>{t('Broadcast Announcement')}</h4>
                  <p style={{ margin: '1px 0 0', fontSize: 12, color: '#6B7A6E' }}>{t('Push instant notice to registered subscribers')}</p>
                </div>
              </div>
              <button
                type="button"
                className="dash-modal-close-btn"
                onClick={() => !sendingBroadcast && setShowBroadcastModal(false)}
                aria-label={t('Close')}
              >
                <X size={17} />
              </button>
            </div>

            {broadcastNotice && (
              <div style={{
                margin: '16px 20px 0',
                padding: '10px 14px',
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
                background: broadcastNotice.type === 'error' ? '#FEF2F2' : '#EBF3ED',
                color: broadcastNotice.type === 'error' ? '#991B1B' : '#1B3322',
                border: `1px solid ${broadcastNotice.type === 'error' ? '#FECACA' : '#C8DEC9'}`
              }}>
                {broadcastNotice.text}
              </div>
            )}

            <form onSubmit={handleSendBroadcast} style={{ padding: '20px' }}>
              <div style={{ marginBottom: 15 }}>
                <label className="dash-modal-label">{t('Target Audience')}</label>
                <select
                  className="dash-modal-input"
                  value={broadcastTargetGroup}
                  onChange={e => setBroadcastTargetGroup(e.target.value)}
                >
                  <option value="">{t('All Registered Subscribers (Global Broadcast)')}</option>
                  {groups.filter(g => g.status?.toLowerCase() === 'ongoing' || g.status?.toLowerCase() === 'active').map(g => (
                    <option key={g.id} value={g.id}>{t('{name} Members', { name: g.name || g.group_name })}</option>
                  ))}
                </select>
              </div>

              <div style={{ marginBottom: 15 }}>
                <label className="dash-modal-label">{t('Announcement Title')}</label>
                <input
                  type="text"
                  className="dash-modal-input"
                  placeholder={t('e.g. Reverse Auction Scheduled for Tomorrow at 6 PM')}
                  value={broadcastTitle}
                  onChange={e => setBroadcastTitle(e.target.value)}
                  required
                />
              </div>

              <div style={{ marginBottom: 20 }}>
                <label className="dash-modal-label">{t('Message Details')}</label>
                <textarea
                  className="dash-modal-input"
                  placeholder={t('Type announcement message details for your subscribers...')}
                  rows={4}
                  value={broadcastMessage}
                  onChange={e => setBroadcastMessage(e.target.value)}
                  style={{ resize: 'vertical' }}
                  required
                />
              </div>

              <div className="dash-modal-footer">
                <button
                  type="button"
                  className="dash-btn-secondary"
                  onClick={() => setShowBroadcastModal(false)}
                  disabled={sendingBroadcast}
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="dash-btn-primary"
                  disabled={sendingBroadcast}
                >
                  {sendingBroadcast ? (
                    <>{t('Sending Broadcast...')}</>
                  ) : (
                    <>
                      <Send size={14} />
                      <span>{t('Send Broadcast')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
