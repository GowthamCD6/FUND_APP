import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { formatCurrency } from '../../../utils/formatters.js';
import {
  Layers,
  Calculator,
  BarChart3,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Download,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronRight,
  Building2,
  Users,
  Coins,
  Percent,
  Calendar,
  X,
  Eye,
  Sliders,
  PieChart,
  HelpCircle,
  RotateCcw,
  Award
} from 'lucide-react';
import './MonthlyCollections.css';

const PRESETS = [
  { label: '₹1,00,000 • 20M', amount: 100000, duration: 20, members: 20, discount: 20000 },
  { label: '₹2,50,000 • 25M', amount: 250000, duration: 25, members: 25, discount: 50000 },
  { label: '₹5,00,000 • 20M', amount: 500000, duration: 20, members: 20, discount: 100000 },
  { label: '₹10,00,000 • 25M', amount: 1000000, duration: 25, members: 25, discount: 200000 },
  { label: '₹25,00,000 • 50M', amount: 2500000, duration: 50, members: 50, discount: 500000 },
];

const DEFAULT_CALC_INPUTS = {
  groupAmount: 500000,
  duration: 20,
  totalMembers: 20,
  auctionDiscount: 100000,
  commissionRate: 5,
  expectedCollectionRate: 100
};

const escapeCsvCell = (value) => {
  const str = String(value ?? '');
  return `"${str.replace(/"/g, '""')}"`;
};

