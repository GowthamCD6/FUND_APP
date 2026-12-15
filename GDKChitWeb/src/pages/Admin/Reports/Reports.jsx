import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import {
  RefreshCw as RiRefreshLine, Users as RiGroupLine, Check as RiCheckLine, Clock as RiTimeLine, AlertTriangle as RiAlertLine,
  X as RiCloseLine, Loader2 as RiLoader4Line, Calendar as RiCalendarLine, Search as RiSearchLine,
  History as RiHistoryLine, Pencil as RiEditLine, ChevronRight as RiArrowRightSLine, Info as RiInformationLine,
  FileText as RiFileListLine, CircleDollarSign as RiMoneyDollarCircleLine, ArrowLeft as RiArrowLeftLine,
  ChevronDown as RiChevronDown,
} from 'lucide-react';
import './Reports.css';
import MemberDetailsPanel from './MemberDetails/MemberDetailsPanel.jsx';
import Lottie from 'lottie-react';
import noFileAnimation from '../../../animation/no-file.json';

const LottieComponent = Lottie.default || Lottie;

/* ─── Constants ──────────────────────────────────────────────── */
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const SC = {
  active: '#10B981',
  ongoing: '#10B981',
  completed: '#6B46C1',
  paid: '#10B981',
  pending: '#F59E0B',
  overdue: '#EF4444',
  'not started': '#6B7280',
};
export const scOf = (s) => SC[String(s).toLowerCase()] || '#6B7280';


/* ─── StatusIcon ─────────────────────────────────────────────── */
export const StatusIcon = ({ status, size = 13, color }) => {
  const s = String(status).toLowerCase();
  const Icon = s === 'paid' || s === 'completed' || s === 'active' || s === 'ongoing' ? RiCheckLine
    : s === 'overdue' ? RiAlertLine
      : RiTimeLine;
  return <Icon size={size} color={color || scOf(s)} style={{ verticalAlign: 'middle', flexShrink: 0 }} />;
};

const calculateDaysToNextChit = (groupObj) => {
  const dateStr = groupObj?.startDate || groupObj?.createdDate;
  if (!dateStr) return 0;
  const startDate = new Date(dateStr);
  if (isNaN(startDate.getTime())) return 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const nextChitDate = new Date(today.getFullYear(), today.getMonth(), startDate.getDate());
  if (today > nextChitDate) {
    nextChitDate.setMonth(nextChitDate.getMonth() + 1);
  }
  const diffDays = Math.ceil((nextChitDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
};


const GroupCardSkeleton = () => (
  <div className="gc-card skeleton-pulse" style={{ pointerEvents: 'none' }}>
    <div className="gc-header" style={{ paddingBottom: 10 }}>
      <div style={{ flex: 1 }}>
        <div style={{ width: '60%', height: 16, background: '#e2e8f0', borderRadius: 4, marginBottom: 8 }} />
        <div style={{ width: '30%', height: 12, background: '#e2e8f0', borderRadius: 4 }} />
      </div>
      <div style={{ width: 34, height: 34, background: '#e2e8f0', borderRadius: 6 }} />
    </div>
    <div className="gc-content">
      <div className="gc-info-row" style={{ background: '#f8fafc', border: '1px solid #f1f5f9', padding: '10px 14px', borderRadius: 8, display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ width: '40%', height: 12, background: '#e2e8f0', borderRadius: 4 }} />
        <div style={{ width: '40%', height: 12, background: '#e2e8f0', borderRadius: 4 }} />
      </div>
      <div className="gc-progress-wrap" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ width: '50%', height: 12, background: '#e2e8f0', borderRadius: 4 }} />
          <div style={{ width: '15%', height: 12, background: '#e2e8f0', borderRadius: 4 }} />
        </div>
        <div style={{ height: 6, background: '#e2e8f0', borderRadius: 3 }} />
      </div>
      <div className="gc-footer" style={{ borderTop: '1px solid #f1f5f9', paddingTop: 14, display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ width: '40%', height: 12, background: '#e2e8f0', borderRadius: 4 }} />
        <div style={{ width: '30%', height: 12, background: '#e2e8f0', borderRadius: 4 }} />
      </div>
    </div>
  </div>
);

