import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { formatCurrency } from '../../../utils/formatters.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import {
  Layers,
  Calculator,
  BarChart3,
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
  Calendar,
  X,
  RotateCcw,
  Award
} from 'lucide-react';
import './MonthlyCollections.css';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const NOW = new Date();
const CURRENT_YEAR = NOW.getFullYear();
const CURRENT_MONTH_1 = NOW.getMonth() + 1;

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

const periodKey = (year, month1) => `${year}-${String(month1).padStart(2, '0')}-01`;

// ── Skeleton Components ──
const KpiSkeletonGrid = ({ label }) => (
  <div className="mc-stats-grid" aria-label={label}>
    {Array.from({ length: 4 }).map((_, i) => (
      <div key={i} className="mc-stat-card">
        <span className="mc-skel" style={{ width: 42, height: 42, borderRadius: 10, flexShrink: 0 }} />
        <div className="mc-stat-info" style={{ flex: 1 }}>
          <span className="mc-skel" style={{ width: '65%', height: 12, marginBottom: 6 }} />
          <span className="mc-skel" style={{ width: '52%', height: 22, marginBottom: 6 }} />
          <span className="mc-skel" style={{ width: '78%', height: 12 }} />
        </div>
      </div>
    ))}
  </div>
);

const GroupBarSkeleton = ({ label }) => (
  <>
    <div className="mc-card-topbar" aria-label={label}>
      <div className="mc-card-topbar-left">
        <span className="mc-skel" style={{ width: 70, height: 15 }} />
        <span className="mc-skel" style={{ width: 130, height: 32, borderRadius: 6 }} />
        <span className="mc-skel" style={{ width: 130, height: 32, borderRadius: 6 }} />
      </div>
      <div className="mc-card-topbar-right">
        <span className="mc-skel" style={{ width: 220, height: 32, borderRadius: 7 }} />
      </div>
    </div>
    <div className="mc-group-meta-strip">
      <span className="mc-skel" style={{ width: 380, height: 15 }} />
      <span className="mc-skel" style={{ width: 240, height: 15 }} />
    </div>
  </>
);

const TableSkeletonRows = ({ columns = 7, rows = 5 }) => (
  <>
    {Array.from({ length: rows }).map((_, rIdx) => (
      <tr key={rIdx} style={{ pointerEvents: 'none' }}>
        {Array.from({ length: columns }).map((__, cIdx) => (
          <td key={cIdx}>
            <span
              className={`mc-skel ${cIdx === columns - 1 ? 'mc-skel-pill' : ''}`}
              style={{
                width: cIdx === 0 ? 36 : cIdx === 1 ? 150 : 88,
                height: cIdx === columns - 1 ? 24 : 15
              }}
            />
          </td>
        ))}
      </tr>
    ))}
  </>
);

