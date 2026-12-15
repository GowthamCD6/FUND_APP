import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../../api/apiClient.js';
import {
  Download, ArrowLeft, FileSpreadsheet, FileJson, FileText, FileCode, Globe,
  Check, Search, Users, Layers, Loader2, AlertCircle, RefreshCw, Filter,
  FolderKanban, Calendar, Award, CreditCard, Grid3X3, Info, CheckSquare, Square,
  X, Wallet, TrendingUp, Clock
} from 'lucide-react';
import {
  generateXlsxBlob,
  generateCsvContent,
  generateXmlContent,
  generateHtmlReport,
  openPrintPdfReport,
  triggerDownload,
  sanitizeFilename,
  buildSingleGroupExportPackage,
  assembleGroupDossier,
} from './exportGenerators';
import './DataExportPage.css';
import { useLanguage } from '../../../../context/LanguageContext.jsx';

const FORMAT_OPTIONS = [
  { id: 'xlsx', label: 'Excel (.xlsx)', desc: 'Multi-sheet workbook', icon: FileSpreadsheet, color: '#059669' },
  { id: 'csv', label: 'CSV (.csv)', desc: 'Excel-safe UTF-8', icon: FileSpreadsheet, color: '#0d9488' },
  { id: 'json', label: 'JSON (.json)', desc: 'Structured data', icon: FileJson, color: '#2563eb' },
  { id: 'pdf', label: 'PDF Report', desc: 'Print-ready dossier', icon: FileText, color: '#dc2626' },
  { id: 'html', label: 'HTML (.html)', desc: 'Interactive web report', icon: Globe, color: '#7c3aed' },
  { id: 'xml', label: 'XML (.xml)', desc: 'ERP / Tally schema', icon: FileCode, color: '#d97706' },
];

const GROUP_SECTION_OPTIONS = [
  { key: 'overview', label: 'Overview & Summary', icon: Info },
  { key: 'members', label: 'Members Roster', icon: Users },
  { key: 'cycles', label: 'Monthly Cycles', icon: Calendar },
  { key: 'auctions', label: 'Auction History', icon: Award },
  { key: 'payments', label: 'Payment Ledger', icon: CreditCard },
  { key: 'matrix', label: 'Payment Matrix', icon: Grid3X3 },
];

const USER_COLUMN_DEFS = [
  { key: 'id', label: 'ID', get: (u) => u.id || u.user_id || '' },
  { key: 'name', label: 'Name', get: (u) => u.name || u.username || '' },
  { key: 'phone', label: 'Phone', get: (u) => u.phone || '' },
  { key: 'role', label: 'Role', get: (u) => u.type || u.role || 'User' },
  { key: 'status', label: 'Status', get: (u) => (u.is_active === 0 || u.isActive === 0 ? 'Blocked' : 'Active') },
  { key: 'nickname', label: 'Nickname', get: (u) => u.nickname || u.nick_name || '' },
  { key: 'email', label: 'Email', get: (u) => u.email || u.mail || '' },
  { key: 'yearOfBirth', label: 'Year of Birth', get: (u) => u.yearOfBirth || u.year_of_birth || '' },
  { key: 'contributedGroups', label: 'Groups', get: (u) => u.contributedGroups || '' },
  { key: 'joinedDate', label: 'Joined Date', get: (u) => u.joinedDate || u.created_at || '' },
];

const GROUP_COLUMN_DEFS = [
  { key: 'id', label: 'ID', get: (g) => g.id || '' },
  { key: 'name', label: 'Group Name', get: (g) => g.group_name || g.name || '' },
  { key: 'groupAmount', label: 'Pool Amount (INR)', get: (g) => Number(g.group_amount ?? g.groupAmount ?? 0) },
  { key: 'monthlyAmount', label: 'Monthly Installment (INR)', get: (g) => Number(g.monthly_amount ?? g.monthlyAmount ?? 0) },
  { key: 'totalMembers', label: 'Members Cap', get: (g) => Number(g.total_members ?? g.totalMembers ?? 0) },
  { key: 'currentMembers', label: 'Enrolled Members', get: (g) => Number(g.current_members ?? g.currentMembers ?? 0) },
  { key: 'duration', label: 'Duration (Months)', get: (g) => Number(g.duration ?? 0) },
  { key: 'completedCycles', label: 'Completed Auctions', get: (g) => Number(g.completedCycles ?? 0) },
  { key: 'collectedAmount', label: 'Collected Amount (INR)', get: (g) => Number(g.collectedAmount ?? 0) },
  { key: 'status', label: 'Status', get: (g) => g.status || 'Not Started' },
  { key: 'startDate', label: 'Start Date', get: (g) => (g.start_date ? String(g.start_date).slice(0, 10) : '') },
];

const fmtINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