/* ════════════════════════════════════════════════════════════════
   GROUP CARD  (mirrors ManageGroups card style & layout)
════════════════════════════════════════════════════════════════ */
const GroupCard = ({ group, onViewMembers }) => {
  const { t } = useLanguage();
  const status = String(group.status || 'active').toLowerCase();
  const color = scOf(status);
  const totalCycles = Number(group.duration) || 20;
  const completed = Number(group.completedCycles) || 0;
  const remainingCycles = Math.max(0, totalCycles - completed);
  const pct = Math.min(100, Math.round((completed / totalCycles) * 100));
  const poolValue = Number(group.groupAmount) || 0;
  const monthlyAmount = group.monthlyAmount || (totalCycles > 0 ? Math.round(poolValue / totalCycles) : 0);

  return (
    <div className="gc-card mg-enhanced-card" onClick={() => onViewMembers(group)}>
      {/* Header */}
      <div className="gc-header">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="mg-header-title-row">
            <h3 className="gc-name" style={{ margin: 0 }}>{group.name || t('Untitled')}</h3>
            <span className="mg-days-pill">
              {t('Next Chit: {days} Days', { days: calculateDaysToNextChit(group) })}
            </span>
          </div>
          <div className="mg-header-badges-row">
            <span className="gc-badge mg-status-pill" style={{ background: color }}>
              <StatusIcon status={group.status} size={11} color="#ffffff" />
              <span>{t(String(group.status || 'Active').toUpperCase())}</span>
            </span>
            <span className="mg-month-pill">
              <RiCalendarLine size={11} />
              <span>{group.currentMonthDisplay || (group.duration ? t('1st Month of {duration}', { duration: group.duration }) : t('1st Month'))}</span>
            </span>
          </div>
        </div>
        <button
          className="gc-arrow-btn"
          onClick={(e) => { e.stopPropagation(); onViewMembers(group); }}
          title={t('View Collections & Members')}
        >
          <RiArrowRightSLine size={24} color="#9CA3AF" />
        </button>
      </div>

      {/* Content */}
      <div className="gc-content">
        {/* Financial & Membership Stats Matrix */}
        <div className="mg-card-metrics-grid">
          <div className="mg-metric-item">
            <span className="mg-metric-lbl">
              <RiGroupLine size={13} color="#64748b" /> {t('Enrolled Members')}
            </span>
            <strong className="mg-metric-val">
              {t('{current} / {total} Enrolled', { current: group.currentMembers ?? group.totalMembers ?? 0, total: group.totalMembers || 0 })}
            </strong>
          </div>

          <div className="mg-metric-item">
            <span className="mg-metric-lbl">
              <RiMoneyDollarCircleLine size={13} color="#64748b" /> {t('Monthly Share')}
            </span>
            <strong className="mg-metric-val">{formatCurrency(monthlyAmount)}{t('/mo')}</strong>
          </div>

          <div className="mg-metric-item">
            <span className="mg-metric-lbl">
              <RiMoneyDollarCircleLine size={13} color="#10b981" /> {t('Pool Value')}
            </span>
            <strong className="mg-metric-val" style={{ color: '#0f172a' }}>{formatCurrency(poolValue)}</strong>
          </div>

          <div className="mg-metric-item">
            <span className="mg-metric-lbl">
              <RiTimeLine size={13} color="#64748b" /> {t('Duration')}
            </span>
            <strong className="mg-metric-val">{t('{count} Months', { count: totalCycles })}</strong>
          </div>
        </div>

        {/* Progress bar */}
        <div className="gc-progress-wrap" style={{ marginTop: 14, marginBottom: 14 }}>
          <div className="gc-progress-hd">
            <span className="gc-progress-txt">{t('{completed}/{total} Cycles ({remaining} left)', { completed, total: totalCycles, remaining: remainingCycles })}</span>
            <span className="gc-progress-pct" style={{ color }}>{pct}%</span>
          </div>
          <div className="gc-bar">
            <div className="gc-bar-fill" style={{ width: `${pct}%`, background: color }} />
          </div>
        </div>

        {/* Footer */}
        <div className="gc-footer" style={{ paddingTop: 12 }}>
          <span className="gc-date" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <RiCalendarLine size={13} color="#64748b" />
            {status === 'completed'
              ? t('Completed: {date}', { date: formatDate(group.completedDate || group.endDate) })
              : t('Start: {date}', { date: formatDate(group.startDate) })}
          </span>
          <span className="gc-collected">
            {t('{amount} collected', { amount: formatCurrency(group.collectedAmount || 0) })}
          </span>
        </div>
      </div>
    </div>
  );
};