const MonthlyCollections = () => {
  const { t, language } = useLanguage();
  const [activeTab, setActiveTab] = useState('respective'); // 'respective' | 'cumulative'

  const getMonthName = useCallback((month1) => {
    const idx = Number(month1) - 1;
    if (idx < 0 || idx > 11) return '';
    if (language === 'ta') {
      return new Date(2024, idx, 1).toLocaleDateString('ta-IN', { month: 'long' });
    }
    return MONTH_NAMES[idx];
  }, [language]);

  // Loading & Error states
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingData, setLoadingData] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Filters (Year & 1-indexed Month string; '' means All)
  const [selectedYear, setSelectedYear] = useState(String(CURRENT_YEAR));
  const [selectedMonth, setSelectedMonth] = useState(String(CURRENT_MONTH_1));

  // Overview metrics & Groups
  const [overview, setOverview] = useState(null);
  const [groupsList, setGroupsList] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(null);

  // Respective Ledger state (subscriber rows for chosen group + month + year)
  const [cycleData, setCycleData] = useState(null); // { group, monthName, year, period, netPayable, expectedInflow, collectedInflow, pendingInflow, winner, subscribers }

  // Cumulative Pool state
  const [cumulativeMonths, setCumulativeMonths] = useState([]);
  const [expandedCumPeriod, setExpandedCumPeriod] = useState(null);
  const [quickCalcOverride, setQuickCalcOverride] = useState(null);

  // Search & Status Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'paid' | 'pending' | 'overdue'

  // Race-guard refs
  const initReqRef = useRef(0);
  const dataReqRef = useRef(0);

  // Build normalized group object list from both analytics/groups-list and reports/groups
  const fetchOverviewAndGroups = useCallback(async (yr = selectedYear, mo = selectedMonth) => {
    const reqId = ++initReqRef.current;
    try {
      const ovParams = new URLSearchParams();
      if (yr) ovParams.set('year', yr);
      if (mo) ovParams.set('month', mo);
      const ovUrl = `/admin/collections/analytics/overview${ovParams.toString() ? `?${ovParams.toString()}` : ''}`;

      const [resOv, resGroups, resReportGroups] = await Promise.all([
        makeRequest(ovUrl),
        makeRequest('/admin/collections/analytics/groups-list'),
        makeRequest('/admin/reports/groups')
      ]);

      const [dataOv, dataGroups, dataReportGroups] = await Promise.all([
        safeJson(resOv),
        safeJson(resGroups),
        safeJson(resReportGroups)
      ]);

      if (reqId !== initReqRef.current) return null;
      setErrorMsg('');

      const rptMap = new Map();
      (dataReportGroups?.success ? dataReportGroups.data : []).forEach(g => {
        rptMap.set(Number(g.id), g);
      });

      const rawGroups = (dataGroups?.success && Array.isArray(dataGroups.data) && dataGroups.data.length > 0)
        ? dataGroups.data
        : (dataReportGroups?.success ? dataReportGroups.data : []);

      const normalizedGroups = rawGroups.map(g => {
        const rpt = rptMap.get(Number(g.id)) || {};
        const amount = Number(g.amount ?? g.groupAmount ?? rpt.groupAmount ?? 0);
        const duration = Number(g.duration ?? rpt.duration ?? 20);
        return {
          id: Number(g.id),
          name: g.name || g.group_name || rpt.name || 'Untitled Chit',
          code: g.code || g.groupCode || '',
          amount,
          duration,
          totalMembers: Number(g.totalMembers ?? rpt.totalMembers ?? duration),
          currentMembers: Number(g.currentMembers ?? rpt.totalMembers ?? g.totalMembers ?? 0),
          monthlyAmount: Number(rpt.monthlyAmount || (duration > 0 ? Math.round(amount / duration) : 0)),
          status: g.status || rpt.status || 'Active',
          startDate: rpt.startDate || g.startDate || null
        };
      });

      setGroupsList(normalizedGroups);
      setSelectedGroupId(prev => {
        if (prev && normalizedGroups.some(g => g.id === Number(prev))) return prev;
        return normalizedGroups.length > 0 ? normalizedGroups[0].id : null;
      });

      if (dataOv?.success) {
        setOverview(dataOv.data);
      }

      if (normalizedGroups.length === 0) {
        setLoadingData(false);
      }

      return normalizedGroups;
    } catch (err) {
      if (reqId !== initReqRef.current) return null;
      console.error('Failed to load overview & groups:', err);
      setErrorMsg('Failed to fetch collections overview. Please check server connectivity.');
      setLoadingData(false);
      return null;
    } finally {
      if (reqId === initReqRef.current) {
        setLoadingOverview(false);
      }
    }
  }, [selectedYear, selectedMonth]);

  // Fetch live subscriber rows for selected Group + Month + Year
  const fetchRespectiveMonth = useCallback(async (groupId, yrStr, moStr) => {
    if (!groupId) {
      setLoadingData(false);
      return;
    }
    const reqId = ++dataReqRef.current;
    const effYear = Number(yrStr) || CURRENT_YEAR;
    const effMonth1 = Number(moStr) || CURRENT_MONTH_1;
    const effMonth0 = effMonth1 - 1;
    const targetPeriod = periodKey(effYear, effMonth1);

    try {
      const [resMembers, resGroupMonthly] = await Promise.all([
        makeRequest(`/admin/reports/group-members?groupId=${groupId}&month=${effMonth0}&year=${effYear}`),
        makeRequest(`/admin/collections/analytics/group-monthly?groupId=${groupId}&year=${effYear}&month=${effMonth1}`)
      ]);

      const [dataMembers, dataGroupMonthly] = await Promise.all([
        safeJson(resMembers),
        safeJson(resGroupMonthly)
      ]);

      if (reqId !== dataReqRef.current) return;

      const analyticsMonth =
        (dataGroupMonthly?.success ? dataGroupMonthly.data?.months : [])?.find(m => m.period === targetPeriod) ||
        null;
      const analyticsGroup = dataGroupMonthly?.success ? dataGroupMonthly.data?.group : null;
      const groupObj = groupsList.find(g => g.id === Number(groupId)) || analyticsGroup || {};

      let subscribers = [];
      const reportsGroup = dataMembers?.success ? dataMembers.data?.group : null;
      const baseDue = Number(
        reportsGroup?.monthlyAmount ||
        analyticsMonth?.netPayablePerMember ||
        groupObj.monthlyAmount ||
        Math.round((Number(groupObj.amount || 0)) / Math.max(1, Number(groupObj.duration || 20)))
      );

      if (dataMembers?.success && Array.isArray(dataMembers.data?.members)) {
        subscribers = dataMembers.data.members.map(mem => {
          const histMatch = (mem.paymentHistory || []).find(
            h => Number(h.month) === effMonth0 && Number(h.year) === effYear
          );
          const rec = histMatch || mem.currentPayment || {};
          const rawStatus = String(rec.status || 'pending').toLowerCase();
          const status = rawStatus === 'paid' ? 'paid' : rawStatus === 'overdue' ? 'overdue' : 'pending';
          const dueAmt = Number(rec.amount || baseDue);
          const paidAmt = status === 'paid' ? dueAmt : 0;
          const balAmt = status === 'paid' ? 0 : dueAmt;

          return {
            id: rec.id || `${groupId}-${targetPeriod}-${mem.id}`,
            userId: Number(mem.id),
            name: mem.name || 'Member',
            phone: mem.phone || '—',
            dueAmount: dueAmt,
            paidAmount: paidAmt,
            balanceAmount: balAmt,
            status,
            paymentMethod: rec.paymentMethod || rec.payment_method || (status === 'paid' ? 'cash' : '—'),
            paidDate: rec.paidDate || null,
            receiptNumber: rec.receiptNumber || '—'
          };
        });
      } else if (analyticsMonth?.subscribers) {
        subscribers = analyticsMonth.subscribers.map(s => {
          const dueAmt = Number(s.dueAmount ?? s.amount ?? baseDue);
          const isPaid = String(s.status || '').toLowerCase() === 'paid';
          return {
            ...s,
            dueAmount: dueAmt,
            paidAmount: Number(s.paidAmount ?? (isPaid ? dueAmt : 0)),
            balanceAmount: Number(s.balanceAmount ?? (isPaid ? 0 : dueAmt))
          };
        });
      }

      const expectedInflow = subscribers.reduce((sum, s) => sum + s.dueAmount, 0);
      const collectedInflow = subscribers.reduce((sum, s) => sum + s.paidAmount, 0);
      const pendingInflow = subscribers.reduce((sum, s) => sum + s.balanceAmount, 0);

      setErrorMsg('');
      setCycleData({
        groupId: Number(groupId),
        group: {
          ...groupObj,
          name: reportsGroup?.name || analyticsGroup?.name || groupObj.name,
          amount: Number(reportsGroup?.groupAmount ?? analyticsGroup?.groupAmount ?? groupObj.amount ?? 0),
          duration: Number(reportsGroup?.duration ?? analyticsGroup?.duration ?? groupObj.duration ?? 20),
          status: reportsGroup?.status || analyticsGroup?.status || groupObj.status || 'Active'
        },
        period: targetPeriod,
        year: effYear,
        month: effMonth1,
        monthName: MONTH_NAMES[effMonth1 - 1],
        netPayable: baseDue,
        expectedInflow,
        collectedInflow,
        pendingInflow,
        winner: analyticsMonth?.winner || null,
        subscribers
      });
    } catch (err) {
      if (reqId !== dataReqRef.current) return;
      console.error('Failed to fetch respective month details:', err);
      setErrorMsg('Network error loading monthly member collections.');
    } finally {
      if (reqId === dataReqRef.current) {
        setLoadingData(false);
      }
    }
  }, [groupsList]);

  // Fetch live multi-chit cumulative monthly targets (merges backend analytics + live reports/group-members history)
  const fetchCumulative = useCallback(async (yrStr, moStr, activeGroups) => {
    const reqId = ++dataReqRef.current;
    const effYear = yrStr ? Number(yrStr) : null;
    const effMonth1 = moStr ? Number(moStr) : null;
    const targetGroups = activeGroups || groupsList;

    try {
      const cumParams = new URLSearchParams();
      if (effYear) cumParams.set('year', String(effYear));
      if (effMonth1) cumParams.set('month', String(effMonth1));

      const refMonth0 = (effMonth1 || CURRENT_MONTH_1) - 1;
      const refYear = effYear || CURRENT_YEAR;

      const [resCum, ...groupMemberResponses] = await Promise.all([
        makeRequest(`/admin/collections/analytics/cumulative-monthly${cumParams.toString() ? `?${cumParams.toString()}` : ''}`),
        ...targetGroups.map(g =>
          makeRequest(`/admin/reports/group-members?groupId=${g.id}&month=${refMonth0}&year=${refYear}`)
            .then(r => safeJson(r))
            .catch(() => null)
        )
      ]);

      const dataCum = await safeJson(resCum);
      if (reqId !== dataReqRef.current) return;

      const periodMap = new Map();

      // 1) Build authoritative cycle rows from live reports/group-members paymentHistory
      targetGroups.forEach((g, idx) => {
        const resp = groupMemberResponses[idx];
        const members = resp?.success ? (resp.data?.members || []) : [];
        if (members.length === 0) return;

        const rptGroup = resp.data?.group || {};
        const monthlyAmt = Number(rptGroup.monthlyAmount || g.monthlyAmount || 0);
        const perPeriodGroupAgg = new Map();

        members.forEach(mem => {
          const hist = Array.isArray(mem.paymentHistory) && mem.paymentHistory.length > 0
            ? mem.paymentHistory
            : (mem.currentPayment ? [mem.currentPayment] : []);

          hist.forEach(entry => {
            const m1 = Number(entry.month) + 1;
            const y = Number(entry.year);
            if (!m1 || !y) return;
            if (effYear && y !== effYear) return;
            if (effMonth1 && m1 !== effMonth1) return;

            const pStr = periodKey(y, m1);
            if (!perPeriodGroupAgg.has(pStr)) {
              perPeriodGroupAgg.set(pStr, {
                period: pStr,
                year: y,
                month: m1,
                monthName: MONTH_NAMES[m1 - 1],
                expectedAmount: 0,
                collectedAmount: 0,
                pendingAmount: 0,
                memberCount: 0,
                paidCount: 0,
                pendingCount: 0
              });
            }
            const agg = perPeriodGroupAgg.get(pStr);
            const amt = Number(entry.amount || monthlyAmt);
            const isPaid = String(entry.status || '').toLowerCase() === 'paid';
            agg.memberCount += 1;
            agg.expectedAmount += amt;
            if (isPaid) {
              agg.collectedAmount += amt;
              agg.paidCount += 1;
            } else {
              agg.pendingAmount += amt;
              agg.pendingCount += 1;
            }
          });
        });

        perPeriodGroupAgg.forEach((gAgg, pStr) => {
          if (!periodMap.has(pStr)) {
            periodMap.set(pStr, {
              period: pStr,
              year: gAgg.year,
              month: gAgg.month,
              monthName: gAgg.monthName,
              activeGroupsCount: 0,
              expectedAmount: 0,
              collectedAmount: 0,
              pendingAmount: 0,
              paidCount: 0,
              pendingCount: 0,
              groups: []
            });
          }
          const top = periodMap.get(pStr);
          top.activeGroupsCount += 1;
          top.expectedAmount += gAgg.expectedAmount;
          top.collectedAmount += gAgg.collectedAmount;
          top.pendingAmount += gAgg.pendingAmount;
          top.paidCount += gAgg.paidCount;
          top.pendingCount += gAgg.pendingCount;
          top.groups.push({
            groupId: g.id,
            groupName: g.name,
            groupAmount: g.amount,
            memberCount: gAgg.memberCount,
            perMemberDue: gAgg.memberCount > 0 ? Math.round(gAgg.expectedAmount / gAgg.memberCount) : monthlyAmt,
            collectedAmount: gAgg.collectedAmount,
            pendingAmount: gAgg.pendingAmount,
            expectedAmount: gAgg.expectedAmount,
            paidCount: gAgg.paidCount,
            pendingCount: gAgg.pendingCount
          });
        });
      });

      // Fallback to backend analytics/cumulative-monthly if reports/group-members returned nothing
      const mergedList = periodMap.size > 0
        ? Array.from(periodMap.values()).sort((a, b) => (a.period < b.period ? 1 : -1))
        : (dataCum?.success ? (dataCum.data || []) : []);

      setErrorMsg('');
      setCumulativeMonths(mergedList);

      // Keep Top Stat Cards synchronized with live cycle figures for selected Month/Year
      if (mergedList.length > 0) {
        const focusRow = effMonth1
          ? (mergedList.find(m => m.month === effMonth1 && (!effYear || m.year === effYear)) || mergedList[0])
          : mergedList[0];
        const sumCollected = mergedList.reduce((s, m) => s + (m.collectedAmount || 0), 0);
        const sumPending = mergedList.reduce((s, m) => s + (m.pendingAmount || 0), 0);
        const sumExpected = sumCollected + sumPending;
        setOverview(prev => ({
          ...(prev || {}),
          activeGroups: targetGroups.filter(g => ['ongoing', 'active'].includes(String(g.status || '').toLowerCase())).length || targetGroups.length,
          totalGroups: targetGroups.length,
          totalPoolValue: targetGroups.reduce((s, g) => s + (g.amount || 0), 0),
          currentMonthToCollect: focusRow.expectedAmount,
          currentMonthCollected: focusRow.collectedAmount,
          currentMonthPending: focusRow.pendingAmount,
          currentMonthNum: focusRow.month,
          currentMonthYear: focusRow.year,
          currentMonthLabel: `${focusRow.monthName} ${focusRow.year}`,
          totalCollected: sumCollected,
          totalPending: sumPending,
          totalInflowExpected: sumExpected
        }));
      }
    } catch (err) {
      if (reqId !== dataReqRef.current) return;
      console.error('Cumulative fetch error:', err);
      setErrorMsg('Network error loading cumulative monthly collections.');
    } finally {
      if (reqId === dataReqRef.current) {
        setLoadingData(false);
      }
    }
  }, [groupsList]);

  // Initial mount fetch
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        fetchOverviewAndGroups(String(CURRENT_YEAR), String(CURRENT_MONTH_1));
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-fetch tab details whenever Tab, Group, Year, or Month changes
  useEffect(() => {
    let cancelled = false;
    if (groupsList.length === 0) return undefined;
    Promise.resolve().then(() => {
      if (cancelled) return;
      if (activeTab === 'respective' && selectedGroupId) {
        fetchRespectiveMonth(selectedGroupId, selectedYear, selectedMonth);
      } else if (activeTab === 'cumulative') {
        fetchCumulative(selectedYear, selectedMonth, groupsList);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, selectedGroupId, selectedYear, selectedMonth, groupsList, fetchRespectiveMonth, fetchCumulative]);

  // ── User Interaction Handlers ──
  const handleRefresh = async () => {
    setRefreshing(true);
    setLoadingOverview(true);
    setLoadingData(true);
    setErrorMsg('');
    const freshGroups = await fetchOverviewAndGroups(selectedYear, selectedMonth);
    if (activeTab === 'respective' && selectedGroupId) {
      await fetchRespectiveMonth(selectedGroupId, selectedYear, selectedMonth);
    } else if (activeTab === 'cumulative') {
      await fetchCumulative(selectedYear, selectedMonth, freshGroups || groupsList);
    } else {
      setLoadingData(false);
    }
    setRefreshing(false);
  };

  const handleSelectTab = (tab) => {
    if (tab !== activeTab) {
      setLoadingData(true);
      setSearchQuery('');
      if (tab === 'respective' && !selectedMonth) {
        setSelectedMonth(String(CURRENT_MONTH_1));
      }
      if (tab === 'respective' && !selectedYear) {
        setSelectedYear(String(CURRENT_YEAR));
      }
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
    setLoadingOverview(true);
    setLoadingData(true);
    setQuickCalcOverride(null);
    setSelectedYear(nextYear);
    fetchOverviewAndGroups(nextYear, selectedMonth);
  };

  const handleMonthChange = (nextMonth) => {
    setLoadingOverview(true);
    setLoadingData(true);
    setQuickCalcOverride(null);
    setSelectedMonth(nextMonth);
    fetchOverviewAndGroups(selectedYear, nextMonth);
  };

  // Dynamic Year Options
  const yearOptions = useMemo(() => {
    const yearSet = new Set([CURRENT_YEAR, ...(overview?.availableYears || [])]);
    cumulativeMonths.forEach(m => m.year && yearSet.add(Number(m.year)));
    if (selectedYear) yearSet.add(Number(selectedYear));
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [overview, cumulativeMonths, selectedYear]);

  // Active group metadata
  const currentGroup = useMemo(() => {
    const fromList = groupsList.find(g => g.id === Number(selectedGroupId));
    if (cycleData && cycleData.groupId === Number(selectedGroupId)) {
      return { ...fromList, ...cycleData.group };
    }
    return fromList || null;
  }, [groupsList, selectedGroupId, cycleData]);

  // Filtered Subscribers for Tab 1
  const filteredSubscribers = useMemo(() => {
    const list = cycleData?.subscribers || [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter(s => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (s.name || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.receiptNumber || '').toLowerCase().includes(q)
      );
    });
  }, [cycleData, searchQuery, statusFilter]);

  const subscriberTotals = useMemo(() => {
    return filteredSubscribers.reduce(
      (acc, s) => ({
        due: acc.due + (s.dueAmount || 0),
        paid: acc.paid + (s.paidAmount || 0),
        balance: acc.balance + (s.balanceAmount || 0),
        paidCount: acc.paidCount + (s.status === 'paid' ? 1 : 0)
      }),
      { due: 0, paid: 0, balance: 0, paidCount: 0 }
    );
  }, [filteredSubscribers]);

  // Tab 1 live month summary cards sync (reflects exact live subscriber cycle if currently viewing Respective Ledger)
  const displayedOverview = useMemo(() => {
    if (activeTab === 'respective' && cycleData) {
      return {
        ...(overview || {}),
        activeGroups: groupsList.filter(g => ['ongoing', 'active'].includes(String(g.status || '').toLowerCase())).length || groupsList.length,
        totalGroups: groupsList.length,
        totalPoolValue: groupsList.reduce((s, g) => s + (g.amount || 0), 0),
        currentMonthToCollect: cycleData.expectedInflow,
        currentMonthCollected: cycleData.collectedInflow,
        currentMonthPending: cycleData.pendingInflow,
        currentMonthLabel: `${getMonthName(cycleData.month)} ${cycleData.year} · ${cycleData.group?.name || ''}`
      };
    }
    if (overview?.currentMonthNum && overview?.currentMonthYear) {
      return {
        ...overview,
        currentMonthLabel: `${getMonthName(overview.currentMonthNum)} ${overview.currentMonthYear}`
      };
    }
    return overview;
  }, [activeTab, cycleData, overview, groupsList, getMonthName]);

  // Filtered Cumulative Months for Tab 2
  const filteredCumulativeMonths = useMemo(() => {
    const list = cumulativeMonths || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(m =>
      m.monthName.toLowerCase().includes(q) ||
      getMonthName(m.month).toLowerCase().includes(q) ||
      m.period.includes(q) ||
      m.year.toString().includes(q) ||
      (m.groups || []).some(g => g.groupName.toLowerCase().includes(q))
    );
  }, [cumulativeMonths, searchQuery, getMonthName]);

  const cumulativeTotals = useMemo(() => {
    return filteredCumulativeMonths.reduce(
      (acc, m) => ({
        toCollect: acc.toCollect + (m.expectedAmount || 0),
        collected: acc.collected + (m.collectedAmount || 0),
        balance: acc.balance + (m.pendingAmount || 0)
      }),
      { toCollect: 0, collected: 0, balance: 0 }
    );
  }, [filteredCumulativeMonths]);

  // Quick Calc derived values
  const defaultQuickCalc = useMemo(() => {
    const baseMonth = filteredCumulativeMonths[0];
    if (!baseMonth) {
      return {
        period: '',
        label: selectedMonth ? `${getMonthName(selectedMonth)} ${selectedYear || CURRENT_YEAR}` : t('Custom'),
        members: currentGroup?.currentMembers || currentGroup?.totalMembers || 2,
        perMemberDue: currentGroup?.monthlyAmount || 2500,
        discountPerMember: 0,
        collectedAmount: 0
      };
    }
    const totalMembers = (baseMonth.groups || []).reduce((sum, g) => sum + (g.memberCount || 0), 0) || (baseMonth.paidCount + baseMonth.pendingCount) || 1;
    const perMemberDue = totalMembers > 0 ? Math.round(baseMonth.expectedAmount / totalMembers) : 0;
    return {
      period: baseMonth.period,
      label: `${getMonthName(baseMonth.month)} ${baseMonth.year}`,
      members: totalMembers,
      perMemberDue,
      discountPerMember: 0,
      collectedAmount: baseMonth.collectedAmount || 0
    };
  }, [filteredCumulativeMonths, currentGroup, selectedMonth, selectedYear, getMonthName, t]);

  const quickCalc = quickCalcOverride || defaultQuickCalc;

  const quickCalcOutputs = useMemo(() => {
    const members = Math.max(0, Number(quickCalc.members) || 0);
    const due = Math.max(0, Number(quickCalc.perMemberDue) || 0);
    const disc = Math.max(0, Number(quickCalc.discountPerMember) || 0);
    const collected = Math.max(0, Number(quickCalc.collectedAmount) || 0);
    const netPerMember = Math.max(0, due - disc);
    const totalToCollect = members * netPerMember;
    const balanceLeft = Math.max(0, totalToCollect - collected);
    return { netPerMember, totalToCollect, balanceLeft };
  }, [quickCalc]);

  const loadMonthIntoQuickCalc = (m) => {
    if (!m) return;
    const totalMembers = (m.groups || []).reduce((sum, g) => sum + (g.memberCount || 0), 0) || (m.paidCount + m.pendingCount) || 1;
    const perMemberDue = totalMembers > 0 ? Math.round(m.expectedAmount / totalMembers) : 0;
    setQuickCalcOverride({
      period: m.period,
      label: `${getMonthName(m.month)} ${m.year}`,
      members: totalMembers,
      perMemberDue,
      discountPerMember: 0,
      collectedAmount: m.collectedAmount || 0
    });
  };

  // ── Export CSV ──
  const exportToCSV = () => {
    if (activeTab === 'respective' && filteredSubscribers.length > 0 && cycleData) {
      const filename = `${(currentGroup?.name || 'Chit').replace(/\s+/g, '_')}_${cycleData.monthName}_${cycleData.year}_Members.csv`;
      const rows = [
        ['#', t('Member Name'), t('Phone Number'), t('Amount Due'), t('Paid Amount'), t('Balance'), t('Status'), t('Payment Mode'), t('Receipt #')],
        ...filteredSubscribers.map((s, idx) => [
          idx + 1,
          s.name,
          s.phone,
          s.dueAmount,
          s.paidAmount,
          s.balanceAmount,
          t(s.status),
          s.paymentMethod,
          s.receiptNumber
        ])
      ];
      downloadCsvRows(filename, rows);
    } else if (activeTab === 'cumulative' && filteredCumulativeMonths.length > 0) {
      const filename = `Cumulative_Monthly_Collection_Targets${selectedYear ? `_${selectedYear}` : ''}.csv`;
      const rows = [
        [t('Period'), t('Month & Year'), t('Active Pools'), t('To Collect'), t('Collected'), t('Balance To Collect')],
        ...filteredCumulativeMonths.map(m => [
          m.period,
          `${getMonthName(m.month)} ${m.year}`,
          m.activeGroupsCount,
          m.expectedAmount,
          m.collectedAmount,
          m.pendingAmount
        ])
      ];
      downloadCsvRows(filename, rows);
    }
  };

  const canExport =
    (activeTab === 'respective' && filteredSubscribers.length > 0) ||
    (activeTab === 'cumulative' && filteredCumulativeMonths.length > 0);

  return (
    <div className="mc-page">
      {/* ── 1. Toolbar Container ── */}
      <div className="mc-header-container">
        <div className="mc-toolbar-row">
          <div className="mc-tabs-wrapper" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'respective'}
              className={`mc-tab-btn ${activeTab === 'respective' ? 'active' : ''}`}
              onClick={() => handleSelectTab('respective')}
            >
              <Layers size={15} />
              <span>{t('Respective Ledger')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cumulative'}
              className={`mc-tab-btn ${activeTab === 'cumulative' ? 'active' : ''}`}
              onClick={() => handleSelectTab('cumulative')}
            >
              <BarChart3 size={15} />
              <span>{t('Cumulative Pool')}</span>
            </button>
          </div>

          <div className="mc-filters-wrapper">
            {/* Month Filter */}
            <div className="mc-select-wrap">
              <Calendar size={14} className="mc-select-icon" />
              <select
                aria-label={t('Filter by month')}
                value={selectedMonth}
                onChange={(e) => handleMonthChange(e.target.value)}
                className="mc-select"
              >
                {activeTab === 'cumulative' && <option value="">{t('All Months')}</option>}
                {MONTH_NAMES.map((mName, idx) => (
                  <option key={mName} value={String(idx + 1)}>
                    {getMonthName(idx + 1)}
                  </option>
                ))}
              </select>
            </div>

            {/* Year Filter */}
            <div className="mc-select-wrap">
              <Calendar size={14} className="mc-select-icon" />
              <select
                aria-label={t('Filter by year')}
                value={selectedYear}
                onChange={(e) => handleYearChange(e.target.value)}
                className="mc-select"
              >
                {activeTab === 'cumulative' && <option value="">{t('All Years')}</option>}
                {yearOptions.map(yr => (
                  <option key={yr} value={String(yr)}>{yr}</option>
                ))}
              </select>
            </div>

            {/* Search Input */}
            <div className="mc-search-wrap">
              <Search size={14} className="mc-search-icon" />
              <input
                type="text"
                placeholder={activeTab === 'cumulative' ? t('Search month or group...') : t('Search member name or phone...')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="mc-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="mc-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('Clear search')}
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <button
              type="button"
              className="mc-btn-secondary"
              onClick={handleRefresh}
              disabled={refreshing}
              title={t('Refresh database records')}
            >
              <RefreshCw size={14} className={refreshing ? 'mc-spin' : ''} />
              <span>{t('Refresh')}</span>
            </button>

            <button
              type="button"
              className="mc-btn-primary"
              onClick={exportToCSV}
              disabled={!canExport}
              title={t('Export current view to CSV')}
            >
              <Download size={14} />
              <span>{t('Export CSV')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Error Banner ── */}
      {errorMsg && (
        <div className="mc-error-banner" role="alert">
          <div className="mc-error-left">
            <AlertTriangle size={16} />
            <span>{t(errorMsg)}</span>
          </div>
          <div className="mc-error-actions">
            <button type="button" className="mc-btn-retry" onClick={handleRefresh}>
              {t('Retry')}
            </button>
            <button
              type="button"
              className="mc-modal-close"
              onClick={() => setErrorMsg('')}
              aria-label={t('Dismiss error')}
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ── 2. Top Stat Cards ── */}
      {loadingOverview ? (
        <KpiSkeletonGrid label={t('Loading analytics overview')} />
      ) : (
        <div className="mc-stats-grid">
          <div className="mc-stat-card">
            <div className="mc-stat-icon-wrap green">
              <Coins size={20} />
            </div>
            <div className="mc-stat-info">
              <span className="mc-stat-label">
                {activeTab === 'respective' ? t('Cycle Target') : t('Cumulative Month Target')}
              </span>
              <span className="mc-stat-value">
                {formatCurrency(displayedOverview?.currentMonthToCollect || 0)}
              </span>
              <span className="mc-stat-sub">
                {displayedOverview?.currentMonthLabel || t('Selected Cycle')}
              </span>
            </div>
          </div>

          <div className="mc-stat-card">
            <div className="mc-stat-icon-wrap emerald">
              <CheckCircle2 size={20} />
            </div>
            <div className="mc-stat-info">
              <span className="mc-stat-label">
                {activeTab === 'respective' ? t('Cycle Collected') : t('Total Collected')}
              </span>
              <span className="mc-stat-value text-emerald">
                {formatCurrency(
                  activeTab === 'respective'
                    ? (displayedOverview?.currentMonthCollected || 0)
                    : (displayedOverview?.totalCollected || 0)
                )}
              </span>
              <span className="mc-stat-sub">
                {activeTab === 'respective'
                  ? t('of {amount} due', { amount: formatCurrency(displayedOverview?.currentMonthToCollect || 0) })
                  : t('of {amount} total', { amount: formatCurrency(displayedOverview?.totalInflowExpected || 0) })}
              </span>
            </div>
          </div>

          <div className="mc-stat-card">
            <div className="mc-stat-icon-wrap amber">
              <Clock size={20} />
            </div>
            <div className="mc-stat-info">
              <span className="mc-stat-label">{t('Balance To Collect')}</span>
              <span className="mc-stat-value text-amber">
                {formatCurrency(
                  activeTab === 'respective'
                    ? (displayedOverview?.currentMonthPending || 0)
                    : (displayedOverview?.totalPending || 0)
                )}
              </span>
              <span className="mc-stat-sub">
                {(activeTab === 'respective'
                  ? (displayedOverview?.currentMonthPending || 0)
                  : (displayedOverview?.totalPending || 0)) > 0
                  ? t('Pending subscriber dues')
                  : t('All dues settled')}
              </span>
            </div>
          </div>

          <div className="mc-stat-card">
            <div className="mc-stat-icon-wrap purple">
              <Building2 size={20} />
            </div>
            <div className="mc-stat-info">
              <span className="mc-stat-label">{t('Total Pool Value')}</span>
              <span className="mc-stat-value">
                {formatCurrency(displayedOverview?.totalPoolValue || 0)}
              </span>
              <span className="mc-stat-sub">
                {t('{total} pools · {active} active', { total: displayedOverview?.totalGroups || groupsList.length, active: displayedOverview?.activeGroups || 0 })}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── 3. TAB 1: RESPECTIVE LEDGER (LIVE SUBSCRIBER ROWS FOR SELECTED MONTH) ── */}
      {activeTab === 'respective' && (
        <div className="mc-table-card">
          {loadingOverview ? (
            <GroupBarSkeleton label={t('Loading chit groups')} />
          ) : (
            <>
              <div className="mc-card-topbar">
                <div className="mc-card-topbar-left">
                  <span className="mc-selector-label">
                    <Building2 size={15} color="#2E7D32" />
                    <span>{t('Group:')}</span>
                  </span>
                  <div className="mc-group-chips">
                    {groupsList.length === 0 ? (
                      <span className="mc-stat-sub">{t('No chit groups available')}</span>
                    ) : (
                      groupsList.map(g => (
                        <button
                          key={g.id}
                          type="button"
                          className={`mc-group-chip ${Number(selectedGroupId) === g.id ? 'active' : ''}`}
                          onClick={() => handleSelectGroup(g.id)}
                        >
                          <span>{g.name}</span>
                          <span className="mc-chip-amount">{formatCurrency(g.amount)}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>

                <div className="mc-card-topbar-right">
                  <div className="mc-filter-pills" role="group" aria-label={t('Filter by payment status')}>
                    {[
                      { id: 'all', label: t('All') },
                      { id: 'paid', label: t('Paid') },
                      { id: 'pending', label: t('Pending') },
                      { id: 'overdue', label: t('Overdue') }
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
                </div>
              </div>

              {currentGroup && (
                <div className="mc-group-meta-strip">
                  <div className="mc-meta-inline">
                    <span className="mc-meta-name">{currentGroup.name}</span>
                    <span className="mc-status-pill">{t(currentGroup.status || 'Active')}</span>
                    <span className="mc-meta-sep">•</span>
                    <span>{t('Pool:')} <strong>{formatCurrency(currentGroup.amount || 0)}</strong></span>
                    <span className="mc-meta-sep">•</span>
                    <span>
                      {t('Period:')} <strong>
                        {getMonthName(Number(selectedMonth) || CURRENT_MONTH_1)} {selectedYear || CURRENT_YEAR}
                      </strong>
                    </span>
                    {cycleData && (
                      <>
                        <span className="mc-meta-sep">•</span>
                        <span>{t('Per Member Due:')} <strong>{formatCurrency(cycleData.netPayable)}</strong></span>
                      </>
                    )}
                    {cycleData?.winner?.name && (
                      <>
                        <span className="mc-meta-sep">•</span>
                        <span>
                          <Award size={13} style={{ verticalAlign: 'middle', marginRight: 4, color: '#d97706' }} />
                          {t('Winner:')} <strong>{cycleData.winner.name}</strong>
                        </span>
                      </>
                    )}
                  </div>

                  <div className="mc-meta-metrics">
                    {cycleData && (
                      <>
                        <span>{t('To Collect:')} <strong>{formatCurrency(cycleData.expectedInflow)}</strong></span>
                        <span>{t('Collected:')} <strong className="text-emerald">{formatCurrency(cycleData.collectedInflow)}</strong></span>
                        <span>{t('Balance:')} <strong className={cycleData.pendingInflow > 0 ? 'text-amber' : ''}>{formatCurrency(cycleData.pendingInflow)}</strong></span>
                      </>
                    )}
                    <span className="mc-table-counter">
                      {loadingData ? t('Loading...') : t('{count} Members', { count: filteredSubscribers.length })}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}

          <div className="mc-table-container">
            <table className="mc-table mc-table-ledger">
              <thead>
                <tr>
                  <th className="center" style={{ width: '56px' }}>#</th>
                  <th style={{ width: '25%' }}>{t('Member Name')}</th>
                  <th style={{ width: '17%' }}>{t('Phone')}</th>
                  <th className="num" style={{ width: '14%' }}>{t('Amount Due')}</th>
                  <th className="num" style={{ width: '13%' }}>{t('Paid')}</th>
                  <th className="num" style={{ width: '14%' }}>{t('Balance')}</th>
                  <th className="center" style={{ width: '17%' }}>{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {loadingData ? (
                  <TableSkeletonRows columns={7} rows={5} />
                ) : filteredSubscribers.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="mc-empty-td">
                      <Users size={34} color="#94a3b8" />
                      <p>{t('No subscriber payment records found for {month} {year}.', { month: getMonthName(Number(selectedMonth) || CURRENT_MONTH_1), year: selectedYear || CURRENT_YEAR })}</p>
                    </td>
                  </tr>
                ) : (
                  filteredSubscribers.map((s, idx) => (
                    <tr key={s.id || `${s.userId}-${idx}`}>
                      <td className="center" style={{ color: '#6B7A6E', fontWeight: 600 }}>{idx + 1}</td>
                      <td>
                        <strong>{s.name}</strong>
                        {s.status === 'paid' && s.receiptNumber && s.receiptNumber !== '—' && (
                          <div style={{ fontSize: 12, color: '#6B7A6E', marginTop: 2 }}>
                            {s.paymentMethod !== '—' ? `${t(s.paymentMethod)} · ` : ''}{s.receiptNumber}
                          </div>
                        )}
                      </td>
                      <td style={{ color: '#4A564C', fontVariantNumeric: 'tabular-nums' }}>{s.phone}</td>
                      <td className="num">{formatCurrency(s.dueAmount)}</td>
                      <td className="num">
                        {s.paidAmount > 0 ? (
                          <span className="mc-collected-val">{formatCurrency(s.paidAmount)}</span>
                        ) : (
                          <span className="mc-zero-val">₹0</span>
                        )}
                      </td>
                      <td className="num">
                        {s.balanceAmount > 0 ? (
                          <span className="mc-pending-val">{formatCurrency(s.balanceAmount)}</span>
                        ) : (
                          <span className="mc-zero-val">₹0</span>
                        )}
                      </td>
                      <td className="center">
                        {s.status === 'paid' ? (
                          <span className="mc-badge-status paid">
                            <CheckCircle2 size={12} /> {t('Paid')}
                          </span>
                        ) : s.status === 'overdue' ? (
                          <span className="mc-badge-status pending">
                            <AlertTriangle size={12} /> {t('Overdue')}
                          </span>
                        ) : (
                          <span className="mc-badge-status partial">
                            <Clock size={12} /> {t('Pending')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {!loadingData && filteredSubscribers.length > 0 && (
                <tfoot>
                  <tr className="mc-tfoot-row">
                    <td colSpan="3">
                      {t('Total ({members} Members · {paid} Paid)', { members: filteredSubscribers.length, paid: subscriberTotals.paidCount })}
                    </td>
                    <td className="num">{formatCurrency(subscriberTotals.due)}</td>
                    <td className="num text-emerald">{formatCurrency(subscriberTotals.paid)}</td>
                    <td className="num text-amber">{formatCurrency(subscriberTotals.balance)}</td>
                    <td className="center" style={{ fontSize: 12, color: '#4A564C', fontWeight: 700 }}>
                      {subscriberTotals.due > 0
                        ? `${Math.round((subscriberTotals.paid / subscriberTotals.due) * 100)}% ${t('Collected')}`
                        : '0%'}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* ── 4. TAB 2: CUMULATIVE POOL (MONTHLY COLLECTIBLE + QUICK CALC BAR) ── */}
      {activeTab === 'cumulative' && (
        <div className="mc-table-card">
          <div className="mc-table-title-bar">
            <div>
              <h3 className="mc-table-title">{t('Cumulative Monthly Collection Targets')}</h3>
              <span className="mc-table-subtitle">
                {t('Exact monthly amounts needed to collect across all active chit pools. Click any month row to load it or inspect pools.')}
              </span>
            </div>
            <span className="mc-table-counter">
              {loadingData ? t('Loading...') : t('{count} Active Months', { count: filteredCumulativeMonths.length })}
            </span>
          </div>

          {/* Quick Monthly Calculation Bar */}
          <div className="mc-quick-calc-bar">
            <div className="mc-qcalc-inputs">
              <span className="mc-selector-label">
                <Calculator size={15} color="#2E7D32" />
                <span>{t('Quick Calc ({label}):', { label: quickCalc.isCustom ? t('Custom') : quickCalc.label })}</span>
              </span>

              {filteredCumulativeMonths.length > 0 && (
                <select
                  aria-label={t('Pick month for quick calculation')}
                  className="mc-select"
                  style={{ height: 34, fontSize: 13, paddingLeft: 10 }}
                  value={quickCalc.period || ''}
                  onChange={(e) => {
                    const m = filteredCumulativeMonths.find(item => item.period === e.target.value);
                    if (m) loadMonthIntoQuickCalc(m);
                  }}
                >
                  {filteredCumulativeMonths.map(m => (
                    <option key={m.period} value={m.period}>
                      {getMonthName(m.month)} {m.year}
                    </option>
                  ))}
                </select>
              )}

              <label className="mc-qcalc-field">
                <span>{t('Members')}</span>
                <input
                  type="number"
                  min="1"
                  className="mc-qcalc-input small"
                  value={quickCalc.members}
                  onChange={(e) => setQuickCalcOverride({ ...quickCalc, isCustom: true, members: Number(e.target.value) || 0 })}
                />
              </label>

              <label className="mc-qcalc-field">
                <span>{t('Due/Member (₹)')}</span>
                <input
                  type="number"
                  min="0"
                  step="100"
                  className="mc-qcalc-input"
                  value={quickCalc.perMemberDue}
                  onChange={(e) => setQuickCalcOverride({ ...quickCalc, isCustom: true, perMemberDue: Number(e.target.value) || 0 })}
                />
              </label>

              <label className="mc-qcalc-field">
                <span>{t('Discount/Member (₹)')}</span>
                <input
                  type="number"
                  min="0"
                  step="50"
                  className="mc-qcalc-input"
                  value={quickCalc.discountPerMember}
                  onChange={(e) => setQuickCalcOverride({ ...quickCalc, isCustom: true, discountPerMember: Number(e.target.value) || 0 })}
                />
              </label>

              <label className="mc-qcalc-field">
                <span>{t('Collected (₹)')}</span>
                <input
                  type="number"
                  min="0"
                  step="100"
                  className="mc-qcalc-input"
                  value={quickCalc.collectedAmount}
                  onChange={(e) => setQuickCalcOverride({ ...quickCalc, isCustom: true, collectedAmount: Number(e.target.value) || 0 })}
                />
              </label>

              {quickCalcOverride && (
                <button
                  type="button"
                  className="mc-btn-subscribers"
                  onClick={() => setQuickCalcOverride(null)}
                  title={t('Reset to selected month')}
                >
                  <RotateCcw size={12} />
                  <span>{t('Reset')}</span>
                </button>
              )}
            </div>

            <div className="mc-qcalc-results">
              <div className="mc-qcalc-stat">
                <span>{t('Net / Member')}</span>
                <strong>{formatCurrency(quickCalcOutputs.netPerMember)}</strong>
              </div>
              <div className="mc-qcalc-stat">
                <span>{t('To Collect')}</span>
                <strong className="text-emerald">{formatCurrency(quickCalcOutputs.totalToCollect)}</strong>
              </div>
              <div className="mc-qcalc-stat">
                <span>{t('Balance Left')}</span>
                <strong className={quickCalcOutputs.balanceLeft > 0 ? 'text-amber' : ''}>
                  {formatCurrency(quickCalcOutputs.balanceLeft)}
                </strong>
              </div>
            </div>
          </div>

          <div className="mc-table-container">
            <table className="mc-table">
              <thead>
                <tr>
                  <th>{t('Month & Year')}</th>
                  <th>{t('Active Pools')}</th>
                  <th className="num">{t('To Collect')}</th>
                  <th className="num">{t('Collected')}</th>
                  <th className="num">{t('Balance To Collect')}</th>
                </tr>
              </thead>
              <tbody>
                {loadingData ? (
                  <TableSkeletonRows columns={5} rows={5} />
                ) : filteredCumulativeMonths.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="mc-empty-td">
                      <BarChart3 size={34} color="#94a3b8" />
                      <p>{t('No active collection months match the selected filter.')}</p>
                    </td>
                  </tr>
                ) : (
                  filteredCumulativeMonths.map((m) => {
                    const isExpanded = expandedCumPeriod === m.period;
                    return (
                      <React.Fragment key={m.period}>
                        <tr
                          className={`mc-cum-row clickable ${isExpanded ? 'expanded' : ''}`}
                          onClick={() => {
                            setExpandedCumPeriod(isExpanded ? null : m.period);
                            loadMonthIntoQuickCalc(m);
                          }}
                          title={t('Click to load month in Quick Calc & inspect per-group amounts')}
                        >
                          <td>
                            <div className="mc-cell-period">
                              {isExpanded ? (
                                <ChevronDown size={15} color="#2E7D32" />
                              ) : (
                                <ChevronRight size={15} color="#64748b" />
                              )}
                              <strong>{getMonthName(m.month)} {m.year}</strong>
                            </div>
                          </td>
                          <td>
                            <span className="mc-pools-count">
                              {m.activeGroupsCount === 1 ? t('{count} Pool', { count: m.activeGroupsCount }) : t('{count} Pools', { count: m.activeGroupsCount })}
                            </span>
                          </td>
                          <td className="num">
                            <strong>{formatCurrency(m.expectedAmount)}</strong>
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
                        </tr>

                        {isExpanded && (
                          <tr className="mc-cum-breakdown-row">
                            <td colSpan="5">
                              {(m.groups || []).length === 0 ? (
                                <span className="mc-stat-sub">{t('No per-group details available for this month.')}</span>
                              ) : (
                                <div className="mc-cum-group-grid">
                                  {m.groups.map(gb => (
                                    <div key={gb.groupId} className="mc-cum-group-card">
                                      <div className="mc-cum-gc-top">
                                        <strong>
                                          {gb.groupName} ({gb.memberCount} × {formatCurrency(gb.perMemberDue)})
                                        </strong>
                                        <button
                                          type="button"
                                          className="mc-cum-gc-link"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setLoadingData(true);
                                            setSelectedGroupId(gb.groupId);
                                            setSelectedYear(String(m.year));
                                            setSelectedMonth(String(m.month));
                                            setStatusFilter('all');
                                            setActiveTab('respective');
                                          }}
                                        >
                                          <span>{t('Members')}</span>
                                          <ArrowRight size={12} />
                                        </button>
                                      </div>
                                      <div className="mc-cum-gc-metrics">
                                        <span>{t('To Collect:')} <strong>{formatCurrency(gb.expectedAmount)}</strong></span>
                                        <span>{t('Paid:')} <strong className="text-emerald">{formatCurrency(gb.collectedAmount)}</strong></span>
                                        <span>{t('Bal:')} <strong className={gb.pendingAmount > 0 ? 'text-amber' : ''}>{formatCurrency(gb.pendingAmount)}</strong></span>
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
                    <td>{t('Total ({count} Months)', { count: filteredCumulativeMonths.length })}</td>
                    <td>—</td>
                    <td className="num">{formatCurrency(cumulativeTotals.toCollect)}</td>
                    <td className="num text-emerald">{formatCurrency(cumulativeTotals.collected)}</td>
                    <td className="num text-amber">{formatCurrency(cumulativeTotals.balance)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default MonthlyCollections;