const downloadCsvRows = (filename, rows) => {
  if (!rows || rows.length === 0) return;
  const csv = rows.map(row => row.map(escapeCsvCell).join(',')).join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

// ── Skeleton Components ──
const KpiSkeletonGrid = () => (
  <div className="mc-kpi-grid" aria-label="Loading analytics overview">
    {Array.from({ length: 4 }).map((_, i) => (
      <div key={i} className="mc-skel-card">
        <div className="mc-kpi-top">
          <span className="mc-skel" style={{ width: '58%', height: 12 }} />
          <span className="mc-skel" style={{ width: 34, height: 34, borderRadius: 9 }} />
        </div>
        <span className="mc-skel" style={{ width: '48%', height: 28, margin: '4px 0' }} />
        <div className="mc-kpi-meta">
          <span className="mc-skel" style={{ width: 80, height: 18, borderRadius: 6 }} />
          <span className="mc-skel" style={{ width: 110, height: 12 }} />
        </div>
      </div>
    ))}
  </div>
);

const GroupSelectorSkeleton = () => (
  <div className="mc-chit-selector-card" aria-label="Loading chit groups">
    <div className="mc-selector-header">
      <div className="mc-selector-left">
        <span className="mc-skel" style={{ width: 170, height: 16 }} />
        <div className="mc-group-chips">
          {Array.from({ length: 3 }).map((_, i) => (
            <span key={i} className="mc-skel" style={{ width: 130, height: 32, borderRadius: 8 }} />
          ))}
        </div>
      </div>
    </div>
    <div className="mc-group-banner">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
        <span className="mc-skel" style={{ width: 180, height: 18 }} />
        <span className="mc-skel" style={{ width: '70%', maxWidth: 420, height: 14 }} />
      </div>
      <span className="mc-skel" style={{ width: 130, height: 34, borderRadius: 8 }} />
    </div>
  </div>
);

const TableSkeletonRows = ({ columns = 12, rows = 6 }) => (
  <>
    {Array.from({ length: rows }).map((_, rIdx) => (
      <tr key={rIdx} style={{ pointerEvents: 'none' }}>
        {Array.from({ length: columns }).map((__, cIdx) => (
          <td key={cIdx}>
            <span
              className={`mc-skel ${cIdx === columns - 2 ? 'mc-skel-pill' : ''}`}
              style={{
                width: cIdx === 0 ? 115 : cIdx === columns - 1 ? 88 : 64,
                height: cIdx === columns - 1 ? 26 : 14
              }}
            />
          </td>
        ))}
      </tr>
    ))}
  </>
);

const MonthlyCollections = () => {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState('respective'); // 'respective' | 'cumulative' | 'calculator'

  // Loading & Error states
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingData, setLoadingData] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Overview metrics & Groups
  const [overview, setOverview] = useState(null);
  const [groupsList, setGroupsList] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [selectedYear, setSelectedYear] = useState('');
  const [groupDetails, setGroupDetails] = useState(null);

  // Cumulative data & expanded row
  const [cumulativeMonths, setCumulativeMonths] = useState([]);
  const [expandedCumPeriod, setExpandedCumPeriod] = useState(null);

  // Search & Status Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'FULLY_COLLECTED' | 'PARTIAL' | 'PENDING'

  // Member drilldown modal state
  const [subscriberModalPeriod, setSubscriberModalPeriod] = useState(null);
  const [modalSearch, setModalSearch] = useState('');
  const [modalStatusFilter, setModalStatusFilter] = useState('all'); // 'all' | 'paid' | 'pending'

  // Interactive Calculator State
  const [calcInputs, setCalcInputs] = useState(DEFAULT_CALC_INPUTS);
  const [calcSourceLabel, setCalcSourceLabel] = useState('');

  // Race-guard refs for async fetches
  const groupReqRef = useRef(0);
  const cumReqRef = useRef(0);

  // ── 1. Fetch High-Level Overview & Groups List ──
  const fetchInitialData = useCallback(async () => {
    try {
      const [resOverview, resGroups] = await Promise.all([
        makeRequest('/admin/collections/analytics/overview'),
        makeRequest('/admin/collections/analytics/groups-list')
      ]);

      const [dataOverview, dataGroups] = await Promise.all([
        safeJson(resOverview),
        safeJson(resGroups)
      ]);

      setErrorMsg('');

      if (!dataOverview?.success && !dataGroups?.success) {
        setErrorMsg(dataOverview?.message || dataGroups?.message || 'Failed to load analytics data.');
      }

      if (dataOverview?.success) {
        setOverview(dataOverview.data);
      }

      if (dataGroups?.success && Array.isArray(dataGroups.data)) {
        setGroupsList(dataGroups.data);
        setSelectedGroupId(prev => {
          if (prev && dataGroups.data.some(g => g.id === Number(prev))) {
            return prev;
          }
          return dataGroups.data.length > 0 ? dataGroups.data[0].id : null;
        });
        if (dataGroups.data.length === 0) {
          setLoadingData(false);
        }
      }
    } catch (err) {
      console.error('Failed to load initial collections analytics:', err);
      setErrorMsg('Failed to fetch collections overview. Please check server connectivity.');
      setLoadingData(false);
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) fetchInitialData();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchInitialData]);

  // ── 2. Fetch Tab Specific Data ──
  const fetchGroupDetails = useCallback(async (groupId, year = '') => {
    if (!groupId) return;
    const reqId = ++groupReqRef.current;
    try {
      const url = `/admin/collections/analytics/group-monthly?groupId=${groupId}${year ? `&year=${year}` : ''}`;
      const res = await makeRequest(url);
      const data = await safeJson(res);
      if (reqId !== groupReqRef.current) return;

      if (data?.success) {
        setErrorMsg('');
        setGroupDetails(data.data);
      } else {
        setErrorMsg(data?.message || 'Failed to load group monthly collections');
      }
    } catch (err) {
      if (reqId !== groupReqRef.current) return;
      console.error('Group monthly fetch error:', err);
      setErrorMsg('Network error fetching respective chit details');
    } finally {
      if (reqId === groupReqRef.current) {
        setLoadingData(false);
      }
    }
  }, []);

  const fetchCumulativeData = useCallback(async (year = '') => {
    const reqId = ++cumReqRef.current;
    try {
      const url = `/admin/collections/analytics/cumulative-monthly${year ? `?year=${year}` : ''}`;
      const res = await makeRequest(url);
      const data = await safeJson(res);
      if (reqId !== cumReqRef.current) return;

      if (data?.success) {
        setErrorMsg('');
        setCumulativeMonths(data.data || []);
      } else {
        setErrorMsg(data?.message || 'Failed to load cumulative collections');
      }
    } catch (err) {
      if (reqId !== cumReqRef.current) return;
      console.error('Cumulative fetch error:', err);
      setErrorMsg('Network error fetching cumulative chit cashflow');
    } finally {
      if (reqId === cumReqRef.current) {
        setLoadingData(false);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      if (activeTab === 'respective' && selectedGroupId) {
        fetchGroupDetails(selectedGroupId, selectedYear);
      } else if (activeTab === 'cumulative') {
        fetchCumulativeData(selectedYear);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, selectedGroupId, selectedYear, fetchGroupDetails, fetchCumulativeData]);

  // ── 3. Reactive Calculator Engine ──
  const calcResult = useMemo(() => {
    const gAmount = Math.max(1000, Number(calcInputs.groupAmount) || 0);
    const dur = Math.max(1, Number(calcInputs.duration) || 1);
    const members = Math.max(1, Number(calcInputs.totalMembers) || dur);
    const maxDiscount = Math.round(gAmount * 0.4);
    const disc = Math.max(0, Math.min(maxDiscount, Number(calcInputs.auctionDiscount) || 0));
    const commRate = Math.max(0, Math.min(10, Number(calcInputs.commissionRate) || 0));
    const realization = Math.max(1, Math.min(100, Number(calcInputs.expectedCollectionRate) || 100));

    const baseInstallment = Math.round(gAmount / dur);
    const foremanCommission = Math.round(gAmount * (commRate / 100));
    const totalCycleCommission = foremanCommission * dur;
    const dividendPool = Math.max(0, disc - foremanCommission);
    const dividendPerMember = members > 0 ? Math.round(dividendPool / members) : 0;
    const netInstallmentPerMember = Math.max(0, baseInstallment - dividendPerMember);
    const savingsPercent = baseInstallment > 0 ? Math.round((dividendPerMember / baseInstallment) * 1000) / 10 : 0;

    const grossTotalCollection = baseInstallment * members;
    const netTotalExpectedCollection = netInstallmentPerMember * members;
    const projectedCollectionInflow = Math.round(netTotalExpectedCollection * (realization / 100));
    const projectedShortfall = Math.max(0, netTotalExpectedCollection - projectedCollectionInflow);
    const prizeMoneyDisbursed = gAmount - disc;
    const netSurplus = projectedCollectionInflow - prizeMoneyDisbursed;

    return {
      maxDiscount,
      clampedDiscount: disc,
      baseInstallment,
      foremanCommission,
      totalCycleCommission,
      dividendPool,
      dividendPerMember,
      netInstallmentPerMember,
      savingsPercent,
      grossTotalCollection,
      netTotalExpectedCollection,
      projectedCollectionInflow,
      projectedShortfall,
      prizeMoneyDisbursed,
      netSurplus,
      realization
    };
  }, [calcInputs]);

  const handleGroupAmountChange = (rawVal) => {
    const nextAmount = Math.max(1000, Number(rawVal) || 0);
    const maxDisc = Math.round(nextAmount * 0.4);
    setCalcSourceLabel('');
    setCalcInputs(prev => ({
      ...prev,
      groupAmount: nextAmount,
      auctionDiscount: Math.min(prev.auctionDiscount, maxDisc)
    }));
  };

  const applyPreset = (preset) => {
    setCalcSourceLabel(preset.label);
    setCalcInputs({
      groupAmount: preset.amount,
      duration: preset.duration,
      totalMembers: preset.members,
      auctionDiscount: preset.discount,
      commissionRate: 5,
      expectedCollectionRate: 100
    });
  };

  const populateFromGroup = (g) => {
    if (!g) return;
    const dur = Number(g.duration) || 20;
    const amt = Number(g.amount || g.groupAmount) || 100000;
    const members = Number(g.totalMembers) || dur;
    // Use latest recorded auction discount if inspecting currently selected group, else 20%
    const latestMonthWithDiscount =
      groupDetails?.group?.id === g.id
        ? (groupDetails.months || []).find(m => m.discountAmount > 0)
        : null;
    const defaultDiscount = latestMonthWithDiscount
      ? Math.min(Math.round(amt * 0.4), latestMonthWithDiscount.discountAmount)
      : Math.round(amt * 0.2);

    setCalcSourceLabel(`Loaded from ${g.name}`);
    setCalcInputs(prev => ({
      ...prev,
      groupAmount: amt,
      duration: dur,
      totalMembers: members,
      auctionDiscount: defaultDiscount
    }));
    setActiveTab('calculator');
  };

  // ── Refresh Handler ──
  const handleRefresh = async () => {
    setRefreshing(true);
    setLoadingOverview(true);
    setLoadingData(true);
    setErrorMsg('');
    await fetchInitialData();
    if (activeTab === 'respective' && selectedGroupId) {
      await fetchGroupDetails(selectedGroupId, selectedYear);
    } else if (activeTab === 'cumulative') {
      await fetchCumulativeData(selectedYear);
    } else {
      setLoadingData(false);
    }
    setRefreshing(false);
  };

  const handleSelectTab = (tab) => {
    if (tab !== activeTab && (tab === 'respective' || tab === 'cumulative')) {
      setLoadingData(true);
    }
    setActiveTab(tab);
  };

  const handleSelectGroup = (groupId) => {
    if (Number(selectedGroupId) !== Number(groupId)) {
      setLoadingData(true);
    }
    setSelectedGroupId(groupId);
    setStatusFilter('all');
  };

  const handleYearChange = (nextYear) => {
    setLoadingData(true);
    setSelectedYear(nextYear);
  };

  // Dynamic Year Options from DB
  const yearOptions = useMemo(() => {
    const yearSet = new Set(overview?.availableYears || []);
    (groupDetails?.months || []).forEach(m => m.year && yearSet.add(Number(m.year)));
    cumulativeMonths.forEach(m => m.year && yearSet.add(Number(m.year)));
    if (selectedYear) yearSet.add(Number(selectedYear));
    if (yearSet.size === 0) yearSet.add(new Date().getFullYear());
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [overview, groupDetails, cumulativeMonths, selectedYear]);

  // Filtered rows for Respective Chit tab
  const filteredRespectiveMonths = useMemo(() => {
    const months = groupDetails?.months || [];
    const q = searchQuery.trim().toLowerCase();
    return months.filter(m => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.monthName.toLowerCase().includes(q) ||
        m.period.includes(q) ||
        m.year.toString().includes(q) ||
        m.status.toLowerCase().includes(q) ||
        (m.winner?.name || '').toLowerCase().includes(q)
      );
    });
  }, [groupDetails, searchQuery, statusFilter]);

  const respectiveTotals = useMemo(() => {
    return filteredRespectiveMonths.reduce(
      (acc, m) => ({
        discount: acc.discount + (m.discountAmount || 0),
        commission: acc.commission + (m.commissionAmount || 0),
        collected: acc.collected + (m.collectedInflow || 0),
        pending: acc.pending + (m.pendingInflow || 0),
        expected: acc.expected + (m.expectedInflow || 0),
        paidCount: acc.paidCount + (m.paidCount || 0),
        pendingCount: acc.pendingCount + (m.pendingCount || 0)
      }),
      { discount: 0, commission: 0, collected: 0, pending: 0, expected: 0, paidCount: 0, pendingCount: 0 }
    );
  }, [filteredRespectiveMonths]);

  // Filtered rows for Cumulative tab
  const filteredCumulativeMonths = useMemo(() => {
    const list = cumulativeMonths || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(m =>
      m.monthName.toLowerCase().includes(q) ||
      m.period.includes(q) ||
      m.year.toString().includes(q) ||
      (m.groups || []).some(g => g.groupName.toLowerCase().includes(q))
    );
  }, [cumulativeMonths, searchQuery]);

  const cumulativeTotals = useMemo(() => {
    return filteredCumulativeMonths.reduce(
      (acc, m) => ({
        expected: acc.expected + (m.expectedAmount || 0),
        dividends: acc.dividends + (m.totalDiscount || 0),
        collected: acc.collected + (m.collectedAmount || 0),
        pending: acc.pending + (m.pendingAmount || 0),
        commission: acc.commission + (m.totalCommission || 0),
        paidCount: acc.paidCount + (m.paidCount || 0),
        pendingCount: acc.pendingCount + (m.pendingCount || 0)
      }),
      { expected: 0, dividends: 0, collected: 0, pending: 0, commission: 0, paidCount: 0, pendingCount: 0 }
    );
  }, [filteredCumulativeMonths]);

  // Active group object merged with fetched groupDetails
  const currentGroup = useMemo(() => {
    const fromList = groupsList.find(g => g.id === Number(selectedGroupId));
    const fromDetails = groupDetails?.group?.id === Number(selectedGroupId) ? groupDetails.group : null;
    if (!fromList && !fromDetails) return null;
    return {
      ...fromList,
      ...fromDetails,
      amount: fromDetails?.groupAmount ?? fromList?.amount ?? 0
    };
  }, [groupsList, selectedGroupId, groupDetails]);

  const currentGroupSummary = useMemo(() => {
    if (groupDetails?.group?.id === Number(selectedGroupId) && groupDetails?.summary) {
      return groupDetails.summary;
    }
    if (currentGroup) {
      return {
        totalCollected: currentGroup.totalCollected || 0,
        totalPending: currentGroup.totalPending || 0,
        collectionEfficiency: currentGroup.efficiencyRate || 0
      };
    }
    return null;
  }, [groupDetails, selectedGroupId, currentGroup]);

  // Modal filtered subscribers
  const modalSubscribers = useMemo(() => {
    if (!subscriberModalPeriod?.subscribers) return [];
    const q = modalSearch.trim().toLowerCase();
    return subscriberModalPeriod.subscribers.filter(s => {
      if (modalStatusFilter === 'paid' && s.status !== 'paid') return false;
      if (modalStatusFilter === 'pending' && s.status === 'paid') return false;
      if (!q) return true;
      return (
        (s.name || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.receiptNumber || '').toLowerCase().includes(q)
      );
    });
  }, [subscriberModalPeriod, modalSearch, modalStatusFilter]);

  const openSubscriberModal = (monthPeriod) => {
    setModalSearch('');
    setModalStatusFilter('all');
    setSubscriberModalPeriod(monthPeriod);
  };

  // ── Export CSV ──
  const exportToCSV = () => {
    if (activeTab === 'respective' && filteredRespectiveMonths.length > 0) {
      const filename = `${(currentGroup?.name || 'Chit').replace(/\s+/g, '_')}_Monthly_Collections.csv`;
      const rows = [
        ['Period', 'Year', 'Month', 'Auction Winner', 'Base Installment', 'Auction Discount', 'Commission', 'Dividend/Member', 'Net Payable', 'Expected Inflow', 'Collected Inflow', 'Pending Inflow', 'Efficiency %', 'Paid Count', 'Pending Count', 'Status'],
        ...filteredRespectiveMonths.map(m => [
          m.period,
          m.year,
          m.monthName,
          m.winner?.name || '—',
          m.baseInstallment,
          m.discountAmount,
          m.commissionAmount,
          m.dividendPerMember,
          m.netPayablePerMember,
          m.expectedInflow,
          m.collectedInflow,
          m.pendingInflow,
          `${m.efficiency}%`,
          m.paidCount,
          m.pendingCount,
          m.status
        ])
      ];
      downloadCsvRows(filename, rows);
    } else if (activeTab === 'cumulative' && filteredCumulativeMonths.length > 0) {
      const filename = `Cumulative_Overall_Chit_Collections${selectedYear ? `_${selectedYear}` : ''}.csv`;
      const rows = [
        ['Period', 'Year', 'Month', 'Active Chits Count', 'Gross Expected', 'Dividends Distributed', 'Collected Amount', 'Pending Amount', 'Realization %', 'Paid Records', 'Pending Records', 'Foreman Commission'],
        ...filteredCumulativeMonths.map(m => [
          m.period,
          m.year,
          m.monthName,
          m.activeGroupsCount,
          m.expectedAmount,
          m.totalDiscount,
          m.collectedAmount,
          m.pendingAmount,
          `${m.collectionRate}%`,
          m.paidCount,
          m.pendingCount,
          m.totalCommission
        ])
      ];
      downloadCsvRows(filename, rows);
    } else if (activeTab === 'calculator' && calcResult) {
      const rows = [
        ['Parameter', 'Value'],
        ['Chit Pool Value', calcInputs.groupAmount],
        ['Duration (Months)', calcInputs.duration],
        ['Total Members', calcInputs.totalMembers],
        ['Auction Discount', calcResult.clampedDiscount],
        ['Foreman Commission Rate (%)', `${calcInputs.commissionRate}%`],
        ['Foreman Commission Earned', calcResult.foremanCommission],
        ['Total Cycle Commission Projection', calcResult.totalCycleCommission],
        ['Total Dividend Pool', calcResult.dividendPool],
        ['Dividend per Member', calcResult.dividendPerMember],
        ['Net Monthly Installment per Member', calcResult.netInstallmentPerMember],
        ['Net Expected Inflow', calcResult.netTotalExpectedCollection],
        ['Prize Money Disbursed', calcResult.prizeMoneyDisbursed],
        ['Projected Realization Rate', `${calcInputs.expectedCollectionRate}%`],
        ['Projected Collection Inflow', calcResult.projectedCollectionInflow],
        ['Projected Shortfall', calcResult.projectedShortfall],
        ['Foreman Net Cash Buffer', calcResult.netSurplus]
      ];
      downloadCsvRows('Chit_Revenue_Calculator_Model.csv', rows);
    }
  };

  const exportModalSubscribersCsv = () => {
    if (!subscriberModalPeriod) return;
    const filename = `${(currentGroup?.name || 'Chit').replace(/\s+/g, '_')}_${subscriberModalPeriod.monthName}_${subscriberModalPeriod.year}_Subscribers.csv`;
    const rows = [
      ['Subscriber Name', 'Phone Number', 'Amount Due', 'Status', 'Payment Mode', 'Paid Date', 'Receipt Number'],
      ...modalSubscribers.map(s => [
        s.name,
        s.phone,
        s.amount,
        s.status,
        s.paymentMethod,
        s.paidDate || '—',
        s.receiptNumber
      ])
    ];
    downloadCsvRows(filename, rows);
  };

  const canExport =
    (activeTab === 'respective' && filteredRespectiveMonths.length > 0) ||
    (activeTab === 'cumulative' && filteredCumulativeMonths.length > 0) ||
    activeTab === 'calculator';

  return (
    <div className="mc-page">
      {/* ── 1. Top Executive Banner ── */}
      <div className="mc-header-banner">
        <div className="mc-header-left">
          <div className="mc-header-icon-wrap">
            <Calculator size={22} strokeWidth={2.2} />
          </div>
          <div>
            <div className="mc-title-row">
              <h1 className="mc-header-title">Monthly Collections & Cumulative Analytics</h1>
              <span className="mc-badge-live">
                <span className="mc-live-dot" />
                Live Central Ledger
              </span>
            </div>
            <p className="mc-header-subtitle">
              Cycle-by-cycle collections, multi-chit cashflow rollups, and Chit Funds Act yield simulations.
            </p>
          </div>
        </div>

        <div className="mc-header-actions">
          <button
            type="button"
            className="mc-btn-secondary"
            onClick={handleRefresh}
            disabled={refreshing}
            title="Refresh database records"
          >
            <RefreshCw size={14} className={refreshing ? 'mc-spin' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            className="mc-btn-primary"
            onClick={exportToCSV}
            disabled={!canExport}
            title="Export active view to CSV"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* ── Error Banner ── */}
      {errorMsg && (
        <div className="mc-error-banner" role="alert">
          <div className="mc-error-left">
            <AlertTriangle size={16} />
            <span>{errorMsg}</span>
          </div>
          <div className="mc-error-actions">
            <button type="button" className="mc-btn-retry" onClick={handleRefresh}>
              Retry
            </button>
            <button
              type="button"
              className="mc-modal-close"
              onClick={() => setErrorMsg('')}
              aria-label="Dismiss error"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ── 2. Executive KPI Cards (with Skeleton Loader) ── */}
      {loadingOverview ? (
        <KpiSkeletonGrid />
      ) : (
        <div className="mc-kpi-grid">
          <div className="mc-kpi-card accent-green">
            <div className="mc-kpi-top">
              <span className="mc-kpi-label">Cumulative Pool Turnover</span>
              <div className="mc-kpi-icon-wrap green">
                <Building2 size={17} />
              </div>
            </div>
            <div className="mc-kpi-value">{formatCurrency(overview?.totalPoolValue || 0)}</div>
            <div className="mc-kpi-meta">
              <span className="mc-kpi-tag green">{overview?.activeGroups || 0} Active Pools</span>
              <span className="mc-kpi-subtext">
                {overview?.totalGroups || 0} groups • {overview?.totalSubscribers || 0} subscribers
              </span>
            </div>
          </div>

          <div className="mc-kpi-card accent-emerald">
            <div className="mc-kpi-top">
              <span className="mc-kpi-label">Total Realized Collections</span>
              <div className="mc-kpi-icon-wrap emerald">
                <Coins size={17} />
              </div>
            </div>
            <div className="mc-kpi-value text-emerald">
              {formatCurrency(overview?.totalCollected || 0)}
            </div>
            <div className="mc-kpi-meta">
              <span className="mc-kpi-tag emerald">{overview?.efficiencyRate || 0}% Realized</span>
              <span className="mc-kpi-subtext">
                of {formatCurrency(overview?.totalInflowExpected || 0)} expected
              </span>
            </div>
          </div>

          <div className="mc-kpi-card accent-amber">
            <div className="mc-kpi-top">
              <span className="mc-kpi-label">Outstanding Inflow Dues</span>
              <div className="mc-kpi-icon-wrap amber">
                <Clock size={17} />
              </div>
            </div>
            <div className="mc-kpi-value text-amber">
              {formatCurrency(overview?.totalPending || 0)}
            </div>
            <div className="mc-kpi-meta">
              <span className="mc-kpi-tag amber">
                {(overview?.totalPending || 0) > 0 ? 'Pending Cycles' : 'All Clear'}
              </span>
              <span className="mc-kpi-subtext">Uncollected ledger balance</span>
            </div>
          </div>

          <div className="mc-kpi-card accent-purple">
            <div className="mc-kpi-top">
              <span className="mc-kpi-label">Foreman Commission Yield</span>
              <div className="mc-kpi-icon-wrap purple">
                <TrendingUp size={17} />
              </div>
            </div>
            <div className="mc-kpi-value text-purple">
              {formatCurrency(overview?.totalCommissionEarned || 0)}
            </div>
            <div className="mc-kpi-meta">
              <span className="mc-kpi-tag purple">5% Act Directives</span>
              <span className="mc-kpi-subtext">
                Dividends: {formatCurrency(overview?.totalDividendsDistributed || 0)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── 3. Tab Switcher Navigation & Dynamic Filters ── */}
      <div className="mc-nav-tabs-wrap">
        <div className="mc-nav-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'respective'}
            className={`mc-tab-btn ${activeTab === 'respective' ? 'active' : ''}`}
            onClick={() => handleSelectTab('respective')}
          >
            <Layers size={15} />
            <span>Respective Chit Ledger</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cumulative'}
            className={`mc-tab-btn ${activeTab === 'cumulative' ? 'active' : ''}`}
            onClick={() => handleSelectTab('cumulative')}
          >
            <BarChart3 size={15} />
            <span>Cumulative Turnover</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calculator'}
            className={`mc-tab-btn ${activeTab === 'calculator' ? 'active' : ''}`}
            onClick={() => handleSelectTab('calculator')}
          >
            <Calculator size={15} />
            <span>Revenue & Yield Calculator</span>
          </button>
        </div>

        {activeTab !== 'calculator' && (
          <div className="mc-tab-toolbar">
            <div className="mc-select-wrap">
              <Calendar size={14} className="mc-select-icon" />
              <select
                aria-label="Filter by year"
                value={selectedYear}
                onChange={(e) => handleYearChange(e.target.value)}
                className="mc-select"
              >
                <option value="">All Years</option>
                {yearOptions.map(yr => (
                  <option key={yr} value={String(yr)}>{yr}</option>
                ))}
              </select>
            </div>

            <div className="mc-search-wrap">
              <Search size={14} className="mc-search-icon" />
              <input
                type="text"
                placeholder={activeTab === 'cumulative' ? 'Search period or chit...' : 'Search month, winner or status...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="mc-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="mc-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── 4. TAB 1: RESPECTIVE CHIT MONTHLY LEDGER ── */}
      {activeTab === 'respective' && (
        <div className="mc-tab-content">
          {loadingOverview ? (
            <GroupSelectorSkeleton />
          ) : (
            <div className="mc-chit-selector-card">
              <div className="mc-selector-header">
                <div className="mc-selector-left">
                  <div className="mc-selector-title">
                    <Building2 size={15} color="#2E7D32" />
                    <span>Chit Group Scheme:</span>
                  </div>
                  <div className="mc-group-chips">
                    {groupsList.length === 0 ? (
                      <span className="mc-kpi-subtext">No chit groups available</span>
                    ) : (
                      groupsList.map(g => (
                        <button
                          key={g.id}
                          type="button"
                          className={`mc-group-chip ${Number(selectedGroupId) === g.id ? 'active' : ''}`}
                          onClick={() => handleSelectGroup(g.id)}
                        >
                          <strong>{g.name}</strong>
                          <span className="mc-chip-amount">{formatCurrency(g.amount)}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {currentGroup && (
                <div className="mc-group-banner">
                  <div>
                    <div className="mc-gb-name-row">
                      <h2 className="mc-gb-name">{currentGroup.name}</h2>
                      <span className="mc-status-pill">{currentGroup.status || 'Active'}</span>
                      {currentGroup.code && (
                        <span className="mc-kpi-subtext">({currentGroup.code})</span>
                      )}
                    </div>
                    <div className="mc-gb-details">
                      <span>Pool: <strong>{formatCurrency(currentGroup.amount || 0)}</strong></span>
                      <span className="mc-gb-sep">•</span>
                      <span>Duration: <strong>{currentGroup.duration || 20} Months</strong></span>
                      <span className="mc-gb-sep">•</span>
                      <span>
                        Members: <strong>{currentGroup.currentMembers || currentGroup.totalMembers || 0}/{currentGroup.totalMembers || 0}</strong>
                      </span>
                      <span className="mc-gb-sep">•</span>
                      <span>
                        Base Due: <strong>{formatCurrency(currentGroup.baseInstallment || Math.round((currentGroup.amount || 0) / (currentGroup.duration || 20)))}/mo</strong>
                      </span>
                    </div>
                  </div>

                  <div className="mc-gb-right">
                    {currentGroupSummary && (
                      <div className="mc-gb-mini-stats">
                        <div className="mc-gb-mini-stat">
                          <span>Realized</span>
                          <strong className="text-emerald">
                            {formatCurrency(currentGroupSummary.totalCollected || 0)}
                          </strong>
                        </div>
                        <div className="mc-gb-mini-stat">
                          <span>Pending</span>
                          <strong className={currentGroupSummary.totalPending > 0 ? 'text-amber' : ''}>
                            {formatCurrency(currentGroupSummary.totalPending || 0)}
                          </strong>
                        </div>
                        <div className="mc-gb-mini-stat">
                          <span>Rate</span>
                          <strong>{currentGroupSummary.collectionEfficiency || 0}%</strong>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      className="mc-btn-calc-launch"
                      onClick={() => populateFromGroup(currentGroup)}
                      title="Simulate this group inside Revenue Calculator"
                    >
                      <Sliders size={13} />
                      <span>Run Calculator</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Group Collection Table */}
          <div className="mc-card-table-wrap">
            <div className="mc-table-header">
              <div>
                <h3 className="mc-table-title">Cycle-by-Cycle Monthly Collections</h3>
                <span className="mc-table-subtitle">
                  Monthly installments, auction discounts, dividends, and subscriber remittances for {currentGroup?.name || 'selected chit'}
                </span>
              </div>

              <div className="mc-table-header-right">
                <div className="mc-filter-pills" role="group" aria-label="Filter by collection status">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'FULLY_COLLECTED', label: 'Fully Paid' },
                    { id: 'PARTIAL', label: 'Partial' },
                    { id: 'PENDING', label: 'Due' }
                  ].map(pill => (
                    <button
                      key={pill.id}
                      type="button"
                      className={`mc-filter-pill ${statusFilter === pill.id ? 'active' : ''}`}
                      onClick={() => setStatusFilter(pill.id)}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
                <div className="mc-table-counter">
                  {loadingData ? 'Loading...' : `${filteredRespectiveMonths.length} Cycles`}
                </div>
              </div>
            </div>

            <div className="mc-table-container">
              <table className="mc-table">
                <thead>
                  <tr>
                    <th>Collection Period</th>
                    <th className="num">Base Due</th>
                    <th className="num">Discount</th>
                    <th className="num">Commission</th>
                    <th className="num">Dividend</th>
                    <th className="num">Net Payable</th>
                    <th className="num">Realized</th>
                    <th className="num">Pending</th>
                    <th>Rate</th>
                    <th>Subscribers</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingData ? (
                    <TableSkeletonRows columns={12} rows={5} />
                  ) : filteredRespectiveMonths.length === 0 ? (
                    <tr>
                      <td colSpan="12" className="mc-empty-td">
                        <Coins size={32} color="#94a3b8" />
                        <p>No collection cycles match the selected group or filter criteria.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredRespectiveMonths.map((m) => (
                      <tr key={m.period} className={m.pendingCount > 0 ? 'row-pending' : 'row-paid'}>
                        <td>
                          <div className="mc-cell-period">
                            <Calendar size={13} color="#2E7D32" />
                            <strong>{m.monthName} {m.year}</strong>
                          </div>
                          {m.winner?.name && (
                            <div className="mc-cell-winner">
                              <Award size={11} style={{ verticalAlign: 'middle', marginRight: 4, color: '#d97706' }} />
                              Won by {m.winner.name}
                            </div>
                          )}
                        </td>
                        <td className="num">{formatCurrency(m.baseInstallment)}</td>
                        <td className="num text-amber">
                          {m.discountAmount > 0 ? `-${formatCurrency(m.discountAmount)}` : '₹0'}
                        </td>
                        <td className="num text-purple">{formatCurrency(m.commissionAmount)}</td>
                        <td className="num text-emerald">
                          {m.dividendPerMember > 0 ? `+${formatCurrency(m.dividendPerMember)}` : '₹0'}
                        </td>
                        <td className="num">
                          <strong className="mc-net-payable">{formatCurrency(m.netPayablePerMember)}</strong>
                        </td>
                        <td className="num">
                          <span className="mc-collected-val">{formatCurrency(m.collectedInflow)}</span>
                        </td>
                        <td className="num">
                          {m.pendingInflow > 0 ? (
                            <span className="mc-pending-val">{formatCurrency(m.pendingInflow)}</span>
                          ) : (
                            <span className="mc-zero-val">₹0</span>
                          )}
                        </td>
                        <td>
                          <div className="mc-progress-col">
                            <div className="mc-progress-track">
                              <div
                                className="mc-progress-bar"
                                style={{
                                  width: `${Math.min(100, m.efficiency)}%`,
                                  backgroundColor: m.efficiency >= 80 ? '#10b981' : m.efficiency >= 50 ? '#f59e0b' : '#ef4444'
                                }}
                              />
                            </div>
                            <span className="mc-progress-text">{m.efficiency}%</span>
                          </div>
                        </td>
                        <td>
                          <span className="mc-sub-count">
                            <strong className="text-emerald">{m.paidCount}</strong> / {m.paidCount + m.pendingCount}
                          </span>
                        </td>
                        <td>
                          {m.status === 'FULLY_COLLECTED' ? (
                            <span className="mc-badge-status paid">
                              <CheckCircle2 size={11} /> Fully Paid
                            </span>
                          ) : m.status === 'PARTIAL' ? (
                            <span className="mc-badge-status partial">
                              <Clock size={11} /> Partial
                            </span>
                          ) : (
                            <span className="mc-badge-status pending">
                              <AlertTriangle size={11} /> Due
                            </span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="mc-btn-subscribers"
                            onClick={() => openSubscriberModal(m)}
                            title="Inspect subscriber payments for this cycle"
                          >
                            <Eye size={12} />
                            <span>Subscribers</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {!loadingData && filteredRespectiveMonths.length > 0 && (
                  <tfoot>
                    <tr className="mc-tfoot-row">
                      <td>Total ({filteredRespectiveMonths.length} Cycles)</td>
                      <td className="num">—</td>
                      <td className="num text-amber">{formatCurrency(respectiveTotals.discount)}</td>
                      <td className="num text-purple">{formatCurrency(respectiveTotals.commission)}</td>
                      <td className="num">—</td>
                      <td className="num">—</td>
                      <td className="num text-emerald">{formatCurrency(respectiveTotals.collected)}</td>
                      <td className="num text-amber">{formatCurrency(respectiveTotals.pending)}</td>
                      <td>
                        {respectiveTotals.expected > 0
                          ? `${Math.round((respectiveTotals.collected / respectiveTotals.expected) * 1000) / 10}%`
                          : '0%'}
                      </td>
                      <td>
                        {respectiveTotals.paidCount} / {respectiveTotals.paidCount + respectiveTotals.pendingCount}
                      </td>
                      <td colSpan="2" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. TAB 2: CUMULATIVE OVERALL CHIT TURNOVER ── */}
      {activeTab === 'cumulative' && (
        <div className="mc-tab-content">
          <div className="mc-card-table-wrap">
            <div className="mc-table-header">
              <div>
                <h3 className="mc-table-title">Cumulative Corporate Chit Cashflow</h3>
                <span className="mc-table-subtitle">
                  Aggregated multi-chit monthly inflows, dividends, and commission yields. Click any month row to inspect per-group contribution.
                </span>
              </div>
              <div className="mc-table-counter">
                {loadingData ? 'Loading...' : `${filteredCumulativeMonths.length} Months Aggregated`}
              </div>
            </div>

            <div className="mc-table-container">
              <table className="mc-table">
                <thead>
                  <tr>
                    <th>Month & Year</th>
                    <th>Pools</th>
                    <th className="num">Expected Inflow</th>
                    <th className="num">Dividends</th>
                    <th className="num">Realized Inflow</th>
                    <th className="num">Pending</th>
                    <th>Rate</th>
                    <th>Receipts</th>
                    <th className="num">Commission</th>
                    <th>Health</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingData ? (
                    <TableSkeletonRows columns={10} rows={5} />
                  ) : filteredCumulativeMonths.length === 0 ? (
                    <tr>
                      <td colSpan="10" className="mc-empty-td">
                        <BarChart3 size={32} color="#94a3b8" />
                        <p>No cumulative records match the selected year or search filter.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredCumulativeMonths.map((m) => {
                      const isExpanded = expandedCumPeriod === m.period;
                      return (
                        <React.Fragment key={m.period}>
                          <tr
                            className={`mc-cum-row clickable ${isExpanded ? 'expanded' : ''}`}
                            onClick={() => setExpandedCumPeriod(isExpanded ? null : m.period)}
                            title="Click to inspect group breakdown for this month"
                          >
                            <td>
                              <div className="mc-cell-period">
                                {isExpanded ? (
                                  <ChevronDown size={14} color="#2E7D32" />
                                ) : (
                                  <ChevronRight size={14} color="#64748b" />
                                )}
                                <strong>{m.monthName} {m.year}</strong>
                              </div>
                            </td>
                            <td>
                              <span className="mc-pools-count">{m.activeGroupsCount} Pools</span>
                            </td>
                            <td className="num">
                              <strong>{formatCurrency(m.expectedAmount)}</strong>
                            </td>
                            <td className="num text-emerald">
                              {formatCurrency(m.totalDiscount)}
                            </td>
                            <td className="num">
                              <span className="mc-collected-val">{formatCurrency(m.collectedAmount)}</span>
                            </td>
                            <td className="num">
                              {m.pendingAmount > 0 ? (
                                <span className="mc-pending-val">{formatCurrency(m.pendingAmount)}</span>
                              ) : (
                                <span className="mc-zero-val">₹0</span>
                              )}
                            </td>
                            <td>
                              <div className="mc-progress-col">
                                <div className="mc-progress-track">
                                  <div
                                    className="mc-progress-bar"
                                    style={{
                                      width: `${Math.min(100, m.collectionRate)}%`,
                                      backgroundColor: m.collectionRate >= 80 ? '#10b981' : m.collectionRate >= 50 ? '#f59e0b' : '#ef4444'
                                    }}
                                  />
                                </div>
                                <span className="mc-progress-text">{m.collectionRate}%</span>
                              </div>
                            </td>
                            <td>
                              <span className="mc-sub-count">
                                <strong className="text-emerald">{m.paidCount} Paid</strong> • {m.pendingCount} Due
                              </span>
                            </td>
                            <td className="num text-purple">
                              <strong>{formatCurrency(m.totalCommission)}</strong>
                            </td>
                            <td>
                              {m.collectionRate >= 90 ? (
                                <span className="mc-badge-status paid">
                                  <CheckCircle2 size={11} /> Optimal
                                </span>
                              ) : m.collectionRate >= 60 ? (
                                <span className="mc-badge-status partial">
                                  <Clock size={11} /> Fair
                                </span>
                              ) : (
                                <span className="mc-badge-status pending">
                                  <AlertTriangle size={11} /> Deficit
                                </span>
                              )}
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="mc-cum-breakdown-row">
                              <td colSpan="10">
                                {(m.groups || []).length === 0 ? (
                                  <span className="mc-kpi-subtext">No per-group breakdown available for this month.</span>
                                ) : (
                                  <div className="mc-cum-group-grid">
                                    {m.groups.map(gb => (
                                      <div key={gb.groupId} className="mc-cum-group-card">
                                        <div className="mc-cum-gc-top">
                                          <strong>{gb.groupName} ({formatCurrency(gb.groupAmount)})</strong>
                                          <button
                                            type="button"
                                            className="mc-cum-gc-link"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setLoadingData(true);
                                              setSelectedGroupId(gb.groupId);
                                              setStatusFilter('all');
                                              setActiveTab('respective');
                                            }}
                                          >
                                            <span>View Ledger</span>
                                            <ArrowRight size={11} />
                                          </button>
                                        </div>
                                        <div className="mc-cum-gc-metrics">
                                          <span>Realized: <strong className="text-emerald">{formatCurrency(gb.collectedAmount)}</strong></span>
                                          <span>Pending: <strong className={gb.pendingAmount > 0 ? 'text-amber' : ''}>{formatCurrency(gb.pendingAmount)}</strong></span>
                                          <span>Rate: <strong>{gb.collectionRate}%</strong></span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
                {!loadingData && filteredCumulativeMonths.length > 0 && (
                  <tfoot>
                    <tr className="mc-tfoot-row">
                      <td>Total ({filteredCumulativeMonths.length} Months)</td>
                      <td>—</td>
                      <td className="num">{formatCurrency(cumulativeTotals.expected)}</td>
                      <td className="num text-emerald">{formatCurrency(cumulativeTotals.dividends)}</td>
                      <td className="num text-emerald">{formatCurrency(cumulativeTotals.collected)}</td>
                      <td className="num text-amber">{formatCurrency(cumulativeTotals.pending)}</td>
                      <td>
                        {cumulativeTotals.expected > 0
                          ? `${Math.round((cumulativeTotals.collected / cumulativeTotals.expected) * 1000) / 10}%`
                          : '0%'}
                      </td>
                      <td>{cumulativeTotals.paidCount} Paid • {cumulativeTotals.pendingCount} Due</td>
                      <td className="num text-purple">{formatCurrency(cumulativeTotals.commission)}</td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── 6. TAB 3: CHIT REVENUE & INFLOW CALCULATOR ── */}
      {activeTab === 'calculator' && (
        <div className="mc-tab-content">
          <div className="mc-presets-card">
            <div className="mc-presets-left">
              <div className="mc-presets-title">
                <Percent size={15} color="#2E7D32" />
                <span>Scheme Presets:</span>
              </div>
              <div className="mc-presets-buttons">
                {PRESETS.map((p, i) => {
                  const isMatch =
                    calcInputs.groupAmount === p.amount &&
                    calcInputs.duration === p.duration &&
                    calcInputs.totalMembers === p.members &&
                    calcInputs.auctionDiscount === p.discount;
                  return (
                    <button
                      key={i}
                      type="button"
                      className={`mc-preset-btn ${isMatch ? 'active' : ''}`}
                      onClick={() => applyPreset(p)}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {groupsList.length > 0 && (
              <div className="mc-presets-left">
                <select
                  aria-label="Load an active group into calculator"
                  className="mc-select"
                  value=""
                  onChange={(e) => {
                    const g = groupsList.find(item => item.id === Number(e.target.value));
                    if (g) populateFromGroup(g);
                  }}
                >
                  <option value="">Load Live Group...</option>
                  {groupsList.map(g => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({formatCurrency(g.amount)} • {g.duration}M)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="mc-calc-grid">
            {/* Left Column: Parameter Inputs & Sliders */}
            <div className="mc-calc-card inputs">
              <div className="mc-card-heading">
                <div className="mc-card-heading-left">
                  <Sliders size={17} color="#2E7D32" />
                  <h4>Auction & Inflow Parameters</h4>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {calcSourceLabel && (
                    <span className="mc-kpi-tag green">{calcSourceLabel}</span>
                  )}
                  <button
                    type="button"
                    className="mc-btn-subscribers"
                    onClick={() => {
                      setCalcInputs(DEFAULT_CALC_INPUTS);
                      setCalcSourceLabel('');
                    }}
                    title="Reset calculator inputs"
                  >
                    <RotateCcw size={11} />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              <div className="mc-calc-field">
                <div className="mc-field-label-row">
                  <label>Total Chit Pool Value (₹)</label>
                  <span className="mc-field-value-pill">{formatCurrency(calcInputs.groupAmount)}</span>
                </div>
                <input
                  type="range"
                  min="50000"
                  max="5000000"
                  step="25000"
                  value={Math.min(5000000, calcInputs.groupAmount)}
                  onChange={(e) => handleGroupAmountChange(e.target.value)}
                  className="mc-range-slider"
                />
                <input
                  type="number"
                  value={calcInputs.groupAmount}
                  onChange={(e) => handleGroupAmountChange(e.target.value)}
                  className="mc-calc-input"
                />
              </div>

              <div className="mc-calc-two-col">
                <div className="mc-calc-field">
                  <div className="mc-field-label-row">
                    <label>Duration (Months)</label>
                    <span className="mc-field-value-pill">{calcInputs.duration} M</span>
                  </div>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={calcInputs.duration}
                    onChange={(e) => {
                      const d = Math.max(1, Number(e.target.value) || 1);
                      setCalcSourceLabel('');
                      setCalcInputs(prev => ({ ...prev, duration: d, totalMembers: d }));
                    }}
                    className="mc-calc-input"
                  />
                </div>

                <div className="mc-calc-field">
                  <div className="mc-field-label-row">
                    <label>Enrolled Members</label>
                    <span className="mc-field-value-pill">{calcInputs.totalMembers} Subs</span>
                  </div>
                  <input
                    type="number"
                    min="1"
                    max="200"
                    value={calcInputs.totalMembers}
                    onChange={(e) => {
                      setCalcSourceLabel('');
                      setCalcInputs(prev => ({ ...prev, totalMembers: Math.max(1, Number(e.target.value) || 1) }));
                    }}
                    className="mc-calc-input"
                  />
                </div>
              </div>

              <div className="mc-calc-field">
                <div className="mc-field-label-row">
                  <label>Auction Winning Bid / Discount (₹)</label>
                  <span className="mc-field-value-pill text-amber">
                    {formatCurrency(calcResult.clampedDiscount)} (
                    {calcInputs.groupAmount > 0
                      ? Math.round((calcResult.clampedDiscount / calcInputs.groupAmount) * 100)
                      : 0}%)
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={calcResult.maxDiscount}
                  step={Math.max(500, Math.round(calcInputs.groupAmount / 100))}
                  value={calcResult.clampedDiscount}
                  onChange={(e) => {
                    setCalcSourceLabel('');
                    setCalcInputs(prev => ({ ...prev, auctionDiscount: Number(e.target.value) }));
                  }}
                  className="mc-range-slider"
                />
                <input
                  type="number"
                  max={calcResult.maxDiscount}
                  value={calcInputs.auctionDiscount}
                  onChange={(e) => {
                    setCalcSourceLabel('');
                    setCalcInputs(prev => ({
                      ...prev,
                      auctionDiscount: Math.max(0, Math.min(calcResult.maxDiscount, Number(e.target.value) || 0))
                    }));
                  }}
                  className="mc-calc-input"
                />
                <span className="mc-field-hint">
                  *Chit Funds Act 1982 caps maximum auction discount at 40% ({formatCurrency(calcResult.maxDiscount)}).
                </span>
              </div>

              <div className="mc-calc-two-col">
                <div className="mc-calc-field">
                  <div className="mc-field-label-row">
                    <label>Foreman Comm (%)</label>
                    <span className="mc-field-value-pill text-purple">{calcInputs.commissionRate}%</span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    step="0.5"
                    value={calcInputs.commissionRate}
                    onChange={(e) => {
                      setCalcSourceLabel('');
                      setCalcInputs(prev => ({
                        ...prev,
                        commissionRate: Math.max(0, Math.min(10, Number(e.target.value) || 0))
                      }));
                    }}
                    className="mc-calc-input"
                  />
                </div>

                <div className="mc-calc-field">
                  <div className="mc-field-label-row">
                    <label>Realization (%)</label>
                    <span className="mc-field-value-pill text-emerald">{calcInputs.expectedCollectionRate}%</span>
                  </div>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={calcInputs.expectedCollectionRate}
                    onChange={(e) => {
                      setCalcSourceLabel('');
                      setCalcInputs(prev => ({
                        ...prev,
                        expectedCollectionRate: Math.max(1, Math.min(100, Number(e.target.value) || 1))
                      }));
                    }}
                    className="mc-calc-input"
                  />
                </div>
              </div>
            </div>

            {/* Right Column: Calculated Inflow & Yields */}
            <div className="mc-calc-card results">
              <div className="mc-card-heading">
                <div className="mc-card-heading-left">
                  <PieChart size={17} color="#2E7D32" />
                  <h4>Financial Model & Cashflow Realization</h4>
                </div>
                <span className="mc-kpi-tag emerald">{calcResult.savingsPercent}% Subscriber Savings</span>
              </div>

              <div className="mc-hero-result-box">
                <span className="mc-hero-label">Net Subscriber Monthly Installment</span>
                <div className="mc-hero-amount">
                  {formatCurrency(calcResult.netInstallmentPerMember)}
                  <span className="mc-hero-period"> / member</span>
                </div>
                <div className="mc-hero-formula">
                  Base: {formatCurrency(calcResult.baseInstallment)} - Dividend: {formatCurrency(calcResult.dividendPerMember)}
                </div>
              </div>

              <div className="mc-breakdown-grid">
                <div className="mc-breakdown-item">
                  <span className="mc-bd-label">Total Expected Collection</span>
                  <span className="mc-bd-value text-emerald">
                    {formatCurrency(calcResult.netTotalExpectedCollection)}
                  </span>
                  <span className="mc-bd-sub">From {calcInputs.totalMembers} subscribers</span>
                </div>

                <div className="mc-breakdown-item">
                  <span className="mc-bd-label">Winner Prize Money</span>
                  <span className="mc-bd-value">{formatCurrency(calcResult.prizeMoneyDisbursed)}</span>
                  <span className="mc-bd-sub">Pool - Discount</span>
                </div>

                <div className="mc-breakdown-item">
                  <span className="mc-bd-label">Foreman Commission ({calcInputs.commissionRate}%)</span>
                  <span className="mc-bd-value text-purple">
                    {formatCurrency(calcResult.foremanCommission)}
                  </span>
                  <span className="mc-bd-sub">
                    Full {calcInputs.duration}M Yield: {formatCurrency(calcResult.totalCycleCommission)}
                  </span>
                </div>

                <div className="mc-breakdown-item">
                  <span className="mc-bd-label">Member Dividend Pool</span>
                  <span className="mc-bd-value text-amber">{formatCurrency(calcResult.dividendPool)}</span>
                  <span className="mc-bd-sub">Discount - Commission</span>
                </div>
              </div>

              <div className="mc-simulation-box">
                <div className="mc-sim-header">
                  <strong>Collection Inflow Realization Simulation</strong>
                  <span className="mc-sim-rate">{calcInputs.expectedCollectionRate}% Rate</span>
                </div>

                <div className="mc-sim-row">
                  <span>Projected Actual Inflow:</span>
                  <strong className="text-emerald">{formatCurrency(calcResult.projectedCollectionInflow)}</strong>
                </div>

                {calcResult.projectedShortfall > 0 && (
                  <div className="mc-sim-row text-red">
                    <span>Projected Default Shortfall:</span>
                    <strong>-{formatCurrency(calcResult.projectedShortfall)}</strong>
                  </div>
                )}

                <div className="mc-sim-row">
                  <span>Foreman Net Cash Buffer:</span>
                  <strong className={calcResult.netSurplus < 0 ? 'text-red' : ''}>
                    {formatCurrency(calcResult.netSurplus)}
                  </strong>
                </div>
              </div>

              <div className="mc-calc-note">
                <HelpCircle size={15} color="#2E7D32" style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  Calculations align with the Tamil Nadu Chit Funds Rules & Central Chit Funds Act 1982 (statutory foreman commission ceiling 5% of pool value).
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 7. SUBSCRIBER PAYMENTS DRILLDOWN MODAL ── */}
      {subscriberModalPeriod && (
        <div className="mc-modal-backdrop" onClick={() => setSubscriberModalPeriod(null)}>
          <div className="mc-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="mc-modal-header">
              <div>
                <h3 className="mc-modal-title">
                  Subscriber Collections: {subscriberModalPeriod.monthName} {subscriberModalPeriod.year}
                </h3>
                <span className="mc-modal-subtitle">
                  {currentGroup?.name} • Net Installment: {formatCurrency(subscriberModalPeriod.netPayablePerMember)}
                  {subscriberModalPeriod.winner?.name ? ` • Auction Winner: ${subscriberModalPeriod.winner.name}` : ''}
                </span>
              </div>
              <button
                type="button"
                className="mc-modal-close"
                onClick={() => setSubscriberModalPeriod(null)}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mc-modal-controls">
              <div className="mc-modal-summary-pills">
                <span className="mc-modal-stat-pill paid">
                  {subscriberModalPeriod.paidCount} Paid ({formatCurrency(subscriberModalPeriod.collectedInflow)})
                </span>
                <span className="mc-modal-stat-pill pending">
                  {subscriberModalPeriod.pendingCount} Pending ({formatCurrency(subscriberModalPeriod.pendingInflow)})
                </span>
                <div className="mc-filter-pills">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'paid', label: 'Paid' },
                    { id: 'pending', label: 'Pending' }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      className={`mc-filter-pill ${modalStatusFilter === tab.id ? 'active' : ''}`}
                      onClick={() => setModalStatusFilter(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mc-search-wrap">
                <Search size={13} className="mc-search-icon" />
                <input
                  type="text"
                  placeholder="Search member, phone, receipt..."
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  className="mc-search-input"
                />
                {modalSearch && (
                  <button
                    type="button"
                    className="mc-search-clear"
                    onClick={() => setModalSearch('')}
                    aria-label="Clear subscriber search"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            <div className="mc-modal-body">
              <div className="mc-sub-table-wrap">
                <table className="mc-table">
                  <thead>
                    <tr>
                      <th>Subscriber</th>
                      <th>Phone</th>
                      <th className="num">Amount Due</th>
                      <th>Status</th>
                      <th>Mode</th>
                      <th>Paid Date</th>
                      <th>Receipt #</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalSubscribers.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="mc-empty-td">
                          <Users size={28} color="#94a3b8" />
                          <p>No subscriber payment records match the current filter.</p>
                        </td>
                      </tr>
                    ) : (
                      modalSubscribers.map(s => (
                        <tr key={s.id}>
                          <td><strong>{s.name}</strong></td>
                          <td>{s.phone}</td>
                          <td className="num"><strong>{formatCurrency(s.amount)}</strong></td>
                          <td>
                            {s.status === 'paid' ? (
                              <span className="mc-badge-status paid">
                                <CheckCircle2 size={11} /> Paid
                              </span>
                            ) : s.status === 'overdue' ? (
                              <span className="mc-badge-status pending">
                                <AlertTriangle size={11} /> Overdue
                              </span>
                            ) : (
                              <span className="mc-badge-status partial">
                                <Clock size={11} /> Pending
                              </span>
                            )}
                          </td>
                          <td>{s.paymentMethod}</td>
                          <td>{s.paidDate || '—'}</td>
                          <td><code>{s.receiptNumber}</code></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mc-modal-footer">
              <button
                type="button"
                className="mc-btn-secondary"
                onClick={exportModalSubscribersCsv}
                disabled={modalSubscribers.length === 0}
              >
                <Download size={13} />
                <span>Export Cycle CSV</span>
              </button>
              <button
                type="button"
                className="mc-btn-primary"
                onClick={() => setSubscriberModalPeriod(null)}
              >
                Close Drilldown
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MonthlyCollections;
