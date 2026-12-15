import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import {
  ArrowLeft as RiArrowLeftLine, Plus as RiAddLine, Info as RiInformationLine, Users as RiGroupLine,
  UserPlus as RiUserAddLine, Trash2 as RiDeleteBinLine, X as RiCloseLine, Loader2 as RiLoader4Line,
  Check as RiCheckLine, AlertTriangle as RiAlertLine, Search as RiSearchLine, RefreshCw as RiRefreshLine,
  Phone as RiPhoneLine, Clock as RiTimeLine, CircleDollarSign as RiMoneyDollarCircleLine,
  Pencil as RiPencilLine, Trophy as RiTrophyLine, ChevronLeft as RiChevronLeftLine, ChevronRight as RiChevronRightLine,
  Calendar as RiCalendarLine, PlayCircle as RiPlayCircleLine
} from 'lucide-react';
import './ManageGroups.css';
import EditModal from './Modal/EditModal.jsx';
import PaymentD from './Modal/PaymentD.jsx';
import AuctionW from './Modal/AuctionW.jsx';
import MemberRegistration from './Modal/MemberRegistration.jsx';
import Lottie from 'lottie-react';
import noFileAnimation from '../../../animation/no-file.json';
import { useLanguage } from '../../../context/LanguageContext.jsx';

const LottieComponent = Lottie.default || Lottie;

const SC = {
  active: '#10B981',
  ongoing: '#10B981',
  completed: '#3B82F6',
  paid: '#10B981',
  pending: '#F59E0B',
  overdue: '#EF4444',
  'not started': '#F59E0B',
  'not-started': '#F59E0B',
};
const scOf = (s) => SC[String(s).toLowerCase()] || '#6B7280';

const StatusIcon = ({ status, size = 11, color }) => {
  const s = String(status).toLowerCase();
  const Icon = s === 'paid' || s === 'completed' || s === 'active' || s === 'ongoing' ? RiCheckLine
    : s === 'overdue' ? RiAlertLine
      : RiTimeLine;
  return <Icon size={size} color={color || scOf(s)} style={{ verticalAlign: 'middle', flexShrink: 0 }} />;
};