/* ════════════════════════════════════════════════════════════════
   MAIN REPORTS PAGE
════════════════════════════════════════════════════════════════ */
const Reports = () => {
  const { t } = useLanguage();
  const location = useLocation();
  const [groups, setGroups] = useState([]);
  const [apiStatus, setApiStatus] = useState('loading');
  const [activeTab, setActiveTab] = useState('active');
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [groupMembers, setGroupMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const loadGroups = useCallback(async () => {
    try {
      setApiStatus('loading');
      // Fetch comprehensive reporting group stats with real-time collected amounts
      let res = await makeRequest('/admin/reports/groups');
      let data = await safeJson(res);
      
      if (!res.ok || !data?.success) {
        // Fallback to groups API if needed
        res = await makeRequest('/admin/groups/getGroups');
        data = await safeJson(res);
      }
      
      if (!res.ok || !data?.success) throw new Error();
      const mapped = (data.data || []).map(g => ({
        id: g.id,
        name: g.name || g.group_name || 'Untitled',
        groupCode: g.groupCode || g.group_code || '',
        status: String(g.status || 'Not Started').toLowerCase(),
        totalMembers: Number(g.totalMembers ?? g.total_members ?? 0),
        currentMembers: Number(g.currentMembers ?? g.current_members ?? g.enrolledMembers ?? g.totalMembers ?? g.total_members ?? 0),
        completedCycles: g.completedCycles || 0,
        duration: g.duration || g.totalCycles || 20,
        groupAmount: g.groupAmount || g.group_amount || 0,
        monthlyAmount: g.monthlyAmount || 0,
        startDate: g.startDate || g.start_date,
        endDate: g.endDate || g.end_date,
        createdDate: g.createdDate || g.created_at,
        completedDate: g.completedDate,
        currentMonthDisplay: g.currentMonthDisplay || '',
        collectedAmount: Number(g.collectedAmount || g.collected_amount || 0),
      }));
      setGroups(mapped);
      setApiStatus('ready');
    } catch {
      setGroups([]);
      setApiStatus('error');
    }
  }, []);

  useEffect(() => { loadGroups(); }, [loadGroups]);

  const openGroupMembers = useCallback(async (group) => {
    setSelectedGroup(group);
  }, []);

  // Auto-open group if redirected with groupId or groupName in location state
  useEffect(() => {
    if (location.state?.groupId && groups.length > 0) {
      const target = groups.find(g => String(g.id) === String(location.state.groupId) || (g.name && g.name.toLowerCase() === String(location.state.groupName || '').toLowerCase()));
      if (target) {
        openGroupMembers(target);
      }
    } else if (location.state?.groupName && groups.length > 0) {
      const target = groups.find(g => g.name && g.name.toLowerCase() === String(location.state.groupName).toLowerCase());
      if (target) {
        openGroupMembers(target);
      }
    }
  }, [location.state, groups, openGroupMembers]);

  const counts = useMemo(() => ({
    all: groups.length,
    active: groups.filter(g => g.status === 'active' || g.status === 'ongoing').length,
    completed: groups.filter(g => g.status === 'completed').length,
    notStarted: groups.filter(g => g.status.includes('not') || g.status === 'not started').length,
  }), [groups]);

  const filtered = useMemo(() => {
    let list = groups;
    if (activeTab === 'active') list = groups.filter(g => g.status === 'active' || g.status === 'ongoing');
    else if (activeTab === 'completed') list = groups.filter(g => g.status === 'completed');
    else if (activeTab === 'not-started') list = groups.filter(g => g.status.includes('not') || g.status === 'not started');

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(g => 
        g.name.toLowerCase().includes(q) || 
        String(g.id).toLowerCase().includes(q)
      );
    }
    return list;
  }, [groups, activeTab, searchQuery]);

  const TABS = [
    { key: 'all', label: t('All ({count})', { count: counts.all }) },
    { key: 'active', label: t('Active ({count})', { count: counts.active }) },
    { key: 'completed', label: t('Completed ({count})', { count: counts.completed }) },
    { key: 'not-started', label: t('Not Started ({count})', { count: counts.notStarted }) },
  ];

  return (
    <div className="rn-page">


      {selectedGroup ? (
        <MemberDetailsPanel
          group={selectedGroup}
          onClose={() => { setSelectedGroup(null); }}
          onRefreshParent={loadGroups}
        />
      ) : (
        <>
          {/* ── Page Header & Action Bar Container ── */}
          <div className="reports-header-container">

            {/* Attached Action Bar (Tabs, Dropdowns, Action Button) */}
            <div className="reports-toolbar-row">
              {/* Tab Bar */}
              <div className="reports-tabs-wrapper">
                {TABS.map(tab => (
                  <button
                    key={tab.key}
                    className={`reports-tab-btn ${activeTab === tab.key ? 'active' : ''}`}
                    onClick={() => {
                      setActiveTab(tab.key);
                      setSearchQuery(''); // Reset search on tab change
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Search & Action Button */}
              <div className="reports-filters-wrapper">
                {/* Search Bar */}
                <div className="reports-search-container">
                  <RiSearchLine className="reports-search-icon" size={16} />
                  <input
                    type="text"
                    className="reports-search-input"
                    placeholder={t('Search groups...')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      className="reports-search-clear"
                      onClick={() => setSearchQuery('')}
                      title={t('Clear search')}
                    >
                      <RiCloseLine size={14} />
                    </button>
                  )}
                </div>

                {/* Refresh Button */}
                <button
                  className="reports-refresh-btn"
                  onClick={loadGroups}
                  title={t('Refresh')}
                >
                  <RiRefreshLine
                    size={16}
                    className={apiStatus === 'loading' ? 'spin-anim' : ''}
                  />
                  <span>{t('Refresh')}</span>
                </button>

              </div>
            </div>
          </div>

          {/* ── Content (Card Grid View) ── */}
          {apiStatus === 'loading' ? (
            <div className="rn-list">
              {Array.from({ length: 6 }).map((_, i) => (
                <GroupCardSkeleton key={i} />
              ))}
            </div>
          ) : apiStatus === 'error' ? (
            <div className="rn-empty">
              <RiAlertLine size={48} color="var(--danger)" style={{ marginBottom: 14 }} />
              <h3>{t('Failed to Load')}</h3>
              <p>{t('Could not fetch groups from the server.')}</p>
              <button className="rn-primary" style={{ marginTop: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={loadGroups}>
                <RiRefreshLine size={15} /> {t('Retry')}
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: 340, padding: '32px 0', textAlign: 'center' }}>
              <LottieComponent 
                animationData={noFileAnimation} 
                loop={true} 
                style={{ width: 220, height: 220 }} 
              />
              <h3 style={{ margin: '12px 0 6px', fontSize: '16px', fontWeight: 700, color: '#030712' }}>{t('No groups found')}</h3>
              <p style={{ margin: 0, fontSize: '13px', color: '#334155', fontWeight: 500 }}>
                {activeTab === 'all'
                  ? t('No groups available yet.')
                  : activeTab === 'active'
                    ? t('No active groups available yet.')
                    : activeTab === 'completed'
                      ? t('No completed groups available yet.')
                      : t('No not started groups available yet.')}
              </p>
            </div>
          ) : (
            <div className="rn-list">
              {filtered.map(g => (
                <GroupCard key={g.id} group={g} onViewMembers={openGroupMembers} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default Reports;