const DataExportPage = () => {
  const navigate = useNavigate();
  const { t } = useLanguage();

  // Mode & Format
  const [exportType, setExportType] = useState('single_group'); // 'single_group' | 'users' | 'groups'
  const [format, setFormat] = useState('xlsx'); // 'xlsx' | 'csv' | 'json' | 'pdf' | 'html' | 'xml'

  // Base lists
  const [users, setUsers] = useState([]);
  const [groups, setGroups] = useState([]);
  const usersRef = useRef([]);
  const groupsRef = useRef([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Single-Group Complete Dossier state
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [groupDossier, setGroupDossier] = useState(null);
  const [loadingDossier, setLoadingDossier] = useState(false);
  const [activeGroupTab, setActiveGroupTab] = useState('overview');
  const [enabledSections, setEnabledSections] = useState({
    overview: true,
    members: true,
    cycles: true,
    auctions: true,
    payments: true,
    matrix: true,
  });
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all'); // 'all' | 'paid' | 'pending' | 'overdue'
  const [periodFrom, setPeriodFrom] = useState('');
  const [periodTo, setPeriodTo] = useState('');

  // Directory (users / groups) filters, column picker & selection
  const [selectionMode, setSelectionMode] = useState('all'); // 'all' | 'specific'
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedUserCols, setSelectedUserCols] = useState(
    () => new Set(['id', 'name', 'phone', 'role', 'status', 'contributedGroups', 'joinedDate'])
  );
  const [selectedGroupCols, setSelectedGroupCols] = useState(
    () => new Set(['id', 'name', 'groupAmount', 'monthlyAmount', 'currentMembers', 'totalMembers', 'duration', 'collectedAmount', 'status', 'startDate'])
  );

  const [search, setSearch] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [uRes, gRes] = await Promise.all([
        makeRequest('/admin/users/getAllUsers'),
        makeRequest('/admin/groups/getGroups'),
      ]);
      const [uData, gData] = await Promise.all([safeJson(uRes), safeJson(gRes)]);

      if (uData.success) {
        const nextUsers = uData.data || [];
        usersRef.current = nextUsers;
        setUsers(nextUsers);
      }
      if (gData.success) {
        const fetchedGroups = gData.data || [];
        groupsRef.current = fetchedGroups;
        setGroups(fetchedGroups);
        if (fetchedGroups.length > 0) {
          setSelectedGroupId((prev) => prev || String(fetchedGroups[0].id));
        }
      }
    } catch {
      setErrorMsg(t('Failed to load records for export.'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  const fetchGroupDossier = useCallback(async (groupId) => {
    if (!groupId) {
      setGroupDossier(null);
      return;
    }
    setLoadingDossier(true);
    setErrorMsg('');
    try {
      const now = new Date();
      const curMonth = now.getMonth();
      const curYear = now.getFullYear();

      const safeFetchJson = async (path) => {
        const res = await makeRequest(path);
        if (!res.ok) return null;
        return safeJson(res);
      };

      const [membersRes, auctionsRes, analyticsRes, reportRes] = await Promise.allSettled([
        safeFetchJson(`/admin/groups/getMembers?groupId=${encodeURIComponent(groupId)}`),
        safeFetchJson(`/admin/groups/getCompletedAuctions?groupId=${encodeURIComponent(groupId)}`),
        safeFetchJson(`/admin/collections/analytics/group-monthly?groupId=${encodeURIComponent(groupId)}`),
        safeFetchJson(`/admin/reports/group-members?groupId=${encodeURIComponent(groupId)}&month=${curMonth}&year=${curYear}`),
      ]);

      const membersData = membersRes.status === 'fulfilled' ? membersRes.value : null;
      const auctionsData = auctionsRes.status === 'fulfilled' ? auctionsRes.value : null;
      const analyticsData = analyticsRes.status === 'fulfilled' ? analyticsRes.value : null;
      const reportData = reportRes.status === 'fulfilled' ? reportRes.value : null;

      if (!membersData?.success && !analyticsData?.success && !reportData?.success) {
        throw new Error(t('Unable to load group details from server.'));
      }

      const groupSummary = groupsRef.current.find((g) => String(g.id) === String(groupId)) || {};
      const assembled = assembleGroupDossier({
        groupSummary,
        allUsers: usersRef.current,
        membersList: membersData?.members || [],
        auctionsList: auctionsData?.data || [],
        analyticsData: analyticsData?.data || null,
        reportData: reportData?.data || null,
      });

      setGroupDossier(assembled);
      setPeriodFrom('');
      setPeriodTo('');
      setPaymentStatusFilter('all');
    } catch (err) {
      setGroupDossier(null);
      setErrorMsg(err.message || t('Failed to load single group data.'));
    } finally {
      setLoadingDossier(false);
    }
  }, [t]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchData();
    });
    return () => {
      active = false;
    };
  }, [fetchData]);

  useEffect(() => {
    if (exportType !== 'single_group' || !selectedGroupId) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchGroupDossier(selectedGroupId);
    });
    return () => {
      active = false;
    };
  }, [exportType, selectedGroupId, fetchGroupDossier]);

  const handleRefresh = () => {
    fetchData();
    if (exportType === 'single_group' && selectedGroupId) {
      fetchGroupDossier(selectedGroupId);
    }
  };

  // Single group export package (reused by both preview & file generators)
  const groupExportPackage = useMemo(() => {
    if (!groupDossier) return null;
    return buildSingleGroupExportPackage(groupDossier, {
      sections: enabledSections,
      paymentStatusFilter,
      periodFrom,
      periodTo,
    });
  }, [groupDossier, enabledSections, paymentStatusFilter, periodFrom, periodTo]);

  // Filtered directory list for 'users' or 'groups'
  const currentDirectoryList = useMemo(() => {
    const base = exportType === 'users' ? users : groups;
    return base.filter((item) => {
      if (exportType === 'users') {
        const isBlocked = item.is_active === 0 || item.isActive === 0;
        const role = String(item.type || item.role || 'User').toLowerCase();
        if (statusFilter === 'active' && isBlocked) return false;
        if (statusFilter === 'blocked' && !isBlocked) return false;
        if (statusFilter === 'admin' && role !== 'admin') return false;
        if (statusFilter === 'user' && role === 'admin') return false;
      } else if (exportType === 'groups') {
        const st = String(item.status || '').toLowerCase();
        if (statusFilter === 'ongoing' && !st.includes('ongoing') && !st.includes('active')) return false;
        if (statusFilter === 'completed' && !st.includes('completed')) return false;
        if (statusFilter === 'not_started' && !st.includes('not')) return false;
      }

      const q = search.trim().toLowerCase();
      if (!q) return true;
      if (exportType === 'users') {
        return (
          (item.name || item.username || '').toLowerCase().includes(q) ||
          (item.phone || '').includes(q) ||
          (item.contributedGroups || '').toLowerCase().includes(q)
        );
      }
      return (
        (item.name || item.group_name || '').toLowerCase().includes(q) ||
        String(item.groupAmount || item.group_amount || '').includes(q)
      );
    });
  }, [exportType, users, groups, statusFilter, search]);

  const activeColDefs = useMemo(() => {
    const defs = exportType === 'users' ? USER_COLUMN_DEFS : GROUP_COLUMN_DEFS;
    const picked = exportType === 'users' ? selectedUserCols : selectedGroupCols;
    const filtered = defs.filter((c) => picked.has(c.key));
    return filtered.length > 0 ? filtered : defs.slice(0, 4);
  }, [exportType, selectedUserCols, selectedGroupCols]);

  const toggleColumn = (key) => {
    const setter = exportType === 'users' ? setSelectedUserCols : setSelectedGroupCols;
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        if (next.size > 1) next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleSection = (key) => {
    setEnabledSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      currentDirectoryList.forEach((item) => next.add(item.id || item.user_id));
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  const dateStamp = new Date().toISOString().slice(0, 10);

  const targetFilename = useMemo(() => {
    const ext = format === 'pdf' ? 'pdf' : format;
    if (exportType === 'single_group') {
      const gName = sanitizeFilename(groupDossier?.group?.groupName || 'group');
      return `dk_group_${gName}_complete_${dateStamp}.${ext}`;
    }
    return `dk_${exportType}_${dateStamp}.${ext}`;
  }, [exportType, format, groupDossier, dateStamp]);

  const enabledSectionCount = Object.values(enabledSections).filter(Boolean).length;

  // Main Export Handler (supports all 3 modes & all 6 formats)
  const handleExport = (overrideSections = null, overrideFormat = null) => {
    const targetFormat = overrideFormat || format;
    setExporting(true);
    try {
      if (exportType === 'single_group') {
        if (!groupDossier || !groupExportPackage) {
          alert(t('Please select a chit group first.'));
          return;
        }
        const pkg = overrideSections
          ? buildSingleGroupExportPackage(groupDossier, {
              sections: overrideSections,
              paymentStatusFilter,
              periodFrom,
              periodTo,
            })
          : groupExportPackage;

        if (pkg.exportSections.length === 0) {
          alert(t('Please select at least one data section to export.'));
          return;
        }

        const gName = sanitizeFilename(groupDossier.group.groupName);
        const baseName = overrideSections ? `dk_group_${gName}_${activeGroupTab}_${dateStamp}` : `dk_group_${gName}_complete_${dateStamp}`;

        if (targetFormat === 'xlsx') {
          const sheets = pkg.exportSections.map((s) => ({
            name: s.sheetName || s.title,
            headers: s.headers,
            rows: s.rows,
          }));
          const blob = generateXlsxBlob(sheets);
          triggerDownload(blob, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `${baseName}.xlsx`);
        } else if (targetFormat === 'csv') {
          const csv = generateCsvContent(pkg.exportSections);
          triggerDownload(csv, 'text/csv;charset=utf-8;', `${baseName}.csv`);
        } else if (targetFormat === 'json') {
          const json = JSON.stringify(pkg.jsonPayload, null, 2);
          triggerDownload(json, 'application/json;charset=utf-8;', `${baseName}.json`);
        } else if (targetFormat === 'xml') {
          const xml = generateXmlContent(
            'ChitGroupExport',
            {
              groupName: groupDossier.group.groupName,
              groupCode: groupDossier.group.groupCode,
              exportedAt: groupDossier.exportedAt,
            },
            pkg.exportSections
          );
          triggerDownload(xml, 'application/xml;charset=utf-8;', `${baseName}.xml`);
        } else if (targetFormat === 'html') {
          const html = generateHtmlReport({
            title: `${groupDossier.group.groupName} — Complete Group Audit`,
            subtitle: `Code: ${groupDossier.group.groupCode || 'N/A'} • Status: ${groupDossier.group.status} • Duration: ${groupDossier.group.duration} Months`,
            metaCards: pkg.metaCards,
            sections: pkg.exportSections,
          });
          triggerDownload(html, 'text/html;charset=utf-8;', `${baseName}.html`);
        } else if (targetFormat === 'pdf') {
          openPrintPdfReport({
            title: `${groupDossier.group.groupName} — Complete Group Audit`,
            subtitle: `Code: ${groupDossier.group.groupCode || 'N/A'} • Status: ${groupDossier.group.status} • Duration: ${groupDossier.group.duration} Months`,
            metaCards: pkg.metaCards,
            sections: pkg.exportSections,
          });
        }
        return;
      }

      // Directory Exports ('users' or 'groups')
      const targetData =
        selectionMode === 'all'
          ? currentDirectoryList
          : currentDirectoryList.filter((item) => selectedIds.has(item.id || item.user_id));

      if (targetData.length === 0) {
        alert(t('Please select at least one record to export.'));
        return;
      }

      const headers = activeColDefs.map((c) => c.label);
      const rows = targetData.map((item) => activeColDefs.map((c) => c.get(item)));
      const sectionTitle = exportType === 'users' ? 'Subscribers Directory' : 'Chit Schemes & Plans';
      const baseName = `dk_${exportType}_${dateStamp}`;

      if (targetFormat === 'xlsx') {
        const blob = generateXlsxBlob([{ name: sectionTitle, headers, rows }]);
        triggerDownload(blob, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `${baseName}.xlsx`);
      } else if (targetFormat === 'csv') {
        const csv = generateCsvContent([{ title: sectionTitle, headers, rows }]);
        triggerDownload(csv, 'text/csv;charset=utf-8;', `${baseName}.csv`);
      } else if (targetFormat === 'json') {
        const projected = targetData.map((item) => {
          const obj = {};
          activeColDefs.forEach((c) => {
            obj[c.key] = c.get(item);
          });
          return obj;
        });
        triggerDownload(JSON.stringify(projected, null, 2), 'application/json;charset=utf-8;', `${baseName}.json`);
      } else if (targetFormat === 'xml') {
        const xml = generateXmlContent(
          exportType === 'users' ? 'SubscribersExport' : 'ChitGroupsExport',
          { exportedAt: new Date().toISOString(), count: targetData.length },
          [{ key: exportType, title: sectionTitle, headers, rows }]
        );
        triggerDownload(xml, 'application/xml;charset=utf-8;', `${baseName}.xml`);
      } else if (targetFormat === 'html') {
        const html = generateHtmlReport({
          title: sectionTitle,
          subtitle: `Total Exported Records: ${targetData.length}`,
          metaCards: [
            { label: 'Dataset', value: sectionTitle },
            { label: 'Records', value: String(targetData.length) },
            { label: 'Columns', value: String(headers.length) },
          ],
          sections: [{ title: sectionTitle, headers, rows }],
        });
        triggerDownload(html, 'text/html;charset=utf-8;', `${baseName}.html`);
      } else if (targetFormat === 'pdf') {
        openPrintPdfReport({
          title: sectionTitle,
          subtitle: `Total Exported Records: ${targetData.length}`,
          metaCards: [
            { label: 'Dataset', value: sectionTitle },
            { label: 'Records', value: String(targetData.length) },
            { label: 'Columns', value: String(headers.length) },
          ],
          sections: [{ title: sectionTitle, headers, rows }],
        });
      }
    } catch (e) {
      console.error('Export error:', e);
      alert(t('An error occurred while generating the export file.'));
    } finally {
      setExporting(false);
    }
  };

  // Filtered rows inside the active Single-Group Preview Tab
  const previewTabRows = useMemo(() => {
    if (!groupDossier || !groupExportPackage) return { members: [], cycles: [], auctions: [], payments: [] };
    const q = search.trim().toLowerCase();

    const members = (groupDossier.members || []).filter((m) =>
      !q ||
      m.name.toLowerCase().includes(q) ||
      (m.phone || '').includes(q) ||
      (m.nomineeName || '').toLowerCase().includes(q)
    );

    const cycles = (groupExportPackage.filteredCycles || []).filter((c) =>
      !q ||
      (c.monthName || '').toLowerCase().includes(q) ||
      (c.auctionWinnerName || '').toLowerCase().includes(q)
    );

    const auctions = (groupExportPackage.filteredAuctions || []).filter((a) =>
      !q ||
      (a.winnerName || '').toLowerCase().includes(q) ||
      (a.monthName || '').toLowerCase().includes(q) ||
      (a.winnerPhone || '').includes(q)
    );

    const payments = (groupExportPackage.filteredPayments || []).filter((p) =>
      !q ||
      (p.memberName || '').toLowerCase().includes(q) ||
      (p.memberPhone || '').includes(q) ||
      (p.monthName || '').toLowerCase().includes(q) ||
      (p.receiptNumber || '').toLowerCase().includes(q)
    );

    return { members, cycles, auctions, payments };
  }, [groupDossier, groupExportPackage, search]);

  const paymentLookup = useMemo(() => {
    const map = new Map();
    if (groupDossier?.payments) {
      groupDossier.payments.forEach((p) => map.set(`${p.userId}_${p.collectionPeriod}`, p));
    }
    return map;
  }, [groupDossier]);

  return (
    <div className="dep-page">
      {/* ── HEADER ── */}
      <div className="dep-header">
        <div className="dep-header-left">
          <button
            type="button"
            className="dep-back-btn"
            onClick={() => navigate('/admin/admintool')}
            title={t('Back to Admin Tools')}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1 className="dep-title">{t('Corporate Data Export & Audit Utility')}</h1>
          </div>
        </div>

        <button
          type="button"
          className="dep-refresh-btn"
          onClick={handleRefresh}
          disabled={loading || loadingDossier}
        >
          <RefreshCw size={15} className={loading || loadingDossier ? 'spin-anim' : ''} />
          <span>{t('Refresh Data')}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="dep-error-alert">
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ── MAIN CONFIGURATION GRID ── */}
      <div className="dep-grid">
        {/* Left Card: Controls */}
        <div className="dep-card dep-controls-card">
          <div className="dep-card-head">
            <h2 className="dep-card-title">{t('1. Export Parameters')}</h2>
            <span className="dep-step-badge">{format.toUpperCase()}</span>
          </div>

          {/* Dataset Mode (Segmented Switcher) */}
          <div className="dep-field-group">
            <label className="dep-field-label">{t('Dataset Mode')}</label>
            <div className="dep-mode-segmented">
              <button
                type="button"
                className={`dep-mode-seg-btn ${exportType === 'single_group' ? 'active' : ''}`}
                onClick={() => { setExportType('single_group'); setSearch(''); }}
              >
                <FolderKanban size={14} />
                <span>{t('Single Group')}</span>
              </button>
              <button
                type="button"
                className={`dep-mode-seg-btn ${exportType === 'users' ? 'active' : ''}`}
                onClick={() => { setExportType('users'); setSelectedIds(new Set()); setStatusFilter('all'); setSearch(''); }}
              >
                <Users size={14} />
                <span>{t('Subscribers ({count})', { count: users.length })}</span>
              </button>
              <button
                type="button"
                className={`dep-mode-seg-btn ${exportType === 'groups' ? 'active' : ''}`}
                onClick={() => { setExportType('groups'); setSelectedIds(new Set()); setStatusFilter('all'); setSearch(''); }}
              >
                <Layers size={14} />
                <span>{t('All Plans ({count})', { count: groups.length })}</span>
              </button>
            </div>
          </div>

          {/* Single Group Selector & Section Controls */}
          {exportType === 'single_group' && (
            <>
              <div className="dep-field-group">
                <label className="dep-field-label">{t('Select Chit Group')}</label>
                <select
                  className="dep-select"
                  value={selectedGroupId}
                  onChange={(e) => setSelectedGroupId(e.target.value)}
                  disabled={loading || groups.length === 0}
                >
                  {groups.length === 0 ? (
                    <option value="">{t('No chit groups found')}</option>
                  ) : (
                    groups.map((g) => (
                      <option key={g.id} value={String(g.id)}>
                        {g.group_name || g.name} — {fmtINR(g.group_amount ?? g.groupAmount)} ({t(g.status || 'Active')})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="dep-field-group">
                <div className="dep-label-row">
                  <label className="dep-field-label" style={{ margin: 0 }}>{t('Sections to Extract')}</label>
                  <div className="dep-mini-actions">
                    <button
                      type="button"
                      className="dep-mini-link"
                      onClick={() =>
                        setEnabledSections({
                          overview: true,
                          members: true,
                          cycles: true,
                          auctions: true,
                          payments: true,
                          matrix: true,
                        })
                      }
                    >
                      {t('All')}
                    </button>
                    <span>•</span>
                    <button
                      type="button"
                      className="dep-mini-link"
                      onClick={() =>
                        setEnabledSections({
                          overview: true,
                          members: false,
                          cycles: true,
                          auctions: true,
                          payments: true,
                          matrix: false,
                        })
                      }
                    >
                      {t('Financials Only')}
                    </button>
                  </div>
                </div>
                <div className="dep-chip-grid">
                  {GROUP_SECTION_OPTIONS.map((sec) => {
                    const Icon = sec.icon;
                    const checked = enabledSections[sec.key];
                    return (
                      <button
                        key={sec.key}
                        type="button"
                        className={`dep-chip-btn ${checked ? 'active' : ''}`}
                        onClick={() => toggleSection(sec.key)}
                      >
                        {checked ? <CheckSquare size={14} /> : <Square size={14} />}
                        <Icon size={14} />
                        <span>{t(sec.label)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {groupDossier && (
                <div className="dep-field-group">
                  <label className="dep-field-label">{t('Dynamic Filters (Cycles & Payments)')}</label>
                  <div className="dep-filter-stack">
                    <select
                      className="dep-select"
                      value={paymentStatusFilter}
                      onChange={(e) => setPaymentStatusFilter(e.target.value)}
                    >
                      <option value="all">{t('All Payment Statuses')}</option>
                      <option value="paid">{t('Paid Transactions Only')}</option>
                      <option value="pending">{t('Pending Transactions Only')}</option>
                      <option value="overdue">{t('Overdue Transactions Only')}</option>
                    </select>

                    {groupDossier.monthlyCycles?.length > 1 && (
                      <div className="dep-date-pair">
                        <select
                          className="dep-select"
                          value={periodFrom}
                          onChange={(e) => setPeriodFrom(e.target.value)}
                          title={t('From Period')}
                        >
                          <option value="">{t('From: First Cycle')}</option>
                          {groupDossier.monthlyCycles.map((c) => (
                            <option key={`from-${c.collectionPeriod}`} value={c.collectionPeriod}>
                              {t('From: {month}', { month: c.monthName })}
                            </option>
                          ))}
                        </select>
                        <select
                          className="dep-select"
                          value={periodTo}
                          onChange={(e) => setPeriodTo(e.target.value)}
                          title={t('To Period')}
                        >
                          <option value="">{t('To: Latest Cycle')}</option>
                          {groupDossier.monthlyCycles.map((c) => (
                            <option key={`to-${c.collectionPeriod}`} value={c.collectionPeriod}>
                              {t('To: {month}', { month: c.monthName })}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Directory Controls (Users / All Groups) */}
          {exportType !== 'single_group' && (
            <>
              <div className="dep-field-group">
                <label className="dep-field-label">{t('Status Filter')}</label>
                <select
                  className="dep-select"
                  value={statusFilter}
                  onChange={(e) => { setStatusFilter(e.target.value); setSelectedIds(new Set()); }}
                >
                  <option value="all">{t('All Records')}</option>
                  {exportType === 'users' ? (
                    <>
                      <option value="active">{t('Active Subscribers Only')}</option>
                      <option value="blocked">{t('Blocked Subscribers Only')}</option>
                      <option value="user">{t('Standard Users Only')}</option>
                      <option value="admin">{t('Admins Only')}</option>
                    </>
                  ) : (
                    <>
                      <option value="ongoing">{t('OnGoing / Active Groups')}</option>
                      <option value="completed">{t('Completed Groups')}</option>
                      <option value="not_started">{t('Not Started Groups')}</option>
                    </>
                  )}
                </select>
              </div>

              <div className="dep-field-group">
                <label className="dep-field-label">{t('Columns to Include')}</label>
                <div className="dep-chip-grid">
                  {(exportType === 'users' ? USER_COLUMN_DEFS : GROUP_COLUMN_DEFS).map((col) => {
                    const picked = (exportType === 'users' ? selectedUserCols : selectedGroupCols).has(col.key);
                    return (
                      <button
                        key={col.key}
                        type="button"
                        className={`dep-chip-btn ${picked ? 'active' : ''}`}
                        onClick={() => toggleColumn(col.key)}
                      >
                        {picked ? <CheckSquare size={14} /> : <Square size={14} />}
                        <span>{t(col.label)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="dep-field-group">
                <label className="dep-field-label">{t('Record Scope')}</label>
                <div className="dep-toggle-row dep-toggle-two">
                  <button
                    type="button"
                    className={`dep-toggle-btn ${selectionMode === 'all' ? 'active' : ''}`}
                    onClick={() => setSelectionMode('all')}
                  >
                    <Check size={16} />
                    <span>{t('All Filtered ({count})', { count: currentDirectoryList.length })}</span>
                  </button>
                  <button
                    type="button"
                    className={`dep-toggle-btn ${selectionMode === 'specific' ? 'active' : ''}`}
                    onClick={() => setSelectionMode('specific')}
                  >
                    <Filter size={16} />
                    <span>{t('Custom ({count})', { count: selectedIds.size })}</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Export Format Picker (6 Formats) */}
          <div className="dep-field-group">
            <label className="dep-field-label">{t('Export Format')}</label>
            <div className="dep-format-grid">
              {FORMAT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isSelected = format === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`dep-format-card ${isSelected ? 'active' : ''}`}
                    onClick={() => setFormat(opt.id)}
                  >
                    <Icon size={17} color={opt.color} />
                    <div className="dep-format-meta">
                      <span className="dep-format-name">{t(opt.label)}</span>
                      <span className="dep-format-desc">{t(opt.desc)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Summary & Trigger */}
          <div className="dep-summary-box">
            <div className="dep-summary-row">
              <span>{t('Package Scope:')}</span>
              <strong>
                {exportType === 'single_group'
                  ? t('{count} sections • {group}', {
                      count: enabledSectionCount,
                      group: groupDossier?.group?.groupName || t('Select Group'),
                    })
                  : selectionMode === 'all'
                    ? t('All {count} records', { count: currentDirectoryList.length })
                    : t('{count} selected records', { count: selectedIds.size })}
              </strong>
            </div>
            <div className="dep-summary-row">
              <span>{t('File Format:')}</span>
              <strong style={{ textTransform: 'uppercase' }}>{format}</strong>
            </div>
            <div className="dep-summary-row">
              <span>{t('Target File:')}</span>
              <code title={targetFilename}>{targetFilename}</code>
            </div>

            <button
              type="button"
              className="dep-download-btn"
              onClick={() => handleExport()}
              disabled={
                exporting ||
                (exportType === 'single_group' && (!groupDossier || loadingDossier || enabledSectionCount === 0)) ||
                (exportType !== 'single_group' && selectionMode === 'specific' && selectedIds.size === 0)
              }
            >
              {exporting ? (
                <>
                  <Loader2 size={18} className="spin-anim" />
                  <span>{t('Compiling Export...')}</span>
                </>
              ) : (
                <>
                  <Download size={18} />
                  <span>{format === 'pdf' ? t('Generate Print / PDF Report') : t('Download {format} File', { format: format.toUpperCase() })}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Card: Dynamic Live Preview */}
        <div className="dep-card dep-preview-card">
          {exportType === 'single_group' ? (
            <>
              <div className="dep-preview-header">
                <div>
                  <h2 className="dep-card-title" style={{ margin: 0 }}>
                    {t('2. Live Group Dossier Preview')}
                  </h2>
                  <p className="dep-preview-desc">
                    {groupDossier
                      ? t('{name} ({code}) — Inspect every record before exporting', {
                          name: groupDossier.group.groupName,
                          code: groupDossier.group.groupCode || t('No Code'),
                        })
                      : t('Select a chit group on the left to inspect its complete data')}
                  </p>
                </div>

                <div className="dep-preview-actions">
                  {groupDossier && (
                    <button
                      type="button"
                      className="dep-tab-export-btn"
                      onClick={() =>
                        handleExport(
                          {
                            overview: activeGroupTab === 'overview',
                            members: activeGroupTab === 'members',
                            cycles: activeGroupTab === 'cycles',
                            auctions: activeGroupTab === 'auctions',
                            payments: activeGroupTab === 'payments',
                            matrix: activeGroupTab === 'matrix',
                          },
                          format === 'pdf' ? 'pdf' : format
                        )
                      }
                      title={t('Export only the currently viewed tab')}
                    >
                      <Download size={14} />
                      <span>{t('Export Current Tab')}</span>
                    </button>
                  )}

                  <div className="dep-search-wrap">
                    <Search size={14} color="#94a3b8" />
                    <input
                      type="text"
                      placeholder={t('Filter current view...')}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="dep-search-input"
                    />
                    {search && (
                      <button
                        type="button"
                        className="dep-search-clear"
                        onClick={() => setSearch('')}
                        title={t('Clear search')}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {loadingDossier ? (
                <div className="dep-empty-box">
                  <Loader2 size={32} color="#2563eb" className="spin-anim" style={{ margin: '0 auto 12px' }} />
                  <p style={{ margin: 0, fontWeight: 600 }}>{t('Compiling complete group dossier...')}</p>
                </div>
              ) : !groupDossier ? (
                <div className="dep-empty-box">
                  <p style={{ margin: 0 }}>{t('No chit group selected or no group data available.')}</p>
                </div>
              ) : (
                <>
                  {/* Executive KPI Strip */}
                  <div className="dep-kpi-strip">
                    <div className="dep-kpi-tile">
                      <div className="dep-kpi-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
                        <Wallet size={18} />
                      </div>
                      <div className="dep-kpi-body">
                        <span className="dep-kpi-label">{t('Pool Value')}</span>
                        <strong className="dep-kpi-val">{fmtINR(groupDossier.group.groupAmount)}</strong>
                        <span className="dep-kpi-sub">{t('{count} Months', { count: groupDossier.group.duration })}</span>
                      </div>
                    </div>
                    <div className="dep-kpi-tile">
                      <div className="dep-kpi-icon" style={{ background: '#f5f3ff', color: '#7c3aed' }}>
                        <Users size={18} />
                      </div>
                      <div className="dep-kpi-body">
                        <span className="dep-kpi-label">{t('Enrolled')}</span>
                        <strong className="dep-kpi-val">
                          {groupDossier.summary.enrolledMembers} / {groupDossier.group.totalMembers}
                        </strong>
                        <span className="dep-kpi-sub">{t(groupDossier.group.status)}</span>
                      </div>
                    </div>
                    <div className="dep-kpi-tile">
                      <div className="dep-kpi-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
                        <TrendingUp size={18} />
                      </div>
                      <div className="dep-kpi-body">
                        <span className="dep-kpi-label">{t('Collected')}</span>
                        <strong className="dep-kpi-val" style={{ color: '#059669' }}>
                          {fmtINR(groupDossier.summary.totalCollected)}
                        </strong>
                        <span className="dep-kpi-sub">{t('{percent}% Efficiency', { percent: groupDossier.summary.collectionEfficiencyPercent })}</span>
                      </div>
                    </div>
                    <div className="dep-kpi-tile">
                      <div className="dep-kpi-icon" style={{ background: '#fef2f2', color: '#dc2626' }}>
                        <Clock size={18} />
                      </div>
                      <div className="dep-kpi-body">
                        <span className="dep-kpi-label">{t('Pending + Overdue')}</span>
                        <strong className="dep-kpi-val" style={{ color: '#dc2626' }}>
                          {fmtINR(groupDossier.summary.totalPending + groupDossier.summary.totalOverdue)}
                        </strong>
                        <span className="dep-kpi-sub">{t('{count} Auctions Done', { count: groupDossier.summary.completedAuctions })}</span>
                      </div>
                    </div>
                  </div>

                  {/* Preview Tabs */}
                  <div className="dep-tabs-bar">
                    {[
                      { id: 'overview', label: 'Overview', count: null },
                      { id: 'members', label: 'Members', count: previewTabRows.members.length },
                      { id: 'cycles', label: 'Monthly Cycles', count: previewTabRows.cycles.length },
                      { id: 'auctions', label: 'Auctions', count: previewTabRows.auctions.length },
                      { id: 'payments', label: 'Payments', count: previewTabRows.payments.length },
                      { id: 'matrix', label: 'Payment Matrix', count: null },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        className={`dep-tab-btn ${activeGroupTab === tab.id ? 'active' : ''}`}
                        onClick={() => setActiveGroupTab(tab.id)}
                      >
                        <span>{t(tab.label)}</span>
                        {tab.count !== null && <span className="dep-tab-count">{tab.count}</span>}
                      </button>
                    ))}
                  </div>

                  {/* Tab Content */}
                  <div className="dep-table-wrap">
                    {activeGroupTab === 'overview' && (
                      <table className="dep-table">
                        <thead>
                          <tr>
                            <th>{t('Group Attribute')}</th>
                            <th>{t('Value')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(groupExportPackage?.exportSections.find((s) => s.key === 'overview')?.rows ||
                            buildSingleGroupExportPackage(groupDossier, { sections: { overview: true } }).exportSections[0]?.rows ||
                            []
                          ).map(([attr, val], i) => (
                            <tr key={i}>
                              <td><strong>{t(attr)}</strong></td>
                              <td>{typeof val === 'number' && attr.includes('(INR)') ? fmtINR(val) : String(val)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {activeGroupTab === 'members' && (
                      previewTabRows.members.length === 0 ? (
                        <div className="dep-empty-box">{t('No enrolled members match your search.')}</div>
                      ) : (
                        <table className="dep-table">
                          <thead>
                            <tr>
                              <th>{t('Member')}</th>
                              <th>{t('Phone')}</th>
                              <th>{t('Status')}</th>
                              <th>{t('Auction Won')}</th>
                              <th>{t('Paid / Due')}</th>
                              <th>{t('Total Paid')}</th>
                              <th>{t('Outstanding')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewTabRows.members.map((m) => (
                              <tr key={m.userId}>
                                <td>
                                  <strong>{m.name}</strong>
                                  {m.nickname && <div className="dep-cell-sub">{m.nickname}</div>}
                                </td>
                                <td className="dep-num">{m.phone || '—'}</td>
                                <td>
                                  <span className={`dep-status-pill ${m.accountStatus === 'Blocked' ? 'status-overdue' : ''}`}>
                                    {t(m.accountStatus)}
                                  </span>
                                </td>
                                <td>
                                  {m.hasWonAuction ? (
                                    <span className="dep-status-pill">{t('Won {amount}', { amount: fmtINR(m.totalPrizeTaken) })}</span>
                                  ) : (
                                    <span className="dep-muted-pill">{t('Not Yet')}</span>
                                  )}
                                </td>
                                <td className="dep-num">{t('{paid} paid / {due} due', { paid: m.paidMonthsCount, due: m.pendingMonthsCount + m.overdueMonthsCount })}</td>
                                <td className="dep-num"><strong style={{ color: '#059669' }}>{fmtINR(m.totalPaid)}</strong></td>
                                <td className="dep-num"><strong style={{ color: m.totalOutstanding > 0 ? '#dc2626' : '#64748b' }}>{fmtINR(m.totalOutstanding)}</strong></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )
                    )}

                    {activeGroupTab === 'cycles' && (
                      previewTabRows.cycles.length === 0 ? (
                        <div className="dep-empty-box">{t('No monthly cycle records for this range.')}</div>
                      ) : (
                        <table className="dep-table">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>{t('Month')}</th>
                              <th>{t('Installment')}</th>
                              <th>{t('Discount')}</th>
                              <th>{t('Commission')}</th>
                              <th>{t('Net Payable')}</th>
                              <th>{t('Auction Winner')}</th>
                              <th>{t('Collected / Pending')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewTabRows.cycles.map((c) => (
                              <tr key={c.collectionPeriod}>
                                <td>{c.cycleNumber}</td>
                                <td><strong>{c.monthName}</strong></td>
                                <td>{fmtINR(c.monthlyAmount)}</td>
                                <td>{fmtINR(c.discountAmount)}</td>
                                <td>{fmtINR(c.commissionAmount)}</td>
                                <td><strong>{fmtINR(c.netPayablePerMember)}</strong></td>
                                <td>{c.auctionWinnerName ? `${c.auctionWinnerName} (${fmtINR(c.auctionAmountTaken)})` : '—'}</td>
                                <td>
                                  <span style={{ color: '#059669', fontWeight: 700 }}>{fmtINR(c.collectedAmount)}</span>
                                  {' / '}
                                  <span style={{ color: c.pendingAmount > 0 ? '#dc2626' : '#64748b' }}>{fmtINR(c.pendingAmount)}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )
                    )}

                    {activeGroupTab === 'auctions' && (
                      previewTabRows.auctions.length === 0 ? (
                        <div className="dep-empty-box">{t('No auctions recorded for this group yet.')}</div>
                      ) : (
                        <table className="dep-table">
                          <thead>
                            <tr>
                              <th>{t('Cycle')}</th>
                              <th>{t('Period')}</th>
                              <th>{t('Winner Name')}</th>
                              <th>{t('Phone')}</th>
                              <th>{t('Amount Taken')}</th>
                              <th>{t('Auction Date')}</th>
                              <th>{t('Type')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewTabRows.auctions.map((a, idx) => (
                              <tr key={`${a.collectionPeriod}-${idx}`}>
                                <td>#{a.cycleNumber}</td>
                                <td>{a.monthName}</td>
                                <td><strong>{a.winnerName}</strong></td>
                                <td>{a.winnerPhone || '—'}</td>
                                <td><strong style={{ color: '#2563eb' }}>{fmtINR(a.amountTaken)}</strong></td>
                                <td>{a.auctionDate || '—'}</td>
                                <td><span className="dep-muted-pill">{t(a.auctionType)}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )
                    )}

                    {activeGroupTab === 'payments' && (
                      previewTabRows.payments.length === 0 ? (
                        <div className="dep-empty-box">{t('No payment records match the selected filters.')}</div>
                      ) : (
                        <table className="dep-table">
                          <thead>
                            <tr>
                              <th>{t('Month')}</th>
                              <th>{t('Member')}</th>
                              <th>{t('Amount')}</th>
                              <th>{t('Status')}</th>
                              <th>{t('Method')}</th>
                              <th>{t('Receipt #')}</th>
                              <th>{t('Paid Date')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewTabRows.payments.map((p) => (
                              <tr key={p.collectionId}>
                                <td>{p.monthName}</td>
                                <td>
                                  <strong>{p.memberName}</strong>
                                  <div className="dep-cell-sub">{p.memberPhone}</div>
                                </td>
                                <td><strong>{fmtINR(p.amount)}</strong></td>
                                <td>
                                  <span className={`dep-status-pill status-${p.status}`}>
                                    {t(p.status.toUpperCase())}
                                  </span>
                                </td>
                                <td>{p.paymentMethod ? t(p.paymentMethod) : '—'}</td>
                                <td><code>{p.receiptNumber || '—'}</code></td>
                                <td>{p.paidDate || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )
                    )}

                    {activeGroupTab === 'matrix' && (
                      previewTabRows.members.length === 0 || previewTabRows.cycles.length === 0 ? (
                        <div className="dep-empty-box">{t('Need both members and cycle periods to render the payment matrix.')}</div>
                      ) : (
                        <table className="dep-table dep-matrix-table">
                          <thead>
                            <tr>
                              <th>{t('Member')}</th>
                              {previewTabRows.cycles.map((c) => (
                                <th key={c.collectionPeriod}>{c.monthName}</th>
                              ))}
                              <th>{t('Paid Total')}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewTabRows.members.map((m) => (
                              <tr key={m.userId}>
                                <td>
                                  <strong>{m.name}</strong>
                                  <div className="dep-cell-sub">{m.phone}</div>
                                </td>
                                {previewTabRows.cycles.map((c) => {
                                  const p = paymentLookup.get(`${m.userId}_${c.collectionPeriod}`);
                                  if (!p) return <td key={c.collectionPeriod} style={{ color: '#94a3b8' }}>—</td>;
                                  return (
                                    <td key={c.collectionPeriod}>
                                      <span className={`dep-status-pill status-${p.status}`}>
                                        {p.status === 'paid' ? fmtINR(p.amount) : t(p.status.toUpperCase())}
                                      </span>
                                    </td>
                                  );
                                })}
                                <td><strong>{fmtINR(m.totalPaid)}</strong></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )
                    )}
                  </div>
                </>
              )}
            </>
          ) : (
            /* Directory Preview (Users or All Chit Groups) */
            <>
              <div className="dep-preview-header">
                <div>
                  <h2 className="dep-card-title" style={{ margin: 0 }}>{t('2. Live Record Preview')}</h2>
                  <p className="dep-preview-desc">
                    {selectionMode === 'specific'
                      ? t('Check items to include in this custom bundle')
                      : t('Showing {count} matching records across {cols} selected columns', {
                          count: currentDirectoryList.length,
                          cols: activeColDefs.length,
                        })}
                  </p>
                </div>

                <div className="dep-search-wrap">
                  <Search size={14} color="#94a3b8" />
                  <input
                    type="text"
                    placeholder={exportType === 'users' ? t('Search users...') : t('Search groups...')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="dep-search-input"
                  />
                  {search && (
                    <button
                      type="button"
                      className="dep-search-clear"
                      onClick={() => setSearch('')}
                      title={t('Clear search')}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>

              {selectionMode === 'specific' && (
                <div className="dep-selection-bar">
                  <span>{t('{selected} of {total} items selected', { selected: selectedIds.size, total: currentDirectoryList.length })}</span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="dep-select-all-btn" onClick={selectAllFiltered}>
                      {t('Select Filtered')}
                    </button>
                    <button type="button" className="dep-clear-btn" onClick={clearSelection}>
                      {t('Clear All')}
                    </button>
                  </div>
                </div>
              )}

              <div className="dep-table-wrap">
                {loading ? (
                  <div className="dep-empty-box">
                    <Loader2 size={32} color="#2563eb" className="spin-anim" style={{ margin: '0 auto 12px' }} />
                    <p style={{ margin: 0, fontWeight: 600 }}>{t('Loading dataset records...')}</p>
                  </div>
                ) : currentDirectoryList.length === 0 ? (
                  <div className="dep-empty-box">
                    <p style={{ margin: 0, fontSize: 14 }}>{t('No matching records found.')}</p>
                  </div>
                ) : (
                  <table className="dep-table">
                    <thead>
                      <tr>
                        {selectionMode === 'specific' && <th style={{ width: 40 }}>{t('Pick')}</th>}
                        {activeColDefs.map((col) => (
                          <th key={col.key}>{t(col.label)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {currentDirectoryList.map((item, idx) => {
                        const id = item.id || item.user_id || idx;
                        const isChecked = selectedIds.has(id);
                        return (
                          <tr
                            key={id}
                            className={isChecked ? 'selected-row' : ''}
                            onClick={() => selectionMode === 'specific' && toggleSelect(id)}
                            style={{ cursor: selectionMode === 'specific' ? 'pointer' : 'default' }}
                          >
                            {selectionMode === 'specific' && (
                              <td>
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleSelect(id)}
                                  onClick={(e) => e.stopPropagation()}
                                />
                              </td>
                            )}
                            {activeColDefs.map((col) => {
                              const rawVal = col.get(item);
                              if (col.key === 'status') {
                                const isNeg = String(rawVal).toLowerCase() === 'blocked';
                                return (
                                  <td key={col.key}>
                                    <span className={`dep-status-pill ${isNeg ? 'status-overdue' : ''}`}>
                                      {t(rawVal)}
                                    </span>
                                  </td>
                                );
                              }
                              const displayVal = col.label.includes('(INR)') ? fmtINR(rawVal) : (rawVal || '—');
                              return (
                                <td key={col.key}>
                                  {col.key === 'name' ? <strong>{displayVal}</strong> : displayVal}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default DataExportPage;