const ManageGroups = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, language } = useLanguage();
  const [groups, setGroups] = useState([]);
  const [status, setStatus] = useState('loading');
  const [activeTab, setActiveTab] = useState('all');
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [viewMode, setViewMode] = useState(null); // 'details'
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [delTarget, setDelTarget] = useState(null);
  const [notice, setNotice] = useState(null); // {text, success}
  const [searchQuery, setSearchQuery] = useState('');



  // ── Monthly Snapshot & Modal States ────────────────────────
  const [currentMonth, setCurrentMonth] = useState(0); // 0 = current month, -1 = prev, etc.
  const [monthlySnapshot, setMonthlySnapshot] = useState(null);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [snapshotError, setSnapshotError] = useState('');
  const [groupMembers, setGroupMembers] = useState([]);

  // Modal visibilities & loading states
  const [showEditModal, setShowEditModal] = useState(false);
  const [isEditSaving, setIsEditSaving] = useState(false);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [isPaymentSaving, setIsPaymentSaving] = useState(false);

  const [showAuctionModal, setShowAuctionModal] = useState(false);
  const [isAuctionSaving, setIsAuctionSaving] = useState(false);
  const [activatingGroupId, setActivatingGroupId] = useState(null);

  const closeDrawer = useCallback(() => {
    setSelectedGroup(null);
    setViewMode(null);
    setNotice(null);
  }, []);

  useEffect(() => {
    if (!selectedGroup || !viewMode) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedGroup, viewMode, closeDrawer]);

  // ── Month offset calculation helpers ───────────────────────
  const getPeriodFromOffset = useCallback((offset) => {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return {
      month: date.getMonth(),
      year: date.getFullYear(),
      date,
    };
  }, []);

  const getMonthLabel = useCallback((offset) => {
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return date.toLocaleDateString(language === 'ta' ? 'ta-IN' : 'en-IN', { month: 'long', year: 'numeric' });
  }, [language]);

  const loadMonthSnapshot = useCallback(async (groupId, offset) => {
    if (!groupId) return;
    setSnapshotLoading(true);
    setSnapshotError('');
    try {
      const period = getPeriodFromOffset(offset);
      const res = await makeRequest(`/admin/groups/getMonthlySnapshot?groupId=${groupId}&month=${period.month}&year=${period.year}`);
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || t("Unable to load this month's group details."));
      setMonthlySnapshot(data.data || { payment: null, winner: null });
    } catch (err) {
      console.error('Error fetching snapshot:', err);
      setMonthlySnapshot(null);
      setSnapshotError(err.message || t("Unable to load this month's group details."));
    } finally {
      setSnapshotLoading(false);
    }
  }, [getPeriodFromOffset, t]);

  const loadGroupMembers = useCallback(async (groupId) => {
    if (!groupId) {
      setGroupMembers([]);
      return;
    }
    try {
      const res = await makeRequest(`/admin/groups/getMembers?groupId=${groupId}`);
      const data = await safeJson(res);
      if (res.ok && data?.success) {
        const mems = data.members || data.data || [];
        setGroupMembers(mems);
        setSelectedGroup(prev => prev && prev.id === groupId ? { ...prev, currentMembers: mems.length } : prev);
        setGroups(prev => prev.map(g => g.id === groupId ? { ...g, currentMembers: mems.length } : g));
      } else {
        setGroupMembers([]);
      }
    } catch (err) {
      console.error('Error fetching group members for modal:', err);
      setGroupMembers([]);
    }
  }, []);

  // ── Calculate days until next chit date (matches mobile app) ─
  const calculateDaysToNextChit = useCallback((groupObj) => {
    const target = groupObj || selectedGroup;
    if (!target) return 0;
    const dateStr = target.startDate || target.createdDate;
    if (!dateStr) return 0;
    const startDate = new Date(dateStr);
    if (isNaN(startDate.getTime())) return 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let nextChitDate = new Date(today.getFullYear(), today.getMonth(), startDate.getDate());

    if (today > nextChitDate) {
      nextChitDate.setMonth(nextChitDate.getMonth() + 1);
    }

    const diffTime = nextChitDate.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(0, diffDays);
  }, [selectedGroup]);

  // Reset month offset & load group members only when the selected group ID changes
  useEffect(() => {
    if (selectedGroup?.id) {
      setCurrentMonth(0);
      loadGroupMembers(selectedGroup.id);
    } else {
      setMonthlySnapshot(null);
      setGroupMembers([]);
    }
  }, [selectedGroup?.id, loadGroupMembers]);

  // Load month snapshot whenever selected group ID or currentMonth changes
  useEffect(() => {
    if (selectedGroup?.id) {
      loadMonthSnapshot(selectedGroup.id, currentMonth);
    }
  }, [selectedGroup?.id, currentMonth, loadMonthSnapshot]);

  // Check if viewing month is start month
  const isStartMonth = useMemo(() => {
    if (!selectedGroup) return true;
    const period = getPeriodFromOffset(currentMonth);
    const startStr = selectedGroup.startDate;
    if (!startStr) return false;
    const startDt = new Date(startStr);
    if (isNaN(startDt.getTime())) return false;
    
    const periodYearMonth = period.year * 12 + period.month;
    const startYearMonth = startDt.getFullYear() * 12 + startDt.getMonth();
    return periodYearMonth <= startYearMonth;
  }, [selectedGroup, currentMonth, getPeriodFromOffset]);

  const totalGroupDuration = Number(selectedGroup?.duration || selectedGroup?.totalMembers || 20);
  const parsedStartDt = selectedGroup?.startDate ? new Date(selectedGroup.startDate) : null;
  const currentNow = new Date();

  const viewPeriod = getPeriodFromOffset(currentMonth);
  const viewingCycleMonth = (parsedStartDt && !isNaN(parsedStartDt.getTime()))
    ? Math.max(1, (viewPeriod.year - parsedStartDt.getFullYear()) * 12 + (viewPeriod.month - parsedStartDt.getMonth()) + 1)
    : 1;

  const maxElapsedCycle = (parsedStartDt && !isNaN(parsedStartDt.getTime()))
    ? Math.max(1, (currentNow.getFullYear() - parsedStartDt.getFullYear()) * 12 + (currentNow.getMonth() - parsedStartDt.getMonth()) + 1)
    : 1;

  const selectCycleMonth = (cycleNum) => {
    if (!parsedStartDt || isNaN(parsedStartDt.getTime())) return;
    const targetAbsoluteMonth = (parsedStartDt.getFullYear() * 12 + parsedStartDt.getMonth()) + (cycleNum - 1);
    const todayAbsoluteMonth = (currentNow.getFullYear() * 12 + currentNow.getMonth());
    const targetOffset = targetAbsoluteMonth - todayAbsoluteMonth;
    setCurrentMonth(targetOffset);
  };

  // ── Load groups ──────────────────────────────────────────
  const loadGroups = useCallback(async () => {
    try {
      setStatus('loading');
      const res = await makeRequest('/admin/groups/getGroups');
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error();
      const mapped = (data.data || []).map(g => {
        const rawStatus = String(g.status || '').toLowerCase().trim();
        const totalNum = Number(g.totalMembers || g.total_members) || 1;
        const completed = Number(g.completedCycles) || 0;
        let status = 'Active';
        if (rawStatus.includes('not started') || rawStatus === 'not-started') {
          status = 'Not Started';
        } else if (rawStatus === 'completed' || (completed > 0 && completed >= totalNum)) {
          status = 'Completed';
        }

        return {
          ...g,
          id: g.id,
          name: g.name || g.group_name || 'Untitled',
          status,
          totalMembers: g.totalMembers !== undefined ? Number(g.totalMembers) : (g.total_members !== undefined ? Number(g.total_members) : 0),
          currentMembers: g.currentMembers !== undefined ? Number(g.currentMembers) : (g.current_members !== undefined ? Number(g.current_members) : 0),
          duration: g.duration || totalNum || 20,
          groupAmount: Number(g.groupAmount || g.group_amount) || 0,
          monthlyAmount: Number(g.monthlyAmount || g.monthly_amount) || (totalNum > 0 ? Math.round((Number(g.groupAmount || g.group_amount || 0)) / totalNum) : 0),
          startDate: g.startDate || g.start_date,
          endDate: g.endDate || g.end_date,
          createdDate: g.createdDate || g.created_at,
          groupCode: g.groupCode || g.group_code || '',
          completedCycles: completed,
          collectedAmount: Number(g.collectedAmount || g.collected_amount) || 0,
          remainingAmount: Number(g.remainingAmount || g.remaining_amount) || 0,
          currentMonthDisplay: g.currentMonthDisplay || '',
          nextDueDate: g.nextDueDate || g.next_due_date || null,
        };
      });
      setGroups(mapped);
      setStatus('ready');
    } catch {
      setGroups([]);
      setStatus('error');
    }
  }, []);

  useEffect(() => { loadGroups(); }, [loadGroups]);

  // ── Open group details ───────────────────────────────────
  const openGroupDetails = useCallback(async (group) => {
    setSelectedGroup(group);
    setViewMode('details');
    setNotice(null);
  }, []);

  // Auto-open group if passed from navigation state
  useEffect(() => {
    if (location.state?.groupId && groups.length > 0) {
      const target = groups.find(g => String(g.id) === String(location.state.groupId) || (g.name && g.name.toLowerCase() === String(location.state.groupName || '').toLowerCase()));
      if (target) {
        openGroupDetails(target);
      }
    } else if (location.state?.groupName && groups.length > 0) {
      const target = groups.find(g => g.name && g.name.toLowerCase() === String(location.state.groupName).toLowerCase());
      if (target) {
        openGroupDetails(target);
      }
    }
  }, [location.state, groups, openGroupDetails]);



  const handleMembersUpdate = useCallback((groupId, newCount, updatedList) => {
    if (updatedList) {
      setGroupMembers(updatedList);
    } else if (groupId) {
      loadGroupMembers(groupId);
    }
    setGroups(prev => prev.map(g => g.id === groupId ? { ...g, currentMembers: newCount } : g));
    setSelectedGroup(prev => prev && prev.id === groupId ? { ...prev, currentMembers: newCount } : prev);
  }, [loadGroupMembers]);

  // ── Activate group (matches mobile app executeActivation) ──
  const handleActivateGroup = async (groupToActivate) => {
    const target = groupToActivate || selectedGroup;
    if (!target) return;

    if (Number(target.currentMembers || 0) === 0) {
      const proceed = window.confirm(
        t('Warning: Zero Members\n"{name}" currently has 0 members enrolled. Are you sure you want to activate it?', { name: target.name })
      );
      if (!proceed) return;
    } else {
      const proceed = window.confirm(
        t('Activate Group\nAre you sure you want to activate "{name}"? This will officially start the group.', { name: target.name })
      );
      if (!proceed) return;
    }

    setActivatingGroupId(target.id);
    setNotice(null);
    try {
      const res = await makeRequest('/admin/groups/activate', {
        method: 'POST',
        body: JSON.stringify({ groupId: target.id }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || t('Failed to activate group'));
      }

      setGroups(prev => prev.map(g => g.id === target.id ? { ...g, status: 'Active' } : g));
      if (selectedGroup?.id === target.id) {
        setSelectedGroup(prev => ({ ...prev, status: 'Active' }));
      }
      setNotice({ text: t('Group "{name}" activated successfully!', { name: target.name }), success: true });
    } catch (err) {
      console.error('Error activating group:', err);
      setNotice({ text: err.message || t('Failed to activate group'), success: false });
    } finally {
      setActivatingGroupId(null);
    }
  };

  // ── Delete group (matches mobile app handleDeleteGroup) ────
  const confirmDelete = (g) => {
    if (g.status === 'Active' && (Number(g.collectedAmount) > 0 || Number(g.completedCycles) > 0)) {
      alert(t('Cannot Delete Active Group:\n"{name}" is currently active with ongoing payments or completed cycles. You cannot delete active financial groups directly.', { name: g.name }));
      return;
    }
    setDelTarget(g);
    setShowDeleteConfirm(true);
  };

  const doDelete = async () => {
    if (!delTarget) return;
    try {
      setNotice(null);
      const res = await makeRequest('/admin/groups/delete', {
        method: 'POST',
        body: JSON.stringify({ groupId: delTarget.id }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || t('Failed to delete group'));
      }

      setGroups(prev => prev.filter(g => g.id !== delTarget.id));
      setShowDeleteConfirm(false);
      if (selectedGroup?.id === delTarget.id) {
        setSelectedGroup(null);
        setViewMode(null);
      }
      setNotice({ text: t('Group "{name}" deleted successfully', { name: delTarget.name }), success: true });
      setDelTarget(null);
    } catch (err) {
      console.error('Error deleting group:', err);
      setNotice({ text: err.message || t('Failed to delete group'), success: false });
      setShowDeleteConfirm(false);
    }
  };

  // ── Save Group Info (Edit Group Modal) ──────────────────────
  const handleEditGroupSave = async (editData) => {
    setIsEditSaving(true);
    try {
      setNotice(null);
      const res = await makeRequest('/admin/groups/updateGroup', {
        method: 'POST',
        body: JSON.stringify({
          groupId: selectedGroup.id,
          groupName: editData.groupName,
          groupCode: editData.groupCode,
          totalAmount: editData.totalAmount,
          numberOfUsers: editData.numberOfUsers,
          duration: editData.duration,
          status: editData.status,
          createdDate: editData.createdDate,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || t('Failed to update group'));

      const displayStatus =
        String(editData.status || '').toLowerCase() === 'completed'
          ? 'Completed'
          : (String(editData.status || '').toLowerCase().includes('not') ? 'Not Started' : 'Active');
      const updatedDuration = Number(editData.duration || editData.numberOfUsers);
      const updatedStart = new Date(`${editData.createdDate}T00:00:00`);
      const updatedEnd = new Date(
        updatedStart.getFullYear(),
        updatedStart.getMonth() + updatedDuration,
        updatedStart.getDate()
      );
      const updatedEndDate = `${updatedEnd.getFullYear()}-${String(updatedEnd.getMonth() + 1).padStart(2, '0')}-${String(updatedEnd.getDate()).padStart(2, '0')}`;

      // Update groups in list
      setGroups(prev => prev.map(g => g.id === selectedGroup.id ? {
        ...g,
        name: editData.groupName,
        groupCode: editData.groupCode || g.groupCode,
        groupAmount: Number(editData.totalAmount),
        monthlyAmount: Number(editData.totalAmount) / updatedDuration,
        duration: updatedDuration,
        totalMembers: Number(editData.numberOfUsers),
        status: displayStatus,
        startDate: editData.createdDate,
        createdDate: editData.createdDate,
        endDate: updatedEndDate,
      } : g));

      // Update selectedGroup details
      setSelectedGroup(prev => ({
        ...prev,
        name: editData.groupName,
        groupCode: editData.groupCode || prev.groupCode,
        groupAmount: Number(editData.totalAmount),
        monthlyAmount: Number(editData.totalAmount) / updatedDuration,
        duration: updatedDuration,
        totalMembers: Number(editData.numberOfUsers),
        status: displayStatus,
        startDate: editData.createdDate,
        createdDate: editData.createdDate,
        endDate: updatedEndDate,
      }));

      setShowEditModal(false);
      setNotice({ text: t('Group details updated successfully'), success: true });
    } catch (err) {
      setNotice({ text: err.message || t('Failed to update group'), success: false });
    } finally {
      setIsEditSaving(false);
    }
  };

  // ── Clear / Delete Cycle Auction Winner ─────────────────────
  const handleDeleteCycleWinner = async () => {
    if (!selectedGroup || !monthlySnapshot?.winner) return;
    if (!window.confirm(t('Remove recorded winner "{name}" for this month?', { name: monthlySnapshot.winner.chitWinnerName }))) return;
    setIsAuctionSaving(true);
    try {
      setNotice(null);
      const period = getPeriodFromOffset(currentMonth);
      const res = await makeRequest('/admin/groups/deleteAuctionWinner', {
        method: 'POST',
        body: JSON.stringify({
          groupId: selectedGroup.id,
          month: period.month,
          year: period.year,
          cycleMonth: viewingCycleMonth,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || t('Failed to delete winner'));
      await loadMonthSnapshot(selectedGroup.id, currentMonth);
      loadGroupMembers(selectedGroup.id);
      setNotice({ text: t('Cycle auction winner cleared successfully'), success: true });
    } catch (err) {
      setNotice({ text: err.message || t('Failed to delete auction winner'), success: false });
    } finally {
      setIsAuctionSaving(false);
    }
  };

  // ── Save Payment Details ───────────────────────────────────
  const handlePaymentSave = async (paymentData) => {
    setIsPaymentSaving(true);
    try {
      setNotice(null);
      const period = getPeriodFromOffset(currentMonth);
      const res = await makeRequest('/admin/groups/saveMonthlyDetails', {
        method: 'POST',
        body: JSON.stringify({
          groupId: selectedGroup.id,
          month: period.month,
          year: period.year,
          currentMonthAmount: Number(paymentData.currentMonthAmount) || 0,
          elathThalupadi: Number(paymentData.elathThalupadi) || 0,
          commission: Number(paymentData.commission) || 0,
          deadlineDate: paymentData.deadlineDate || null,
          notes: paymentData.notes || '',
        }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || t('Failed to save payment details'));

      // Refresh snapshot
      await loadMonthSnapshot(selectedGroup.id, currentMonth);
      setShowPaymentModal(false);
      setNotice({ text: t('Payment details saved successfully'), success: true });
    } catch (err) {
      setNotice({ text: err.message || t('Failed to save payment details'), success: false });
    } finally {
      setIsPaymentSaving(false);
    }
  };

  // ── Save Auction Winner ───────────────────────────────────
  const handleAuctionWinnerSave = async (winnerData) => {
    setIsAuctionSaving(true);
    try {
      setNotice(null);
      const period = getPeriodFromOffset(currentMonth);

      let winnerUserId = null;
      try {
        const memRes = await makeRequest(`/admin/groups/getMembers?groupId=${selectedGroup.id}`);
        const memData = await safeJson(memRes);
        if (memRes.ok && memData?.success) {
          const membersList = memData.members || memData.data || [];
          const matched = membersList.find(
            m => m.phone === winnerData.chitWinnerMemberId ||
            (m.userId && String(m.userId) === winnerData.chitWinnerMemberId)
          );
          if (matched) winnerUserId = matched.userId;
        }
      } catch (err) {
        console.warn('Failed to fetch members for winner matching', err);
      }

      const res = await makeRequest('/admin/groups/saveAuctionWinner', {
        method: 'POST',
        body: JSON.stringify({
          groupId: selectedGroup.id,
          month: period.month,
          year: period.year,
          chitWinnerName: winnerData.chitWinnerName,
          chitWinnerMemberId: winnerData.chitWinnerMemberId,
          amountTaken: Number(winnerData.amountTaken) || 0,
          datePicked: winnerData.datePicked,
          winnerUserId,
        }),
      });
      const data = await safeJson(res);
      if (!res.ok || !data?.success) throw new Error(data?.message || t('Failed to save auction winner'));

      // Refresh snapshot & group members
      await loadMonthSnapshot(selectedGroup.id, currentMonth);
      loadGroupMembers(selectedGroup.id);
      setShowAuctionModal(false);
      setNotice({ text: t('Auction winner details saved successfully'), success: true });
    } catch (err) {
      setNotice({ text: err.message || t('Failed to save auction winner'), success: false });
    } finally {
      setIsAuctionSaving(false);
    }
  };

  // ── Filters & counts ─────────────────────────────────────
  const counts = useMemo(() => ({
    all: groups.length,
    active: groups.filter(g => g.status === 'Active').length,
    notStarted: groups.filter(g => g.status === 'Not Started').length,
    completed: groups.filter(g => g.status === 'Completed').length,
  }), [groups]);

  const filtered = useMemo(() => {
    let list = groups;
    if (activeTab === 'active') list = groups.filter(g => g.status === 'Active');
    else if (activeTab === 'not-started') list = groups.filter(g => g.status === 'Not Started');
    else if (activeTab === 'completed') list = groups.filter(g => g.status === 'Completed');

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(g =>
        g.name.toLowerCase().includes(q) ||
        String(g.id).toLowerCase().includes(q) ||
        String(g.groupCode || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [groups, activeTab, searchQuery]);

  // Memos for users are now handled inside the MemberRegistration modal component

  return (
    <div className="rn-page">
      {/* ── Page Header & Action Bar Container ── */}
      <div className="reports-header-container">
        <div className="reports-toolbar-row">
          {/* Tab Bar */}
          <div className="reports-tabs-wrapper">
            {[
              { key: 'all', label: t('All ({count})', { count: counts.all }) },
              { key: 'active', label: t('Active ({count})', { count: counts.active }) },
              { key: 'not-started', label: t('Not Started ({count})', { count: counts.notStarted }) },
              { key: 'completed', label: t('Completed ({count})', { count: counts.completed }) },
            ].map(tab => (
              <button
                key={tab.key}
                className={`reports-tab-btn ${activeTab === tab.key ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab(tab.key);
                  setSearchQuery('');
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search & New Group Action */}
          <div className="reports-filters-wrapper">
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

            <button
              className="reports-refresh-btn"
              onClick={() => navigate('/admin/create-group')}
              title={t('New Group')}
              style={{
                border: '1px solid #2E7D32',
                background: '#2E7D32',
                color: '#FFFFFF',
                fontWeight: 600,
                borderRadius: '8px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
            >
              <RiAddLine size={16} color="#FFFFFF" />
              <span>{t('New Group')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* List */}
      {status === 'loading' ? (
        <div className="rn-list">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="gc-card skeleton-pulse" style={{ pointerEvents: 'none', height: 260 }}>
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
              </div>
            </div>
          ))}
        </div>
      ) : status === 'error' ? (
        <div className="rn-empty">
          <RiAlertLine size={36} color="var(--danger)" style={{ marginBottom: 12 }} />
          <h3 style={{ color: '#030712', fontWeight: 700 }}>{t('Failed to load groups')}</h3>
          <p><button className="reports-refresh-btn" style={{ margin: '12px auto 0' }} onClick={loadGroups}>
            <RiRefreshLine size={16} /> {t('Retry')}
          </button></p>
        </div>
      ) : filtered.length === 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: 340, padding: '32px 0', textAlign: 'center' }}>
          <LottieComponent
            animationData={noFileAnimation}
            loop={true}
            style={{ width: 220, height: 220 }}
          />
          <h3 style={{ margin: '12px 0 6px', fontSize: '16px', fontWeight: 700, color: '#030712' }}>
            {t('No groups found')}
          </h3>
          <p style={{ margin: 0, fontSize: '13px', color: '#6B7A6E', fontWeight: 500 }}>
            {activeTab === 'all'
              ? t('No groups match your query.')
              : activeTab === 'active'
                ? t('No active groups match your query.')
                : activeTab === 'not-started'
                  ? t('No not started groups match your query.')
                  : t('No completed groups match your query.')}
          </p>
        </div>
      ) : (
        <div className="rn-list">
          {filtered.map(g => {
            const color = scOf(g.status);
            const totalCycles = Number(g.duration) || 20;
            const completed = Number(g.completedCycles) || 0;
            const remainingCycles = Math.max(0, totalCycles - completed);
            const pct = Math.min(100, Math.round((completed / totalCycles) * 100));
            const poolValue = Number(g.groupAmount) || 0;
            const monthlyAmount = g.monthlyAmount || (totalCycles > 0 ? Math.round(poolValue / totalCycles) : 0);

            return (
              <div key={g.id} className="gc-card mg-enhanced-card" onClick={() => openGroupDetails(g)}>
                {/* Header */}
                <div className="gc-header">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {/* Group Name & Next Chit Days Row */}
                    <div className="mg-header-title-row">
                      <h3 className="gc-name" style={{ margin: 0 }}>{g.name === 'Untitled' ? t('Untitled') : g.name}</h3>
                      <span className="mg-days-pill">
                        {t('Next Chit: {days} Days', { days: calculateDaysToNextChit(g) })}
                      </span>
                    </div>

                    {/* Status & Month Row */}
                    <div className="mg-header-badges-row">
                      <span className="gc-badge mg-status-pill" style={{ background: color }}>
                        <StatusIcon status={g.status} size={11} color="#ffffff" />
                        <span>{t(g.status.toUpperCase())}</span>
                      </span>
                      <span className="mg-month-pill">
                        <RiCalendarLine size={11} />
                        <span>{g.currentMonthDisplay || (g.duration ? t('1st Month of {total}', { total: g.duration }) : t('1st Month'))}</span>
                      </span>
                      {(g.status === 'Not Started' || g.status === 'not-started') && (
                        <button
                          type="button"
                          className="mg-activate-pill"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleActivateGroup(g);
                          }}
                          disabled={activatingGroupId === g.id}
                          title={t('Activate this chit group')}
                        >
                          <RiPlayCircleLine size={12} />
                          <span>{activatingGroupId === g.id ? t('Starting...') : t('Activate')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <button className="gc-arrow-btn" onClick={(e) => { e.stopPropagation(); openGroupDetails(g); }} title={t('View Group Details')}>
                    <RiChevronRightLine size={24} color="#9CA3AF" />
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
                      <strong className="mg-metric-val">{t('{cur} / {total} Enrolled', { cur: g.currentMembers || 0, total: g.totalMembers })}</strong>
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
                      <span className="gc-progress-txt">{t('{completed}/{total} Cycles ({rem} left)', { completed, total: totalCycles, rem: remainingCycles })}</span>
                      <span className="gc-progress-pct" style={{ color }}>{pct}%</span>
                    </div>
                    <div className="gc-bar">
                      <div className="gc-bar-fill" style={{ width: `${pct}%`, background: color }} />
                    </div>
                  </div>

                  {/* Dates Footer */}
                  <div className="gc-footer" style={{ paddingTop: 12 }}>
                    <span className="gc-date" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <RiCalendarLine size={13} color="#64748b" />
                      {t('Start:')} {formatDate(g.startDate)}
                    </span>
                    <span className="gc-date" style={{ textAlign: 'right', display: 'inline-flex', alignItems: 'center', gap: 5, justifyContent: 'flex-end' }}>
                      {t('End:')} {formatDate(g.endDate)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Side Panel ───────────────────────────────────── */}
      {selectedGroup && viewMode && (
        <div className="mg2-panel-overlay" onClick={closeDrawer}>
          <div className="mg2-panel" role="dialog" aria-modal="true" aria-labelledby="mg2-panel-title" onClick={e => e.stopPropagation()}>
            {/* Panel Header */}
            <div className="mg2-panel-head">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="mg2-drawer-title-row">
                  <h3 id="mg2-panel-title" className="mg2-drawer-title">{selectedGroup.name === 'Untitled' ? t('Untitled') : selectedGroup.name}</h3>
                  {selectedGroup.groupCode && (
                    <span className="mg2-drawer-code-chip">#{selectedGroup.groupCode}</span>
                  )}
                </div>
                <div className="mg2-drawer-meta-row">
                  <span className="mg2-drawer-meta-text">
                    {formatCurrency(selectedGroup.monthlyAmount || Math.round((selectedGroup.groupAmount || 0) / (selectedGroup.duration || 20)))}{t('/mo')} · {t('{cur}/{total} enrolled', { cur: selectedGroup.currentMembers || 0, total: selectedGroup.totalMembers })}
                  </span>
                  <span className="mg2-drawer-cycle-chip">
                    <RiCalendarLine size={11} />
                    <span>{selectedGroup.currentMonthDisplay || t('{count} Months', { count: selectedGroup.duration || 20 })}</span>
                  </span>
                </div>
              </div>

              <div className="mg2-drawer-head-right">
                <div className="mg2-next-chit-box">
                  <div className="mg2-next-chit-lbl">{t('Next Chit In')}</div>
                  <div className="mg2-next-chit-val">{t('{days} Days', { days: calculateDaysToNextChit(selectedGroup) })}</div>
                </div>
                <button type="button" className="mg2-drawer-close" onClick={closeDrawer} title={t('Close drawer (Esc)')}>
                  <RiCloseLine size={17} />
                </button>
              </div>
            </div>

            {/* Panel Tabs */}
            <div className="mg2-panel-tabs">
              <button
                type="button"
                className={`mg2-panel-tab ${viewMode === 'details' ? 'active' : ''}`}
                onClick={() => setViewMode('details')}
              >
                <RiInformationLine size={14} /> {t('Details')}
              </button>
              <button
                type="button"
                className={`mg2-panel-tab ${viewMode === 'groups' ? 'active' : ''}`}
                onClick={() => setViewMode('groups')}
              >
                <RiGroupLine size={14} /> {t('Members ({count})', { count: selectedGroup.currentMembers || 0 })}
              </button>
            </div>

            {notice && (
              <div className={`mg2-drawer-alert ${notice.success ? 'success' : 'error'}`}>
                {notice.success ? <RiCheckLine size={15} /> : <RiAlertLine size={15} />}
                <span>{notice.text}</span>
              </div>
            )}

            {/* Details View */}
            {viewMode === 'details' && (
              <div className="mg2-details-container">
                {/* ── Group Overview Section ── */}
                <div className="mg2-section-card">
                  <div className="mg2-card-header">
                    <h4 className="mg2-card-title"><RiGroupLine size={15} /> {t('Group Overview')}</h4>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {(selectedGroup.status === 'Not Started' || selectedGroup.status === 'not-started') && (
                        <button
                          type="button"
                          className="mg2-icon-edit-btn activate"
                          onClick={() => handleActivateGroup(selectedGroup)}
                          disabled={activatingGroupId === selectedGroup.id}
                          title={t('Activate this chit group')}
                        >
                          <RiPlayCircleLine size={14} />
                          <span>{activatingGroupId === selectedGroup.id ? t('Starting...') : t('Activate')}</span>
                        </button>
                      )}
                      <button type="button" className="mg2-icon-edit-btn" onClick={() => setShowEditModal(true)} title={t('Edit Group Info')}>
                        <RiPencilLine size={13} />
                        <span>{t('Edit')}</span>
                      </button>
                      <button type="button" className="mg2-icon-edit-btn danger" onClick={() => confirmDelete(selectedGroup)} title={t('Delete Group')}>
                        <RiDeleteBinLine size={13} />
                        <span>{t('Delete')}</span>
                      </button>
                    </div>
                  </div>
                  <div className="mg2-overview-body">
                    <div className="mg2-kpi-grid">
                      <div className="mg2-kpi-cell">
                        <span className="mg2-kpi-lbl">{t('Total Fund Pool')}</span>
                        <strong className="mg2-kpi-val">{formatCurrency(selectedGroup.groupAmount)}</strong>
                      </div>
                      <div className="mg2-kpi-cell">
                        <span className="mg2-kpi-lbl">{t('Monthly Share')}</span>
                        <strong className="mg2-kpi-val">
                          {formatCurrency(selectedGroup.monthlyAmount || Math.round((selectedGroup.groupAmount || 0) / (selectedGroup.duration || 20)))}
                          <small>{t('/mo')}</small>
                        </strong>
                      </div>
                      <div className="mg2-kpi-cell">
                        <span className="mg2-kpi-lbl">{t('Enrolled Members')}</span>
                        <strong className="mg2-kpi-val">
                          {selectedGroup.currentMembers || 0} / {selectedGroup.totalMembers || '--'}
                        </strong>
                      </div>
                      <div className="mg2-kpi-cell">
                        <span className="mg2-kpi-lbl">{t('Current Cycle')}</span>
                        <strong className="mg2-kpi-val accent">
                          {selectedGroup.currentMonthDisplay || t('1st Month of {total}', { total: selectedGroup.duration || 20 })}
                        </strong>
                      </div>
                    </div>

                    <div className="mg2-meta-grid">
                      <div className="mg2-meta-item">
                        <span>{t('Status')}</span>
                        <strong style={{ color: scOf(selectedGroup.status) }}>
                          {t(selectedGroup.status.toUpperCase())}
                        </strong>
                      </div>
                      <div className="mg2-meta-item">
                        <span>{t('Duration')}</span>
                        <strong>{t('{count} months', { count: selectedGroup.duration || selectedGroup.totalMembers || '--' })}</strong>
                      </div>
                      <div className="mg2-meta-item">
                        <span>{t('Start Date')}</span>
                        <strong>{formatDate(selectedGroup.startDate)}</strong>
                      </div>
                      <div className="mg2-meta-item">
                        <span>{t('End Date')}</span>
                        <strong>{selectedGroup.endDate ? formatDate(selectedGroup.endDate) : '--'}</strong>
                      </div>
                      <div className="mg2-meta-item">
                        <span>{t('Group Code')}</span>
                        <strong>{selectedGroup.groupCode || '--'}</strong>
                      </div>
                      <div className="mg2-meta-item">
                        <span>{t('Group Name')}</span>
                        <strong>{selectedGroup.name === 'Untitled' ? t('Untitled') : selectedGroup.name}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ── Unified Cycle Timeline & Navigator Card ── */}
                <div className="mg2-section-card">
                  <div className="mg2-card-header">
                    <div className="mg2-cycle-pill-tag">
                      <RiCalendarLine size={13} />
                      <span>{t('MONTH {cur} OF {total}', { cur: viewingCycleMonth, total: totalGroupDuration })}</span>
                    </div>
                    {viewingCycleMonth === maxElapsedCycle && (
                      <span className="mg2-cycle-active-tag">
                        {t('Current Active Cycle')}
                      </span>
                    )}
                  </div>

                  <div className="mg2-cycle-card-body">
                    <div className="mg2-cycle-pills-scroll">
                      {Array.from({ length: totalGroupDuration }, (_, i) => i + 1).map(cycleNum => {
                        const isSelected = viewingCycleMonth === cycleNum;
                        const isPastOrCurrent = cycleNum <= maxElapsedCycle;
                        return (
                          <button
                            key={cycleNum}
                            type="button"
                            onClick={() => selectCycleMonth(cycleNum)}
                            disabled={snapshotLoading}
                            className={`mg2-cycle-pill-btn ${isSelected ? 'active' : isPastOrCurrent ? 'elapsed' : ''}`}
                          >
                            {t('Month {num}', { num: cycleNum })}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mg2-month-nav">
                      <button
                        type="button"
                        className="mg2-month-nav-btn"
                        onClick={() => setCurrentMonth(prev => prev - 1)}
                        disabled={isStartMonth || snapshotLoading}
                        title={t('Previous Month')}
                      >
                        <RiChevronLeftLine size={15} />
                        <span>{t('Prev')}</span>
                      </button>

                      <div className="mg2-month-display">
                        <span className="mg2-month-label">
                          {snapshotLoading ? t('Updating Month...') : t('Viewing Month {cur} of {total}', { cur: viewingCycleMonth, total: totalGroupDuration })}
                        </span>
                        <strong className="mg2-month-value" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          {getMonthLabel(currentMonth)}
                          {snapshotLoading && (
                            <RiLoader4Line size={14} className="spin-anim" color="#1B3322" />
                          )}
                        </strong>
                        {currentMonth === 0 && <span className="mg2-current-badge">{t('Current')}</span>}
                      </div>

                      <button
                        type="button"
                        className="mg2-month-nav-btn"
                        onClick={() => setCurrentMonth(prev => prev + 1)}
                        disabled={viewingCycleMonth >= totalGroupDuration || snapshotLoading}
                        title={t('Next Month')}
                      >
                        <span>{t('Next')}</span>
                        <RiChevronRightLine size={15} />
                      </button>
                    </div>
                  </div>
                </div>

                {snapshotLoading ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {/* Payment Skeleton */}
                    <div className="mg2-section-card skeleton-pulse" style={{ padding: '16px', background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                      <div style={{ width: '40%', height: 16, background: '#e2e8f0', borderRadius: 4, marginBottom: 14 }} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                        <div style={{ width: '35%', height: 12, background: '#f1f5f9', borderRadius: 4 }} />
                        <div style={{ width: '25%', height: 12, background: '#f1f5f9', borderRadius: 4 }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                        <div style={{ width: '30%', height: 12, background: '#f1f5f9', borderRadius: 4 }} />
                        <div style={{ width: '20%', height: 12, background: '#f1f5f9', borderRadius: 4 }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px dashed #e2e8f0' }}>
                        <div style={{ width: '40%', height: 14, background: '#e2e8f0', borderRadius: 4 }} />
                        <div style={{ width: '30%', height: 14, background: '#e2e8f0', borderRadius: 4 }} />
                      </div>
                    </div>

                    {/* Auction Winner Skeleton */}
                    <div className="mg2-section-card skeleton-pulse" style={{ padding: '16px', background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                      <div style={{ width: '35%', height: 16, background: '#e2e8f0', borderRadius: 4, marginBottom: 14 }} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                        <div style={{ width: '30%', height: 12, background: '#f1f5f9', borderRadius: 4 }} />
                        <div style={{ width: '40%', height: 12, background: '#f1f5f9', borderRadius: 4 }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <div style={{ width: '35%', height: 12, background: '#f1f5f9', borderRadius: 4 }} />
                        <div style={{ width: '25%', height: 12, background: '#f1f5f9', borderRadius: 4 }} />
                      </div>
                    </div>
                  </div>
                ) : snapshotError ? (
                  <div className="mg2-data-error" role="alert">
                    <RiAlertLine size={18} />
                    <div>
                      <strong>{t('Monthly details could not be loaded')}</strong>
                      <p>{snapshotError}</p>
                      <button type="button" onClick={() => loadMonthSnapshot(selectedGroup.id, currentMonth)}>
                        <RiRefreshLine size={14} /> {t('Try again')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* ── Payment Details Section ── */}
                    <div className="mg2-section-card">
                      <div className="mg2-card-header">
                        <h4 className="mg2-card-title"><RiMoneyDollarCircleLine size={16} /> {t('Payment Config')}</h4>
                        <button className="mg2-icon-edit-btn" onClick={() => setShowPaymentModal(true)} title={t('Edit Monthly Payments')}>
                          <RiPencilLine size={14} />
                          <span>{t('Configure')}</span>
                        </button>
                      </div>
                      <div className="mg2-card-body">
                        {monthlySnapshot?.payment ? (
                          <>
                            <div className="rn-detail-row">
                              <span>{t('Amount to be Paid')}</span>
                              <strong>{formatCurrency(monthlySnapshot.payment.currentMonthAmount)}</strong>
                            </div>
                            <div className="rn-detail-row">
                              <span>{t('Discount (எலத் தள்ளுபடி)')}</span>
                              <strong style={{ color: '#dc2626' }}>- {formatCurrency(monthlySnapshot.payment.elathThalupadi)}</strong>
                            </div>
                            <div className="rn-detail-row">
                              <span>{t('Commission (கசர்)')}</span>
                              <strong style={{ color: '#10b981' }}>+ {formatCurrency(monthlySnapshot.payment.commission)}</strong>
                            </div>
                            <div className="rn-detail-row net-amount-row" style={{ borderTop: '1px dashed #e2e8f0', paddingTop: 8, marginTop: 8 }}>
                              <span style={{ fontWeight: 700, color: '#0f172a' }}>{t('Net Collection Amount')}</span>
                              <strong style={{ color: 'var(--primary)', fontSize: 15, fontWeight: 800 }}>
                                {formatCurrency(
                                  Number(monthlySnapshot.payment.currentMonthAmount) +
                                  Number(monthlySnapshot.payment.commission) -
                                  Number(monthlySnapshot.payment.elathThalupadi)
                                )}
                              </strong>
                            </div>
                            {monthlySnapshot.payment.deadlineDate && (
                              <div className="rn-detail-row">
                                <span>{t('Payment Due Date')}</span>
                                <strong style={{ color: '#d97706' }}>
                                  {formatDate(monthlySnapshot.payment.deadlineDate)}
                                </strong>
                              </div>
                            )}
                            {monthlySnapshot.payment.notes && (
                              <div style={{ marginTop: 10, fontSize: 12, color: '#64748b', background: '#f8fafc', padding: 8, borderRadius: 6, border: '1px solid #e2e8f0' }}>
                                <strong>{t('Notes:')}</strong> {monthlySnapshot.payment.notes}
                              </div>
                            )}
                          </>
                        ) : (
                          <div style={{ padding: '12px 0', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                            {t('No custom payment details configured for this month.')}
                            <div style={{ marginTop: 6, fontSize: 12 }}>{t('Using group monthly default:')} <strong>{formatCurrency(Math.round((selectedGroup.groupAmount || 0) / (selectedGroup.duration || 20)))}</strong></div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* ── Auction Winner Section ── */}
                    <div className="mg2-section-card">
                      <div className="mg2-card-header">
                        <h4 className="mg2-card-title"><RiTrophyLine size={16} /> {t('Auction Winner')}</h4>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="mg2-icon-edit-btn" onClick={() => setShowAuctionModal(true)} title={t('Register or Edit Winner')}>
                            <RiTrophyLine size={14} />
                            <span>{monthlySnapshot?.winner ? t('Edit Winner') : t('Register')}</span>
                          </button>
                          {monthlySnapshot?.winner && (
                            <button
                              className="mg2-icon-edit-btn"
                              style={{ borderColor: '#fca5a5', color: '#dc2626' }}
                              onClick={handleDeleteCycleWinner}
                              disabled={isAuctionSaving}
                              title={t('Remove Recorded Winner')}
                            >
                              <RiDeleteBinLine size={14} />
                              <span>{t('Clear')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mg2-card-body">
                        {monthlySnapshot?.winner ? (
                          <>
                            <div className="rn-detail-row">
                              <span>{t('Winner Name')}</span>
                              <strong style={{ color: '#1B3322', fontWeight: 700 }}>{monthlySnapshot.winner.chitWinnerName}</strong>
                            </div>
                            <div className="rn-detail-row">
                              <span>{t('Winner Phone')}</span>
                              <strong>{monthlySnapshot.winner.chitWinnerMemberId || '--'}</strong>
                            </div>
                            <div className="rn-detail-row">
                              <span>{t('Amount Taken')}</span>
                              <strong style={{ color: '#059669' }}>{formatCurrency(monthlySnapshot.winner.amountTaken)}</strong>
                            </div>
                            <div className="rn-detail-row">
                              <span>{t('Auction Date')}</span>
                              <strong>{formatDate(monthlySnapshot.winner.datePicked)}</strong>
                            </div>
                          </>
                        ) : (
                          <div style={{ padding: '12px 0', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
                            {t("No winner registered for this month's auction cycle.")}
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Groups (Members list & Adder) View */}
            {viewMode === 'groups' && (
              <MemberRegistration
                inline={true}
                isOpen={true}
                group={selectedGroup}
                onMembersUpdate={handleMembersUpdate}
              />
            )}

          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {showDeleteConfirm && (
        <div className="rn-modal-backdrop" onClick={() => setShowDeleteConfirm(false)}>
          <div className="rn-modal" onClick={e => e.stopPropagation()}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#dc2626', fontWeight: 800, margin: '0 0 10px' }}>
              <RiDeleteBinLine size={20} /> {t('Delete Group & Chat Room?')}
            </h3>
            <p style={{ color: '#475569', fontSize: 13.5, lineHeight: 1.5, margin: 0 }}>
              {t('Are you sure you want to delete "{name}"? Deleting this group will permanently remove it and its linked chat room for all members. This action cannot be undone.', { name: delTarget?.name || '' })}
            </p>
            <div className="rn-form-row" style={{ marginTop: 20 }}>
              <button style={{ padding: '10px 16px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#f8fafc', fontWeight: 700, cursor: 'pointer', flex: 1 }} onClick={() => setShowDeleteConfirm(false)}>{t('Cancel')}</button>
              <button className="rn-primary rn-danger" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '10px 16px', borderRadius: '6px', border: 'none', fontWeight: 700, cursor: 'pointer', background: '#dc2626', color: '#ffffff' }} onClick={doDelete}>
                <RiDeleteBinLine size={15} /> {t('Delete Group')}
              </button>
            </div>
          </div>
        </div>
      )}



      {showEditModal && (
        <EditModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          initialData={selectedGroup}
          onSave={handleEditGroupSave}
          isSaving={isEditSaving}
        />
      )}

      <PaymentD
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        initialData={monthlySnapshot?.payment}
        defaultAmount={selectedGroup?.monthlyAmount || Math.round((selectedGroup?.groupAmount || 0) / (selectedGroup?.duration || 20))}
        onSave={handlePaymentSave}
        isSaving={isPaymentSaving}
      />

      <AuctionW
        isOpen={showAuctionModal}
        onClose={() => setShowAuctionModal(false)}
        initialData={monthlySnapshot?.winner}
        onSave={handleAuctionWinnerSave}
        isSaving={isAuctionSaving}
        groupMembers={groupMembers}
      />
    </div>
  );
};

export default ManageGroups;
