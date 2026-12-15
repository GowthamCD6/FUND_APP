import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { makeRequest, safeJson, tokenStore, resolveMediaUrl } from '../../../api/apiClient.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import AuctionWS from '../../../services/AuctionWebSocketService.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import {
  Gavel as RiGavelLine, Users as RiGroupLine, Check as RiCheckLine, X as RiCloseLine,
  Loader2 as RiLoader4Line, AlertTriangle as RiAlertLine, Search as RiSearchLine,
  RefreshCw as RiRefreshLine, ChevronRight as RiChevronRightLine, Dice5 as RiDiceLine,
  Play as RiPlayLine, Pause as RiPauseLine, RotateCcw as RiResetLine, Timer as RiTimerLine,
  Trophy as RiTrophyLine, Crown as RiCrownLine, History as RiHistoryLine, Zap as RiZapLine,
  Wifi as RiWifiLine, WifiOff as RiWifiOffLine, UserCheck as RiUserCheckLine,
  Clock as RiTimeLine, CircleDollarSign as RiMoneyDollarCircleLine, Calendar as RiCalendarLine,
  Phone as RiPhoneLine, CheckCircle2 as RiCheckCircle2, ArrowRight as RiArrowRightLine,
  Lock as RiLockLine, Edit3 as RiEditLine, Info as RiInfoLine
} from 'lucide-react';
import './Auction.css';
import BettingAuction from './components/BettingAuction.jsx';
import RandomAuction from './components/RandomAuction.jsx';

const SC = {
  active: '#10B981',
  ongoing: '#10B981',
  completed: '#6B46C1',
  'not started': '#6B7280',
};
const scOf = (s) => SC[String(s).toLowerCase()] || '#6B7280';

const StatusIcon = ({ status, size = 11, color }) => {
  const s = String(status).toLowerCase();
  const Icon = s === 'completed' || s === 'active' || s === 'ongoing' ? RiCheckLine : RiTimeLine;
  return <Icon size={size} color={color || scOf(s)} style={{ verticalAlign: 'middle', flexShrink: 0 }} />;
};

const getAuctionInitials = (name) => {
  const raw = String(name || '?').trim();
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  return raw.slice(0, 2).toUpperCase() || '?';
};

const AuctionMemberAvatar = ({ name, imageUrl, size = 34, variant = 'default' }) => {
  const { t } = useLanguage();
  const [failedSrc, setFailedSrc] = useState('');
  const imgSrc = imageUrl ? resolveMediaUrl(imageUrl) : '';
  const imgFailed = Boolean(imgSrc) && failedSrc === imgSrc;

  return (
    <div
      className={`auc-avatar-shell ${variant}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.34)),
      }}
    >
      {imgSrc && !imgFailed ? (
        <img
          src={imgSrc}
          alt={name || t('Member')}
          className="auc-avatar-img"
          onError={() => setFailedSrc(imgSrc)}
        />
      ) : (
        <span>{getAuctionInitials(name)}</span>
      )}
    </div>
  );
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

const Auction = () => {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [groups, setGroups] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [activeTab, setActiveTab] = useState('active'); // 'active' | 'completed' (Top Tabs)
  const [auctionType, setAuctionType] = useState('betting'); // 'betting' | 'random'
  const [poolAmount, setPoolAmount] = useState('');
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [groupSearchQuery, setGroupSearchQuery] = useState('');
  
  // Simulation Steps & States
  const [currentStep, setCurrentStep] = useState('setup'); // 'setup' | 'run'
  const [participants, setParticipants] = useState([]);
  const [showResultModal, setShowResultModal] = useState(false);
  const [auctionResult, setAuctionResult] = useState(null);
  const [savingWinner, setSavingWinner] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [pageNotice, setPageNotice] = useState({ text: '', type: 'error', title: '' });
  const toastTimerRef = useRef(null);

  const showToast = useCallback((notice) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (!notice || !notice.text) {
      setPageNotice({ text: '', type: 'error', title: '' });
      return;
    }
    const duration = notice.duration || 4200;
    setPageNotice({
      text: notice.text,
      type: notice.type || 'error',
      title: notice.title || (notice.type === 'success' ? t('Success') : notice.type === 'warning' ? t('Attention') : t('Notice'))
    });
    toastTimerRef.current = setTimeout(() => {
      setPageNotice({ text: '', type: 'error', title: '' });
    }, duration);
  }, [t]);

  const hideToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setPageNotice({ text: '', type: 'error', title: '' });
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // ──── Betting Auction Live State ────
  const [initialAmount, setInitialAmount] = useState('');
  const [auctionDuration, setAuctionDuration] = useState(300); // seconds
  const [isAuctionActive, setIsAuctionActive] = useState(false);
  const [auctionStarted, setAuctionStarted] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(300);
  const [auctionStartTime, setAuctionStartTime] = useState(null);
  const [auctionHistory, setAuctionHistory] = useState([]);
  const [activeBidders, setActiveBidders] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);

  // ──── Random Auction & Side Modal Configuration State ────
  const [setupMode, setSetupMode] = useState('random'); // 'random' | 'betting' | 'direct'
  const [isRolling, setIsRolling] = useState(false);
  const [diceValue, setDiceValue] = useState(1);
  const [rollTimer, setRollTimer] = useState(0);
  const [joinedParticipants, setJoinedParticipants] = useState(new Set());
  const [declinedParticipants, setDeclinedParticipants] = useState(new Set());
  const [showDiceResult, setShowDiceResult] = useState(false);
  const [drawMode, setDrawMode] = useState('random'); // 'random' | 'manual' (manual = Admin Privilege)
  const [selectedWinnerId, setSelectedWinnerId] = useState(null);
  const [auctionCycleMonth, setAuctionCycleMonth] = useState(1);
  const [completedAuctions, setCompletedAuctions] = useState([]);
  const [loadingCompletedAuctions, setLoadingCompletedAuctions] = useState(false);
  const [isOverridingCompletedMonth, setIsOverridingCompletedMonth] = useState(false);

  // ──── Direct Winner Entry State (inside Side Modal) ────
  const [directWinnerMemberId, setDirectWinnerMemberId] = useState('');
  const [directWinnerName, setDirectWinnerName] = useState('');
  const [directWinnerPhone, setDirectWinnerPhone] = useState('');
  const [directAmountTaken, setDirectAmountTaken] = useState('');
  const [directDatePicked, setDirectDatePicked] = useState(() => new Date().toISOString().split('T')[0]);
  const [savingDirectWinner, setSavingDirectWinner] = useState(false);

  const unsubscribeRef = useRef([]);
  const timerRef = useRef(null);

  // ──── WebSocket Connection ────
  useEffect(() => {
    const initWebSocket = async () => {
      try {
        const token = tokenStore.getAccessToken();
        const userId = user?.id;
        if (token && userId) {
          await AuctionWS.connect(token, userId, 'admin');
          setWsConnected(true);

          const unsubs = [
            AuctionWS.on('connected', () => setWsConnected(true)),
            AuctionWS.on('disconnected', () => setWsConnected(false)),
            AuctionWS.on('auction_started', handleAuctionStartedEvent),
            AuctionWS.on('bid_placed', handleBidPlacedEvent),
            AuctionWS.on('time_update', handleTimeUpdateEvent),
            AuctionWS.on('auction_ended', handleAuctionEndedEvent),
            AuctionWS.on('auction_paused', () => setIsAuctionActive(false)),
            AuctionWS.on('auction_resumed', () => setIsAuctionActive(true)),
            AuctionWS.on('auction_reset', handleAuctionResetEvent),
            AuctionWS.on('user_joined_auction', handleUserJoinedEvent),
            AuctionWS.on('user_declined_auction', handleUserDeclinedEvent),
            AuctionWS.on('auction_participants_sync', handleParticipantsSyncEvent),
            AuctionWS.on('error', (err) => console.error('WebSocket Error:', err)),
          ];
          unsubscribeRef.current = unsubs;
        }
      } catch (error) {
        console.error('Failed to connect WebSocket:', error);
        setWsConnected(false);
      }
    };

    initWebSocket();

    return () => {
      unsubscribeRef.current.forEach(unsub => unsub?.());
      AuctionWS.disconnect();
    };
  }, [user?.id]);

  // ──── WebSocket Event Handlers ────
  const handleAuctionStartedEvent = useCallback((data) => {
    setAuctionStartTime(data.startTime);
    setAuctionDuration(data.duration || 300);
    setTimeRemaining(data.duration || 300);
    setIsAuctionActive(true);
    setAuctionStarted(true);
    setAuctionHistory([]);
    setActiveBidders([]);
  }, []);

  const handleBidPlacedEvent = useCallback((data) => {
    const { userId, userName, amount, timestamp } = data;

    setParticipants(prev => {
      const updated = [...prev];
      const idx = updated.findIndex(p => String(p.userId) === String(userId));
      if (idx >= 0) updated[idx] = { ...updated[idx], bid: amount, bidTime: timestamp };
      return updated;
    });

    setAuctionHistory(prev => [...prev, {
      userId,
      user: userName,
      bid: amount,
      time: new Date(timestamp).toLocaleTimeString(language === 'ta' ? 'ta-IN' : 'en-IN'),
    }]);

    setActiveBidders(prev => {
      const exists = prev.find(b => String(b.userId) === String(userId));
      if (exists) {
        return prev.map(b => String(b.userId) === String(userId) ? { ...b, amount, timestamp } : b);
      }
      return [...prev, { userId, userName, amount, timestamp }];
    });
  }, [language]);

  const handleTimeUpdateEvent = useCallback((data) => {
    setTimeRemaining(Math.max(0, data.remainingTime));
  }, []);

  const handleAuctionEndedEvent = useCallback((data) => {
    const { winner: winnerData } = data;
    setIsAuctionActive(false);

    if (winnerData) {
      setAuctionResult({
        type: auctionType,
        winner: {
          ...winnerData,
          name: winnerData.userName,
          bid: winnerData.amount,
        },
        amountTaken: winnerData.amount,
        dividend: 0,
      });
      setShowResultModal(true);
    }
  }, [auctionType]);

  const handleAuctionResetEvent = useCallback(() => {
    setIsAuctionActive(false);
    setAuctionStarted(false);
    setTimeRemaining(300);
    setAuctionHistory([]);
    setActiveBidders([]);
  }, []);

  const handleUserJoinedEvent = useCallback((data) => {
    if (!data) return;
    if (Array.isArray(data.joinedUserIds)) {
      setJoinedParticipants(prev => {
        const next = new Set(prev);
        data.joinedUserIds.forEach(id => next.add(String(id)));
        return next;
      });
    } else if (data.userId) {
      setJoinedParticipants(prev => {
        const newSet = new Set(prev);
        newSet.add(String(data.userId));
        return newSet;
      });
    }
    if (data.userId) {
      setDeclinedParticipants(prev => {
        const next = new Set(prev);
        next.delete(String(data.userId));
        return next;
      });
    }
  }, []);

  const handleUserDeclinedEvent = useCallback((data) => {
    if (!data) return;
    if (data.userId) {
      setDeclinedParticipants(prev => {
        const next = new Set(prev);
        next.add(String(data.userId));
        return next;
      });
      setJoinedParticipants(prev => {
        const next = new Set(prev);
        next.delete(String(data.userId));
        return next;
      });
    }
  }, []);

  const handleParticipantsSyncEvent = useCallback((data) => {
    if (!data) return;
    if (Array.isArray(data.joinedUserIds)) {
      setJoinedParticipants(new Set(data.joinedUserIds.map(String)));
    }
    if (Array.isArray(data.declinedUserIds)) {
      setDeclinedParticipants(new Set(data.declinedUserIds.map(String)));
    }
  }, []);

  // Poll /admin/auctions/status while waiting in 'run' view so Web & Mobile App stay synced
  useEffect(() => {
    if (currentStep !== 'run' || !selectedGroup?.id) return;
    let active = true;
    const syncStatus = async () => {
      try {
        const res = await makeRequest(`/admin/auctions/status?groupId=${selectedGroup.id}`);
        const json = await safeJson(res);
        if (active && json?.success && json?.active && json?.data) {
          if (Array.isArray(json.data.joinedUserIds)) {
            setJoinedParticipants(prev => {
              const next = new Set(prev);
              json.data.joinedUserIds.forEach(id => next.add(String(id)));
              return next;
            });
          }
          if (Array.isArray(json.data.declinedUserIds)) {
            setDeclinedParticipants(new Set(json.data.declinedUserIds.map(String)));
          }
        }
      } catch (_) {}
    };
    syncStatus();
    const iv = setInterval(syncStatus, 3500);
    return () => {
      active = false;
      clearInterval(iv);
    };
  }, [currentStep, selectedGroup?.id]);

  // ──── Local Timer Sync for Betting ────
  useEffect(() => {
    if (!isAuctionActive || !auctionStartTime) return;

    timerRef.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - auctionStartTime) / 1000);
      const remaining = Math.max(0, auctionDuration - elapsed);
      setTimeRemaining(remaining);

      if (remaining === 0) {
        clearInterval(timerRef.current);
        if (auctionType === 'betting') handleEndAuction();
      }
    }, 100);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isAuctionActive, auctionStartTime, auctionDuration, auctionType]);

  // Fetch groups
  const fetchGroups = async () => {
    try {
      setLoadingGroups(true);
      const res = await makeRequest('/admin/groups/getGroups');
      const data = await safeJson(res);
      if (data.success) {
        const mapped = (data.data || []).map(g => ({
          id: g.id,
          name: g.name || g.group_name || 'Untitled',
          status: String(g.status || 'Not Started').toLowerCase(),
          totalMembers: Number(g.totalMembers ?? g.total_members ?? 0),
          currentMembers: g.currentMembers !== undefined ? Number(g.currentMembers) : (g.current_members !== undefined ? Number(g.current_members) : Number(g.totalMembers ?? g.total_members ?? 0)),
          duration: g.duration || 20,
          groupAmount: Number(g.groupAmount || g.group_amount) || 0,
          monthlyAmount: Number(g.monthlyAmount || g.monthly_amount) || 0,
          startDate: g.startDate || g.start_date,
          endDate: g.endDate || g.end_date,
          createdDate: g.createdDate || g.created_at,
          completedCycles: g.completedCycles || 0,
          groupCode: g.groupCode || g.group_code || '',
          currentMonthDisplay: g.currentMonthDisplay || '',
        }));
        setGroups(mapped);
      }
    } catch (err) {
      console.error('Error fetching groups:', err);
    } finally {
      setLoadingGroups(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, []);

  useEffect(() => {
    if (!selectedGroup || currentStep !== 'setup') return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedGroup(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedGroup, currentStep]);

  const fetchCompletedAuctions = useCallback(async (groupId) => {
    if (!groupId) {
      setCompletedAuctions([]);
      return;
    }
    try {
      setLoadingCompletedAuctions(true);
      const res = await makeRequest(`/admin/groups/getCompletedAuctions?groupId=${groupId}`);
      const data = await safeJson(res);
      if (data.success && Array.isArray(data.data)) {
        setCompletedAuctions(data.data);
      } else {
        setCompletedAuctions([]);
      }
    } catch (err) {
      console.error('Error fetching completed auctions:', err);
      setCompletedAuctions([]);
    } finally {
      setLoadingCompletedAuctions(false);
    }
  }, []);

  // Chronologically sorted completed auctions with strictly 1-to-1 cycle assignment
  const sortedCompletedAuctions = useMemo(() => {
    if (!completedAuctions || completedAuctions.length === 0) return [];
    return [...completedAuctions].sort((a, b) => {
      const dateA = new Date(a.auction_date || a.collection_period || 0).getTime();
      const dateB = new Date(b.auction_date || b.collection_period || 0).getTime();
      return dateA - dateB;
    });
  }, [completedAuctions]);

  const getWinnerForCycle = useCallback((cycleNum) => {
    if (!sortedCompletedAuctions || sortedCompletedAuctions.length === 0) return null;

    const num = Number(cycleNum);
    if (!num || num < 1) return null;

    // Direct cycle_month match if explicitly given by backend
    const byExplicitCycle = sortedCompletedAuctions.find(ca => Number(ca.cycle_month) === num);
    if (byExplicitCycle) return byExplicitCycle;

    if (num > sortedCompletedAuctions.length) return null;

    // Sequential fallback for legacy rows without explicit cycle_month
    return sortedCompletedAuctions[num - 1] || null;
  }, [sortedCompletedAuctions]);

  const firstPendingMonth = useMemo(() => {
    const duration = Number(selectedGroup?.duration || 20);
    for (let c = 1; c <= duration; c++) {
      if (!getWinnerForCycle(c)) return c;
    }
    return duration;
  }, [selectedGroup?.duration, getWinnerForCycle]);

  const currentCycleWinner = useMemo(() => {
    return getWinnerForCycle(auctionCycleMonth);
  }, [getWinnerForCycle, auctionCycleMonth]);

  const targetCyclePeriod = useMemo(() => {
    const startDt = selectedGroup?.startDate ? new Date(selectedGroup.startDate) : new Date();
    const targetDate = !isNaN(startDt.getTime())
      ? new Date(startDt.getFullYear(), startDt.getMonth() + (Math.max(1, Number(auctionCycleMonth) || 1) - 1), 1)
      : new Date();
    const y = targetDate.getFullYear();
    const m = targetDate.getMonth();
    return {
      month: m, // 0-11
      year: y,
      periodStr: `${y}-${String(m + 1).padStart(2, '0')}`,
    };
  }, [selectedGroup?.startDate, auctionCycleMonth]);

  const handleSelectCycleMonth = (cycleNum) => {
    setAuctionCycleMonth(cycleNum);
    setIsOverridingCompletedMonth(false);
    setSelectedMembers([]);
    setSelectedWinnerId(null);
    setDirectWinnerMemberId('');
    setDirectWinnerName('');
    setDirectWinnerPhone('');
    setPageNotice({ text: '', type: 'error' });
  };

  // Load members and auction records for selected group
  const handleSelectGroup = async (group) => {
    setSelectedGroup(group);
    setLoadingMembers(true);
    setSelectedMembers([]);
    setIsOverridingCompletedMonth(false);
    setSetupMode('random');
    setAuctionType('random');
    setDrawMode('random');
    setSelectedWinnerId(null);
    setDeclinedParticipants(new Set());
    setDirectWinnerMemberId('');
    setDirectWinnerName('');
    setDirectWinnerPhone('');
    setDirectDatePicked(new Date().toISOString().split('T')[0]);
    const initialCycle = group?.completedCycles ? Number(group.completedCycles) + 1 : 1;
    setAuctionCycleMonth(initialCycle);
    const defaultAmt = group?.groupAmount ? String(group.groupAmount) : '';
    setPoolAmount(defaultAmt);
    setDirectAmountTaken(defaultAmt);

    fetchCompletedAuctions(group.id);

    try {
      const res = await makeRequest(`/admin/groups/getMembers?groupId=${group.id}`);
      const data = await safeJson(res);
      if (data.success) {
        setMembers(data.data || data.members || []);
      }
    } catch (err) {
      console.error('Error fetching members:', err);
    } finally {
      setLoadingMembers(false);
    }
  };

  // Determine whether a member is locked/ineligible for the currently selected cycle.
  // In Re-run Mode for a completed month, the previous winner of THAT exact cycle becomes eligible again.
  const isMemberIneligibleForCurrentCycle = useCallback((member) => {
    if (!member) return false;
    if (!member.hasWonAuction) return false;

    if (isOverridingCompletedMonth && currentCycleWinner) {
      const wonCycles = Array.isArray(member.wonCycleNumbers) ? member.wonCycleNumbers.map(Number) : [];
      const wonPeriods = Array.isArray(member.wonPeriods) ? member.wonPeriods : [];
      const isCurrentCycleWinner =
        (currentCycleWinner.winner_user_id && String(currentCycleWinner.winner_user_id) === String(member.userId)) ||
        (currentCycleWinner.winner_name && String(currentCycleWinner.winner_name).trim().toLowerCase() === String(member.name).trim().toLowerCase()) ||
        wonCycles.includes(Number(auctionCycleMonth)) ||
        wonPeriods.includes(targetCyclePeriod.periodStr);

      if (isCurrentCycleWinner) {
        // Only unlock if they haven't won OTHER unrelated cycles too
        const wonOtherCycles = wonCycles.filter(c => c !== Number(auctionCycleMonth));
        const wonOtherPeriods = wonPeriods.filter(p => p !== targetCyclePeriod.periodStr);
        if (wonOtherCycles.length === 0 && wonOtherPeriods.length === 0) {
          return false;
        }
      }
    }
    return true;
  }, [isOverridingCompletedMonth, currentCycleWinner, auctionCycleMonth, targetCyclePeriod.periodStr]);

  const toggleMemberSelection = (member) => {
    if (isMemberIneligibleForCurrentCycle(member)) {
      const amtStr = member.amountTaken ? ` (₹${Number(member.amountTaken).toLocaleString(language === 'ta' ? 'ta-IN' : 'en-IN')})` : '';
      showToast({
        title: t('Member Ineligible'),
        text: t('{name} has already received the auction prize{amount} and is NOT ELIGIBLE to participate in the auction.', { name: member.name, amount: amtStr }),
        type: 'error',
        duration: 4500
      });
      return;
    }
    setSelectedMembers(prev => {
      const isSelected = prev.find(m => m.userId === member.userId);
      if (isSelected && String(selectedWinnerId) === String(member.userId)) {
        setSelectedWinnerId(null);
      }
      return isSelected ? prev.filter(m => m.userId !== member.userId) : [...prev, member];
    });
  };

  const eligibleMembers = useMemo(() => {
    return members.filter(m => !isMemberIneligibleForCurrentCycle(m));
  }, [members, isMemberIneligibleForCurrentCycle]);

  const isLastSingleMember = eligibleMembers.length === 1;

  useEffect(() => {
    if (isLastSingleMember && selectedMembers.length === 0 && eligibleMembers[0]) {
      setSelectedMembers(eligibleMembers);
    }
  }, [isLastSingleMember, selectedMembers.length, eligibleMembers]);

  const toggleSelectAllMembers = () => {
    setSelectedMembers(prev => {
      if (prev.length === eligibleMembers.length) {
        setSelectedWinnerId(null);
        return [];
      }
      return [...eligibleMembers];
    });
  };

  // ──── START AUCTION SETUP (Live Random / Admin Privilege / Betting) ────
  const startAuctionSetup = () => {
    if (currentCycleWinner && !isOverridingCompletedMonth) {
      showToast({
        title: t('Cycle Already Completed'),
        text: t('Month {month} already has a recorded winner. Click "Re-run Month {month}" to override it.', { month: auctionCycleMonth }),
        type: 'warning'
      });
      return;
    }

    if (isLastSingleMember) {
      if (selectedMembers.length !== 1) {
        showToast({
          title: t('Selection Required'),
          text: t('Please select the remaining member to confirm default winner.'),
          type: 'warning'
        });
        return;
      }
      const defaultWinner = selectedMembers[0];
      setAuctionResult({
        type: auctionType || 'random',
        isDefaultWinner: true,
        winner: defaultWinner,
        amountTaken: parseFloat(poolAmount) || Number(selectedGroup?.groupAmount) || 0,
        dividend: 0,
        diceValue: null,
      });
      setShowResultModal(true);
      return;
    }

    if (selectedMembers.length < 2) {
      showToast({ title: t('Selection Required'), text: t('Please select at least 2 members for the auction.'), type: 'warning' });
      return;
    }

    if (auctionType === 'random' && drawMode === 'manual') {
      const winnerInSelection = selectedMembers.some(m => String(m.userId) === String(selectedWinnerId));
      if (!selectedWinnerId || !winnerInSelection) {
        showToast({
          title: t('Admin Privilege Winner Required'),
          text: t('Please choose a designated winner from the selected participants below, or switch back to Pure Random Draw.'),
          type: 'warning'
        });
        return;
      }
    }

    const initialParticipants = selectedMembers.map(m => ({ ...m, bid: 0, bidTime: null }));
    setParticipants(initialParticipants);
    setJoinedParticipants(new Set());
    setDeclinedParticipants(new Set());
    setShowDiceResult(false);
    setDiceValue(1);

    if (wsConnected) {
      AuctionWS.setupAuction(
        selectedGroup.id,
        auctionType,
        selectedMembers.map(m => String(m.userId)),
        {
          cycleMonth: auctionCycleMonth,
          collectionPeriod: targetCyclePeriod.periodStr,
          isRerun: isOverridingCompletedMonth,
          drawStrategy: auctionType === 'random' && drawMode === 'manual' ? 'privilege' : 'random',
          privilegedWinnerId: auctionType === 'random' && drawMode === 'manual' ? String(selectedWinnerId) : null,
        }
      );
    } else {
      showToast({
        title: t('Realtime Sync Disconnected'),
        text: t('Auction server socket is reconnecting. Please wait a moment and try again.'),
        type: 'warning'
      });
    }

    setCurrentStep('run');
  };

  // ──── DIRECT WINNER ENTRY (Without Live Auction) ────
  const handleSaveDirectWinner = async () => {
    if (!selectedGroup) return;
    if (currentCycleWinner && !isOverridingCompletedMonth) {
      showToast({
        title: t('Cycle Already Completed'),
        text: t('Month {month} already has a winner. Click "Re-run Month {month}" to update it.', { month: auctionCycleMonth }),
        type: 'warning'
      });
      return;
    }

    const chosenMember = members.find(m => String(m.userId) === String(directWinnerMemberId));
    const winnerName = chosenMember ? chosenMember.name : directWinnerName.trim();
    const amountNum = parseFloat(directAmountTaken);

    if (!winnerName) {
      showToast({ title: t('Winner Required'), text: t('Please select a member or enter the winner name.'), type: 'warning' });
      return;
    }
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      showToast({ title: t('Amount Required'), text: t('Please enter a valid prize amount taken.'), type: 'warning' });
      return;
    }
    if (chosenMember && isMemberIneligibleForCurrentCycle(chosenMember)) {
      showToast({
        title: t('Member Ineligible'),
        text: t('{name} has already won a prize in another cycle of this group.', { name: chosenMember.name }),
        type: 'error'
      });
      return;
    }

    setSavingDirectWinner(true);
    try {
      const payload = {
        groupId: selectedGroup.id,
        month: targetCyclePeriod.month,
        year: targetCyclePeriod.year,
        chitWinnerName: winnerName,
        chitWinnerMemberId: String(chosenMember ? chosenMember.userId : (directWinnerPhone.trim() || winnerName)),
        amountTaken: amountNum,
        datePicked: directDatePicked ? new Date(directDatePicked).toISOString() : new Date().toISOString(),
        winnerUserId: chosenMember ? chosenMember.userId : null,
        cycleMonth: auctionCycleMonth,
        isRerun: isOverridingCompletedMonth,
      };

      const res = await makeRequest('/admin/groups/saveAuctionWinner', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await safeJson(res);
      if (data.success) {
        try {
          await makeRequest('/admin/groups/notifyAuctionMembers', {
            method: 'POST',
            body: JSON.stringify({
              groupId: selectedGroup.id,
              winnerName,
              amountTaken: amountNum,
              auctionType: 'direct',
            }),
          });
        } catch (notifyErr) {
          console.warn('Notification failed (non-blocking):', notifyErr);
        }

        showToast({
          title: t('Winner Saved!'),
          text: t('{name} has been recorded for Month {month}.', { name: winnerName, month: auctionCycleMonth }),
          type: 'success',
          duration: 4000,
        });
        await fetchCompletedAuctions(selectedGroup.id);
        fetchGroups();
        resetAuction();
      } else {
        showToast({ title: t('Save Failed'), text: data.message || t('Could not save auction winner.'), type: 'error' });
      }
    } catch (err) {
      console.error('Error saving direct winner:', err);
      showToast({ title: t('Connection Error'), text: t('Could not reach server to save winner.'), type: 'error' });
    } finally {
      setSavingDirectWinner(false);
    }
  };

  // ──── BETTING: Start/Pause/Resume/End/Reset ────
  const handleStartBettingAuction = () => {
    const pAmt = parseFloat(poolAmount);
    if (Number.isNaN(pAmt) || pAmt <= 0) {
      showToast({ title: t('Invalid Pool Amount'), text: t('Please enter a valid pool amount before starting.'), type: 'error' });
      return;
    }
    const amt = parseFloat(initialAmount);
    if (!amt || amt <= 0) {
      showToast({ title: t('Invalid Bid Amount'), text: t('Please enter a valid initial bidding amount before starting.'), type: 'error' });
      return;
    }
    if (!selectedGroup?.id) {
      showToast({ title: t('No Group Selected'), text: t('No group selected.'), type: 'error' });
      return;
    }

    const allJoined = participants.length > 0 && participants.every(p => joinedParticipants.has(String(p.userId || p.id)));
    if (!allJoined) {
      showToast({ title: t('Waiting for Participants'), text: t('Please wait until all selected members have applied and joined the auction before starting.'), type: 'warning' });
      return;
    }

    if (isAuctionActive) return;

    if (wsConnected) {
      AuctionWS.startAuction(selectedGroup.id, amt, auctionDuration, participants.map(p => String(p.userId)));
    }
  };

  const handlePauseAuction = () => {
    if (selectedGroup?.id && wsConnected) AuctionWS.pauseAuction(selectedGroup.id);
  };

  const handleResumeAuction = () => {
    if (selectedGroup?.id && timeRemaining > 0 && wsConnected) {
      AuctionWS.resumeAuction(selectedGroup.id);
    }
  };

  const handleEndAuction = () => {
    if (!selectedGroup?.id) return;
    if (wsConnected) {
      AuctionWS.endAuction(selectedGroup.id);
    }

    const validBids = participants.filter(p => p.bid > 0);
    if (validBids.length === 0) {
      setIsAuctionActive(false);
      return;
    }

    const winner = validBids.reduce((prev, current) => prev.bid < current.bid ? prev : current);

    setAuctionResult({
      type: 'betting',
      winner,
      amountTaken: winner.bid,
      dividend: (parseFloat(poolAmount) / selectedGroup.duration) - winner.bid,
    });
    setShowResultModal(true);
    setIsAuctionActive(false);
  };

  const handleResetBettingAuction = () => {
    setPageNotice({ text: '', type: 'error' });
    if (selectedGroup?.id && wsConnected) {
      AuctionWS.resetAuction(selectedGroup.id);
    }
    setParticipants(prev => prev.map(p => ({ ...p, bid: 0, bidTime: null })));
    setIsAuctionActive(false);
    setAuctionStarted(false);
    setTimeRemaining(auctionDuration);
    setAuctionHistory([]);
    setActiveBidders([]);
    setInitialAmount('');
  };

  const getCurrentLowestBid = () => {
    const active = participants.filter(p => p.bid > 0);
    if (active.length === 0) return parseFloat(initialAmount) || (selectedGroup?.groupAmount / selectedGroup?.duration) || 0;
    return Math.min(...active.map(p => p.bid));
  };

  // ──── RANDOM: Roll Dice ────
  const rollDice = () => {
    if (isRolling) return;
    if (participants.length === 0) {
      showToast({ title: t('No Participants'), text: t('No participants available for the random draw.'), type: 'error' });
      return;
    }

    const amt = parseFloat(poolAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      showToast({ title: t('Invalid Pool Amount'), text: t('Please enter a valid pool prize amount for the draw.'), type: 'error' });
      return;
    }

    const allJoined = participants.length > 0 && participants.every(p => joinedParticipants.has(String(p.userId || p.id)));
    if (!allJoined) {
      showToast({ title: t('Waiting for Participants'), text: t('Please wait until all selected participants have applied and joined the draw.'), type: 'warning' });
      return;
    }

    const maxDiceValue = Math.min(participants.length, 6);
    let winner = null;
    let finalValue = 1;

    if (drawMode === 'manual') {
      if (!selectedWinnerId) {
        showToast({ title: t('Designated Winner Required'), text: t('Please select a participant from the list below as designated winner before starting.'), type: 'warning' });
        return;
      }
      const winnerIdx = participants.findIndex(p => String(p.userId || p.id) === String(selectedWinnerId));
      if (winnerIdx === -1) {
        showToast({ title: t('Participant Not Found'), text: t('Selected participant not found in list.'), type: 'error' });
        return;
      }
      winner = participants[winnerIdx];
      finalValue = (winnerIdx % maxDiceValue) + 1;
    } else {
      finalValue = Math.floor(Math.random() * maxDiceValue) + 1;
      winner = participants[finalValue - 1] || participants[0];
    }

    const ROLL_DURATION_MS = 30000;
    const ROLL_DURATION_SEC = 30;

    if (selectedGroup?.id && wsConnected) {
      AuctionWS.rollDice(selectedGroup.id, ROLL_DURATION_MS, finalValue, winner, parseFloat(poolAmount));
    }

    setIsRolling(true);
    setShowDiceResult(false);
    setRollTimer(ROLL_DURATION_SEC);

    const countdownInterval = setInterval(() => {
      setRollTimer(prev => {
        if (prev <= 1) {
          clearInterval(countdownInterval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const faceInterval = setInterval(() => {
      setDiceValue(Math.floor(Math.random() * maxDiceValue) + 1);
    }, 150);

    setTimeout(() => {
      clearInterval(faceInterval);
      clearInterval(countdownInterval);
      setRollTimer(0);
      setDiceValue(finalValue);
      setShowDiceResult(true);

      setTimeout(() => {
        setIsRolling(false);
        setAuctionResult({
          type: 'random',
          winner,
          amountTaken: parseFloat(poolAmount),
          dividend: 0,
          diceValue: finalValue,
        });
        setShowResultModal(true);
      }, 1000);
    }, ROLL_DURATION_MS);
  };

  // ──── Save Winner ────
  const saveWinner = async () => {
    if (!auctionResult) return;

    if (isMemberIneligibleForCurrentCycle(auctionResult.winner)) {
      showToast({
        title: t('Cannot Save Winner'),
        text: t('{name} has already taken or won an auction prize in another cycle of this group.', { name: auctionResult.winner.name }),
        type: 'error'
      });
      return;
    }

    setSavingWinner(true);
    try {
      const payload = {
        groupId: selectedGroup.id,
        month: targetCyclePeriod.month, // 0-11 for backend
        year: targetCyclePeriod.year,
        chitWinnerName: auctionResult.winner.name,
        chitWinnerMemberId: String(auctionResult.winner.userId || auctionResult.winner.id || ''),
        amountTaken: auctionResult.amountTaken,
        datePicked: new Date().toISOString(),
        winnerUserId: auctionResult.winner.userId || auctionResult.winner.id,
        cycleMonth: auctionCycleMonth,
        isRerun: isOverridingCompletedMonth,
      };

      const res = await makeRequest('/admin/groups/saveAuctionWinner', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await safeJson(res);
      if (data.success) {
        try {
          await makeRequest('/admin/groups/notifyAuctionMembers', {
            method: 'POST',
            body: JSON.stringify({
              groupId: selectedGroup.id,
              winnerName: auctionResult.winner.name,
              amountTaken: auctionResult.amountTaken,
              auctionType: auctionResult.type,
            }),
          });
        } catch (smsErr) {
          console.warn('SMS notification failed (non-blocking):', smsErr);
        }

        showToast({
          title: t('Auction Completed!'),
          text: t('{name} successfully registered as winner!', { name: auctionResult.winner.name }),
          type: 'success',
          duration: 4000
        });
        setSuccessMessage(t('{name} successfully registered as winner!', { name: auctionResult.winner.name }));
        if (selectedGroup?.id) {
          fetchCompletedAuctions(selectedGroup.id);
        }
        setTimeout(() => {
          setSuccessMessage('');
          setShowResultModal(false);
          resetAuction();
          fetchGroups();
        }, 2000);
      } else {
        showToast({
          title: t('Save Failed'),
          text: data.message || t('Failed to save winner'),
          type: 'error'
        });
      }
    } catch (err) {
      console.error('Error saving auction winner:', err);
      showToast({
        title: t('Connection Error'),
        text: t('Connection failed. Could not save winner details.'),
        type: 'error'
      });
    } finally {
      setSavingWinner(false);
    }
  };

  const resetAuction = () => {
    if (selectedGroup?.id && wsConnected) {
      AuctionWS.resetAuction(selectedGroup.id);
    }
    setCurrentStep('setup');
    setSelectedGroup(null);
    setMembers([]);
    setSelectedMembers([]);
    setParticipants([]);
    setAuctionResult(null);
    setIsAuctionActive(false);
    setAuctionStarted(false);
    setAuctionHistory([]);
    setActiveBidders([]);
    setInitialAmount('');
    setTimeRemaining(300);
    setJoinedParticipants(new Set());
    setDeclinedParticipants(new Set());
    setShowDiceResult(false);
    setDiceValue(1);
    setIsRolling(false);
    setPoolAmount('');
    setDrawMode('random');
    setSelectedWinnerId(null);
    setSetupMode('random');
    setIsOverridingCompletedMonth(false);
    setDirectWinnerMemberId('');
    setDirectWinnerName('');
    setDirectWinnerPhone('');
    setDirectAmountTaken('');
  };

  const counts = useMemo(() => ({
    active: groups.filter(g => String(g.status || '').toLowerCase() !== 'completed').length,
    completed: groups.filter(g => String(g.status || '').toLowerCase() === 'completed').length,
  }), [groups]);

  const filteredGroups = useMemo(() => {
    let list = groups;
    if (activeTab === 'active') {
      list = groups.filter(g => String(g.status || '').toLowerCase() !== 'completed');
    } else if (activeTab === 'completed') {
      list = groups.filter(g => String(g.status || '').toLowerCase() === 'completed');
    }

    if (groupSearchQuery.trim()) {
      const q = groupSearchQuery.toLowerCase();
      list = list.filter(g =>
        g.name.toLowerCase().includes(q) ||
        String(g.id).includes(q) ||
        String(g.groupCode || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [groups, activeTab, groupSearchQuery]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return !q ? members : members.filter(m => (m.name || '').toLowerCase().includes(q) || (m.phone || '').includes(q));
  }, [members, searchQuery]);

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="rn-page">
      {/* ── Page Header & Action Bar Container (Shown only on setup overview screen) ── */}
      {currentStep === 'setup' && (
        <div className="reports-header-container">
          <div className="reports-toolbar-row">
            {/* Tab Bar (Active vs. Completed) */}
            <div className="reports-tabs-wrapper">
              {[
                { key: 'active', label: t('Active ({count})', { count: counts.active }) },
                { key: 'completed', label: t('Completed ({count})', { count: counts.completed }) },
              ].map(tab => (
                <button
                  key={tab.key}
                  className={`reports-tab-btn ${activeTab === tab.key ? 'active' : ''}`}
                  onClick={() => {
                    setActiveTab(tab.key);
                    setGroupSearchQuery('');
                    setSelectedGroup(null);
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Search, Action Buttons */}
            <div className="reports-filters-wrapper">
              <div className={`auc-ws-badge ${wsConnected ? 'connected' : 'disconnected'}`}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: wsConnected ? '#10B981' : '#EF4444', display: 'inline-block' }} />
                <span>{wsConnected ? t('Live') : t('Offline')}</span>
              </div>

              <div className="reports-search-container">
                <RiSearchLine className="reports-search-icon" size={16} />
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder={t('Search groups...')}
                  value={groupSearchQuery}
                  onChange={(e) => setGroupSearchQuery(e.target.value)}
                />
                {groupSearchQuery && (
                  <button
                    className="reports-search-clear"
                    onClick={() => setGroupSearchQuery('')}
                  >
                    <RiCloseLine size={14} />
                  </button>
                )}
              </div>

              <button
                className="reports-refresh-btn"
                onClick={fetchGroups}
                disabled={loadingGroups}
              >
                <RiRefreshLine size={16} className={loadingGroups ? 'spin-anim' : ''} />
                <span>{t('Refresh')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Fixed Floating Top-Right Toast Notification Card ── */}
      {pageNotice.text && (
        <div className="auc-toast-container">
          <div className={`auc-toast toast-${pageNotice.type || 'error'}`}>
            <div className="auc-toast-icon-box">
              {pageNotice.type === 'success' ? (
                <RiCheckLine size={20} />
              ) : (
                <RiAlertLine size={20} />
              )}
            </div>
            <div className="auc-toast-content">
              <h5 className="auc-toast-title">
                {pageNotice.title || (pageNotice.type === 'success' ? t('Success') : pageNotice.type === 'warning' ? t('Attention') : t('Notice'))}
              </h5>
              <p className="auc-toast-desc">{pageNotice.text}</p>
            </div>
            <button
              type="button"
              className="auc-toast-close"
              onClick={hideToast}
              aria-label={t('Close notification')}
            >
              <RiCloseLine size={16} />
            </button>
            <div className="auc-toast-progress" />
          </div>
        </div>
      )}

      {currentStep === 'setup' ? (
        /* ════════════════════════════════════════════
           GROUPS CARD GRID
           ════════════════════════════════════════════ */
        <div style={{ marginTop: 14 }}>
          {loadingGroups ? (
            <div className="rn-list">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="gc-card skeleton-pulse" style={{ pointerEvents: 'none', height: 240 }}>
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
                      <div style={{ height: 6, background: '#e2e8f0', borderRadius: 3 }} />
                    </div>
                    <div className="gc-footer" style={{ borderTop: '1px solid #f1f5f9', paddingTop: 14, display: 'flex', justifyContent: 'space-between' }}>
                      <div style={{ width: '35%', height: 12, background: '#e2e8f0', borderRadius: 4 }} />
                      <div style={{ width: '35%', height: 12, background: '#e2e8f0', borderRadius: 4 }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="rn-empty">
              <RiGroupLine size={48} color="#94a3b8" style={{ marginBottom: 16 }} />
              <h3 style={{ color: '#030712', fontWeight: 700 }}>
                {activeTab === 'completed' ? t('No completed groups found') : t('No active groups found')}
              </h3>
            </div>
          ) : (
            <div className="rn-list">
              {filteredGroups.map(g => {
                const color = scOf(g.status);
                const totalCycles = Number(g.duration) || 20;
                const completed = Number(g.completedCycles) || 0;
                const remainingCycles = Math.max(0, totalCycles - completed);
                const pct = Math.min(100, Math.round((completed / totalCycles) * 100));
                const poolValue = Number(g.groupAmount) || 0;
                const monthlyAmount = g.monthlyAmount || (totalCycles > 0 ? Math.round(poolValue / totalCycles) : 0);

                return (
                  <div
                    key={g.id}
                    className={`gc-card mg-enhanced-card ${selectedGroup?.id === g.id ? 'selected-card-glow' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (activeTab === 'completed') {
                        showToast({
                          title: t('Group Completed'),
                          text: t('This group has completed all monthly cycles. You cannot run new auctions for it.'),
                          type: 'warning'
                        });
                        return;
                      }
                      handleSelectGroup(g);
                    }}
                    style={{ cursor: activeTab === 'completed' ? 'not-allowed' : 'pointer' }}
                  >
                    <div className="gc-header">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="mg-header-title-row">
                          <h3 className="gc-name" style={{ margin: 0 }}>{g.name}</h3>
                          <span className="mg-days-pill">
                            {t('Next Chit: {days} Days', { days: calculateDaysToNextChit(g) })}
                          </span>
                        </div>
                        <div className="mg-header-badges-row">
                          <span className="gc-badge mg-status-pill" style={{ background: color }}>
                            <StatusIcon status={g.status} size={11} color="#ffffff" />
                            <span>{t(g.status.toUpperCase())}</span>
                          </span>
                          <span className="mg-month-pill">
                            <RiCalendarLine size={11} />
                            <span>{g.currentMonthDisplay || (g.duration ? t('1st Month of {duration}', { duration: g.duration }) : t('1st Month'))}</span>
                          </span>
                        </div>
                      </div>
                      <button className="gc-arrow-btn" title={t('Configure Auction')}>
                        <RiChevronRightLine size={24} color="#9CA3AF" />
                      </button>
                    </div>

                    <div className="gc-content">
                      {/* Financial & Membership Stats Matrix */}
                      <div className="mg-card-metrics-grid">
                        <div className="mg-metric-item">
                          <span className="mg-metric-lbl">
                            <RiGroupLine size={13} color="#64748b" /> {t('Enrolled Members')}
                          </span>
                          <strong className="mg-metric-val">{t('{current} / {total} Enrolled', { current: g.currentMembers || 0, total: g.totalMembers })}</strong>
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
                          <div
                            className="gc-bar-fill"
                            style={{ width: `${pct}%`, background: color }}
                          />
                        </div>
                      </div>

                      {/* Dates Footer */}
                      <div className="gc-footer" style={{ paddingTop: 12 }}>
                        <span className="gc-date" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <RiCalendarLine size={13} color="#64748b" />
                          {t('Start: {date}', { date: formatDate(g.startDate) })}
                        </span>
                        <span className="gc-date" style={{ textAlign: 'right', display: 'inline-flex', alignItems: 'center', gap: 5, justifyContent: 'flex-end' }}>
                          {t('End: {date}', { date: formatDate(g.endDate) })}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ════════════════════════════════════════════
           RUNNING SIMULATION SCREENS
           ════════════════════════════════════════════ */
        <div className="auc-run-container" style={{ marginTop: 14 }}>
          <div className="auc-run-header-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                  <h4 style={{ margin: 0 }}>{selectedGroup?.name || t('Group')}</h4>
                  {selectedGroup?.groupCode && (
                    <span className="mg-code-chip">{selectedGroup.groupCode}</span>
                  )}
                  <span className="gc-badge" style={{ background: '#2E7D32', color: '#ffffff', fontSize: '11px', padding: '2px 8px', borderRadius: '4px', textTransform: 'uppercase' }}>
                    {t('Live Session')}
                  </span>
                </div>
                <p>
                  {t('Pool Amount:')}{' '}
                  <strong style={{ color: '#0B140E', fontSize: '14.5px' }}>
                    {formatCurrency(parseFloat(poolAmount) || selectedGroup?.groupAmount || 0)}
                  </strong>
                  {' · '}{t('Installment:')}{' '}
                  <strong style={{ color: '#1B3322' }}>
                    {formatCurrency((selectedGroup?.groupAmount || 0) / (selectedGroup?.duration || 20))}{t('/mo')}
                  </strong>
                  {' · '}{t('Total Members:')}{' '}
                  <strong>{participants.length}</strong>
                </p>
              </div>
              <button 
                className="auc-btn-cancel" 
                onClick={resetAuction}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: '1px solid #DCE3DC',
                  background: '#ffffff',
                  color: '#D32F2F',
                  fontWeight: 700,
                  fontSize: '13px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                }}
              >
                {t('Exit Auction')}
              </button>
            </div>
          </div>

          {auctionType === 'betting' ? (
            <BettingAuction
              selectedGroup={selectedGroup}
              participants={participants}
              joinedParticipants={joinedParticipants}
              wsConnected={wsConnected}
              activeBidders={activeBidders}
              auctionHistory={auctionHistory}
              auctionStarted={auctionStarted}
              isAuctionActive={isAuctionActive}
              poolAmount={poolAmount}
              setPoolAmount={setPoolAmount}
              initialAmount={initialAmount}
              setInitialAmount={setInitialAmount}
              auctionDuration={auctionDuration}
              setAuctionDuration={setAuctionDuration}
              timeRemaining={timeRemaining}
              setTimeRemaining={setTimeRemaining}
              handleStartBettingAuction={handleStartBettingAuction}
              handlePauseAuction={handlePauseAuction}
              handleResumeAuction={handleResumeAuction}
              handleResetBettingAuction={handleResetBettingAuction}
              handleEndAuction={handleEndAuction}
              getCurrentLowestBid={getCurrentLowestBid}
              resetAuction={resetAuction}
              formatTime={formatTime}
              formatCurrency={formatCurrency}
              errorMessage={pageNotice.text}
            />
          ) : (
            <RandomAuction
              selectedGroup={selectedGroup}
              participants={participants}
              joinedParticipants={joinedParticipants}
              declinedParticipants={declinedParticipants}
              isRolling={isRolling}
              diceValue={diceValue}
              rollTimer={rollTimer}
              showDiceResult={showDiceResult}
              rollDice={rollDice}
              poolAmount={poolAmount}
              setPoolAmount={setPoolAmount}
              drawMode={drawMode}
              setDrawMode={setDrawMode}
              selectedWinnerId={selectedWinnerId}
              setSelectedWinnerId={setSelectedWinnerId}
            />
          )}
        </div>
      )}

      {/* ── Slide Drawer for Auction Setup Configuration ── */}
      {selectedGroup && currentStep === 'setup' && (
        <div className="mg2-panel-overlay" onClick={() => setSelectedGroup(null)}>
          <div className="auc-drawer-panel" onClick={e => e.stopPropagation()}>

            {/* Sticky Drawer Header */}
            <div className="auc-drawer-header">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="auc-drawer-title-row">
                  <h3 className="auc-drawer-title">{selectedGroup.name}</h3>
                  {selectedGroup.groupCode && (
                    <span className="auc-drawer-code-chip">{selectedGroup.groupCode}</span>
                  )}
                  {isOverridingCompletedMonth && (
                    <span className="auc-drawer-rerun-pill">
                      {t('Re-run Mode')}
                    </span>
                  )}
                </div>
                <div className="auc-drawer-meta-row">
                  <span className="auc-drawer-meta-chip">
                    {t('Pool')} <strong>{formatCurrency(selectedGroup.groupAmount)}</strong>
                  </span>
                  <span className="auc-drawer-meta-chip">
                    {t('Cycle')} <strong>{auctionCycleMonth}/{selectedGroup.duration || 20}</strong>
                  </span>
                  <span className="auc-drawer-meta-chip">
                    {t('Eligible')} <strong>{eligibleMembers.length}</strong>
                  </span>
                </div>
              </div>
              <button type="button" className="auc-drawer-close" onClick={() => setSelectedGroup(null)} aria-label={t('Close drawer')} title={t('Close (Esc)')}>
                <RiCloseLine size={18} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="auc-drawer-body">
              {/* Month Cycle Timeline */}
              <div className="auc-cycle-box">
                <div className="auc-cycle-top">
                  <span className="auc-cycle-label">
                    <RiCalendarLine size={13} />
                    {t('Cycle Timeline • Month {month} of {total}', { month: auctionCycleMonth, total: selectedGroup.duration || 20 })}
                  </span>
                  <span className="auc-cycle-progress-pill">
                    <RiTrophyLine size={11} />
                    {t('{done} / {total} Completed', { done: completedAuctions.length, total: selectedGroup.duration || 20 })}
                  </span>
                </div>
                <div className="auc-cycle-scroll">
                  {Array.from({ length: Number(selectedGroup.duration || 20) }, (_, i) => i + 1).map(cycleNum => {
                    const isSelected = auctionCycleMonth === cycleNum;
                    const cycleWinner = getWinnerForCycle(cycleNum);
                    const isDone = Boolean(cycleWinner);
                    return (
                      <button
                        key={cycleNum}
                        type="button"
                        onClick={() => handleSelectCycleMonth(cycleNum)}
                        className={`auc-cycle-pill ${isSelected ? 'active' : isDone ? 'done' : ''}`}
                      >
                        <span>{t('Month {month}', { month: cycleNum })}</span>
                        {isDone && (
                          <RiCheckLine
                            size={12}
                            color={isSelected ? '#ffffff' : '#15803d'}
                            strokeWidth={2.75}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ═══ VIEW 1: MONTH AUCTION ALREADY COMPLETED ═══ */}
              {currentCycleWinner && !isOverridingCompletedMonth ? (
                <div className="auc-completed-card">
                  <div className="auc-completed-top">
                    <span className="auc-completed-badge">
                      <span className="auc-status-dot" />
                      {t('Completed • Month {month}', { month: auctionCycleMonth })}
                    </span>
                    <span className="auc-completed-tag">{t('Winner Registered')}</span>
                  </div>

                  <div className="auc-completed-winner-row">
                    <AuctionMemberAvatar
                      name={currentCycleWinner.winner_name}
                      imageUrl={currentCycleWinner.winner_avatar || currentCycleWinner.profile_image}
                      size={46}
                      variant="winner"
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h4 className="auc-completed-winner-name">
                        {currentCycleWinner.winner_name}
                      </h4>
                      <p className="auc-completed-winner-phone">
                        <RiPhoneLine size={12.5} />
                        <span>{currentCycleWinner.winner_member_phone || t('Registered Subscriber')}</span>
                      </p>
                    </div>
                  </div>

                  <div className="auc-completed-metrics">
                    <div className="auc-completed-metric">
                      <span>{t('Prize Taken')}</span>
                      <strong className="tabular">{formatCurrency(currentCycleWinner.amount_taken || 0)}</strong>
                    </div>
                    <div className="auc-completed-metric">
                      <span>{t('Auction Date')}</span>
                      <strong className="tabular">
                        {currentCycleWinner.auction_date ? formatDate(currentCycleWinner.auction_date) : t('Completed')}
                      </strong>
                    </div>
                  </div>

                  <div className="auc-completed-note">
                    {t('Month {month} prize was awarded to {winner}. Use Re-run Month {month} below to re-invite members or enter a replacement winner.', {
                      month: auctionCycleMonth,
                      winner: currentCycleWinner.winner_name
                    })}
                  </div>
                </div>
              ) : (
                /* ═══ VIEW 2: CONFIGURE AUCTION MODE & PARTICIPANTS ═══ */
                <>
                  {isOverridingCompletedMonth && currentCycleWinner && (
                    <div className="auc-rerun-banner">
                      <div className="auc-rerun-banner-text">
                        {t('Re-run Active (Month {month}): Replacing {winner}. Previous cycle winner is unlocked for participation & fresh approval requests will be sent.', {
                          month: auctionCycleMonth,
                          winner: currentCycleWinner.winner_name
                        })}
                      </div>
                      <button
                        type="button"
                        className="auc-rerun-cancel-btn"
                        onClick={() => setIsOverridingCompletedMonth(false)}
                      >
                        {t('Cancel Re-run')}
                      </button>
                    </div>
                  )}

                  {/* 3-Mode Segmented Selector: Random Draw | Betting Auction | Enter Winner */}
                  <div>
                    <span className="auc-drawer-section-lbl">{t('Auction Execution Mode')}</span>
                    <div className="auc-drawer-mode-tabs">
                      <button
                        type="button"
                        className={`auc-drawer-mode-btn ${setupMode === 'random' ? 'active' : ''}`}
                        onClick={() => {
                          setSetupMode('random');
                          setAuctionType('random');
                        }}
                      >
                        <RiDiceLine size={15} />
                        {t('Random Draw')}
                      </button>
                      <button
                        type="button"
                        className={`auc-drawer-mode-btn ${setupMode === 'betting' ? 'active' : ''}`}
                        onClick={() => {
                          setSetupMode('betting');
                          setAuctionType('betting');
                          setDrawMode('random');
                          setSelectedWinnerId(null);
                        }}
                      >
                        <RiGavelLine size={15} />
                        {t('Betting Auction')}
                      </button>
                      <button
                        type="button"
                        className={`auc-drawer-mode-btn ${setupMode === 'direct' ? 'active' : ''}`}
                        onClick={() => {
                          setSetupMode('direct');
                          if (!directAmountTaken && selectedGroup?.groupAmount) {
                            setDirectAmountTaken(String(selectedGroup.groupAmount));
                          }
                        }}
                      >
                        <RiEditLine size={15} />
                        {t('Enter Winner')}
                      </button>
                    </div>
                  </div>

                  {/* Random Draw Strategy: Pure Random vs Secret Admin Privilege */}
                  {setupMode === 'random' && (
                    <div className="auc-privilege-box">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span className="auc-drawer-section-lbl" style={{ marginBottom: 0 }}>
                          {t('Random Draw Winner Rule')}
                        </span>
                        {drawMode === 'manual' && (
                          <span className="auc-admin-only-chip">
                            <RiLockLine size={11} />
                            {t('Admin Only')}
                          </span>
                        )}
                      </div>
                      <div className="auc-strategy-tabs">
                        <button
                          type="button"
                          className={`auc-strategy-btn ${drawMode === 'random' ? 'active' : ''}`}
                          onClick={() => {
                            setDrawMode('random');
                            setSelectedWinnerId(null);
                          }}
                        >
                          <RiDiceLine size={14} />
                          {t('Pure Random Winner')}
                        </button>
                        <button
                          type="button"
                          className={`auc-strategy-btn privilege ${drawMode === 'manual' ? 'active' : ''}`}
                          onClick={() => setDrawMode('manual')}
                        >
                          <RiCrownLine size={14} />
                          {t('Admin Privilege')}
                        </button>
                      </div>
                      {drawMode === 'manual' ? (
                        <div className="auc-priv-notice secret">
                          <RiLockLine size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                          <span>
                            {t('Confidential Privilege: Select your designated winner using Set Winner on any eligible member below before starting. Users only receive a normal auction invitation & 30s dice roll — the result is revealed strictly after the roll finishes.')}
                          </span>
                        </div>
                      ) : (
                        <div className="auc-priv-notice normal">
                          <RiInfoLine size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                          <span>
                            {t('Normal live draw: invited members approve on Mobile/Web, dice rolls for 30s, and the server selects a random participant.')}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Conditional Body: Direct Winner Form vs Participant Picker */}
                  {setupMode === 'direct' ? (
                    <div className="auc-direct-form-card">
                      <div className="auc-direct-field">
                        <label>{t('Select Eligible Group Member *')}</label>
                        <select
                          className="auc-direct-input"
                          value={directWinnerMemberId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDirectWinnerMemberId(val);
                            const found = members.find(m => String(m.userId) === String(val));
                            if (found) {
                              setDirectWinnerName(found.name || '');
                              setDirectWinnerPhone(found.phone || '');
                            }
                          }}
                        >
                          <option value="">{t('-- Choose an eligible member --')}</option>
                          {eligibleMembers.map(m => (
                            <option key={m.userId} value={m.userId}>
                              {m.name} ({m.phone || t('No phone')})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="auc-direct-field">
                        <label>{t('Winner Display Name *')}</label>
                        <input
                          type="text"
                          className="auc-direct-input"
                          placeholder={t('Auto-filled or enter winner name')}
                          value={directWinnerName}
                          onChange={(e) => setDirectWinnerName(e.target.value)}
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div className="auc-direct-field">
                          <label>{t('Prize Amount Taken (₹) *')}</label>
                          <input
                            type="number"
                            className="auc-direct-input"
                            placeholder={t('e.g. 50000')}
                            value={directAmountTaken}
                            onChange={(e) => setDirectAmountTaken(e.target.value)}
                          />
                        </div>
                        <div className="auc-direct-field">
                          <label>{t('Auction Date')}</label>
                          <input
                            type="date"
                            className="auc-direct-input"
                            value={directDatePicked}
                            onChange={(e) => setDirectDatePicked(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="auc-priv-notice normal">
                        <RiInfoLine size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                        <span>
                          {t('Direct entry skips live bidding/dice roll and immediately registers the Month {month} winner across Web & Mobile passbooks.', { month: auctionCycleMonth })}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Member Selection Search */}
                      <div className="mg2-picker-search-container" style={{ margin: 0 }}>
                        <RiSearchLine className="mg2-picker-search-icon" size={16} />
                        <input
                          type="text"
                          className="mg2-picker-search-input"
                          placeholder={t('Search group members...')}
                          value={searchQuery}
                          onChange={e => setSearchQuery(e.target.value)}
                        />
                        {searchQuery && (
                          <button type="button" className="mg2-picker-search-clear" onClick={() => setSearchQuery('')}>
                            <RiCloseLine size={14} />
                          </button>
                        )}
                      </div>

                      {/* Select All Row */}
                      <div className="mg2-picker-select-all-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: 0 }}>
                        {(() => {
                          const allSelected = eligibleMembers.length > 0 && eligibleMembers.every(em => selectedMembers.some(sm => sm.userId === em.userId));
                          const ineligibleCount = members.filter(m => isMemberIneligibleForCurrentCycle(m)).length;
                          return (
                            <>
                              <button type="button" className="mg2-picker-select-all-btn" onClick={toggleSelectAllMembers}>
                                <RiUserCheckLine size={14} />
                                {allSelected
                                  ? t('Deselect All')
                                  : (isLastSingleMember ? t('Select Default Winner') : t('Select All Eligible ({count})', { count: eligibleMembers.length }))}
                              </button>
                              {ineligibleCount > 0 && (
                                <span style={{ fontSize: 12, fontWeight: 600, color: '#dc2626' }}>
                                  {t('{count} prize claimed (ineligible)', { count: ineligibleCount })}
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </div>

                      {isLastSingleMember && (
                        <div className="auc-default-winner-banner">
                          <div className="auc-default-winner-icon">
                            <RiCrownLine size={16} />
                          </div>
                          <div style={{ flex: 1 }}>
                            <div className="auc-default-winner-title">
                              {t('Final Cycle (Month {month}) • Default Winner', { month: auctionCycleMonth })}
                            </div>
                            <div className="auc-default-winner-sub">
                              {t('Only 1 eligible member remains ({name}). Confirm directly as default winner.', { name: eligibleMembers[0]?.name || '' })}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Members Picker Checklist */}
                      <div className="auc-drawer-list-scroll">
                        {loadingMembers ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 12px' }}>
                            {Array.from({ length: 5 }).map((_, i) => (
                              <div key={i} className="skeleton-pulse" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 4px' }}>
                                <div style={{ width: 18, height: 18, borderRadius: 4, background: '#e2e8f0' }} />
                                <div style={{ width: 34, height: 34, borderRadius: '50%', background: '#e2e8f0' }} />
                                <div style={{ flex: 1 }}>
                                  <div style={{ width: '55%', height: 13, background: '#e2e8f0', borderRadius: 4, marginBottom: 5 }} />
                                  <div style={{ width: '35%', height: 10, background: '#e2e8f0', borderRadius: 4 }} />
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : filteredMembers.length === 0 ? (
                          <div style={{ textAlign: 'center', padding: '36px 12px', color: '#94a3b8', fontSize: 13 }}>
                            {t('No members match search query.')}
                          </div>
                        ) : (
                          filteredMembers.map(m => {
                            const isSelected = selectedMembers.some(sm => sm.userId === m.userId);
                            const isIneligible = isMemberIneligibleForCurrentCycle(m);
                            const isPrivWinner = setupMode === 'random' && drawMode === 'manual' && String(selectedWinnerId) === String(m.userId);
                            const avatarVariant = isIneligible ? 'ineligible' : isPrivWinner ? 'winner' : 'default';
                            return (
                              <div
                                key={m.userId}
                                className={`auc-drawer-member-row ${isIneligible ? 'ineligible' : isPrivWinner ? 'privileged' : isSelected ? 'selected' : ''}`}
                                onClick={() => toggleMemberSelection(m)}
                              >
                                <div className={`auc-drawer-checkbox ${isIneligible ? 'ineligible' : isSelected ? 'checked' : ''}`}>
                                  {isIneligible ? (
                                    <RiCloseLine size={12} color="#991b1b" />
                                  ) : isSelected ? (
                                    <RiCheckLine size={12} color="#ffffff" />
                                  ) : null}
                                </div>
                                <AuctionMemberAvatar
                                  name={m.name}
                                  imageUrl={m.profile_image || m.avatar}
                                  size={34}
                                  variant={avatarVariant}
                                />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <p className={`auc-drawer-mem-name ${isIneligible ? 'ineligible' : ''}`}>
                                      {m.name}
                                    </p>
                                    {isIneligible && (
                                      <span className="auc-ineligible-tag">
                                        {t('Not Eligible')}
                                      </span>
                                    )}
                                  </div>
                                  <p className="auc-drawer-mem-phone">
                                    <span>{m.phone || t('No phone')}</span>
                                    {isIneligible && (
                                      <span className="auc-ineligible-prize">
                                        • {t('Prize Taken:')} {m.amountTaken ? `₹${Number(m.amountTaken).toLocaleString(language === 'ta' ? 'ta-IN' : 'en-IN')}` : t('Claimed')}
                                      </span>
                                    )}
                                  </p>
                                </div>

                                {/* Admin Privilege Pre-Selection Button (Secret before start) */}
                                {setupMode === 'random' && drawMode === 'manual' && !isIneligible && !isLastSingleMember && (
                                  <button
                                    type="button"
                                    className={`auc-set-priv-btn ${isPrivWinner ? 'active' : ''}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (!isSelected) {
                                        setSelectedMembers(prev => [...prev, m]);
                                      }
                                      setSelectedWinnerId(isPrivWinner ? null : m.userId);
                                    }}
                                  >
                                    <RiCrownLine size={11} />
                                    {isPrivWinner ? t('Privileged') : t('Set Winner')}
                                  </button>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            {/* Sticky Drawer Footer */}
            <div className="auc-drawer-footer">
              {currentCycleWinner && !isOverridingCompletedMonth ? (
                <>
                  <button
                    type="button"
                    className="auc-drawer-rerun-cta"
                    onClick={() => setIsOverridingCompletedMonth(true)}
                  >
                    <RiResetLine size={15} />
                    <span>{t('Re-run Month {month}', { month: auctionCycleMonth })}</span>
                  </button>
                  {firstPendingMonth && firstPendingMonth !== auctionCycleMonth && (
                    <button
                      type="button"
                      className="auc-drawer-cta-btn"
                      onClick={() => handleSelectCycleMonth(firstPendingMonth)}
                    >
                      <span>{t('Next: Month {month}', { month: firstPendingMonth })}</span>
                      <RiArrowRightLine size={15} />
                    </button>
                  )}
                </>
              ) : setupMode === 'direct' ? (
                <>
                  <div className="auc-drawer-footer-summary">
                    {directWinnerName
                      ? t('Ready to save {name} for Month {month}', { name: directWinnerName, month: auctionCycleMonth })
                      : t('Select a member & amount for Month {month}', { month: auctionCycleMonth })}
                  </div>
                  <button
                    type="button"
                    className="auc-drawer-cta-btn"
                    disabled={savingDirectWinner || !directWinnerName.trim() || !directAmountTaken}
                    onClick={handleSaveDirectWinner}
                  >
                    {savingDirectWinner ? (
                      <RiLoader4Line size={16} className="spin-anim" />
                    ) : (
                      <>
                        <span>{t('Save Month {month} Winner', { month: auctionCycleMonth })}</span>
                        <RiCheckLine size={16} />
                      </>
                    )}
                  </button>
                </>
              ) : (
                <>
                  <div className="auc-drawer-footer-summary">
                    {isLastSingleMember ? (
                      <span style={{ color: '#0f172a', fontWeight: 700 }}>
                        {t('1 remaining member ({name}) ready', { name: eligibleMembers[0]?.name || '' })}
                      </span>
                    ) : (
                      <>
                        {t('{selected} of {eligible} eligible selected', { selected: selectedMembers.length, eligible: eligibleMembers.length })}
                        {setupMode === 'random' && drawMode === 'manual' && selectedWinnerId && (
                          <div className="auc-drawer-priv-note">
                            <RiLockLine size={11} /> {t('Privilege winner locked (hidden from users)')}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    className="auc-drawer-cta-btn"
                    disabled={
                      isLastSingleMember
                        ? selectedMembers.length !== 1
                        : (selectedMembers.length < 2 || (setupMode === 'random' && drawMode === 'manual' && !selectedWinnerId))
                    }
                    onClick={startAuctionSetup}
                  >
                    <span>
                      {isLastSingleMember
                        ? t('Confirm Default Winner')
                        : setupMode === 'betting'
                          ? t('Start Bidding')
                          : isOverridingCompletedMonth
                            ? t('Send Re-run Invite')
                            : t('Send Invite & Open')}
                    </span>
                    <RiChevronRightLine size={16} />
                  </button>
                </>
              )}
            </div>

          </div>
        </div>
      )}

      {/* ═══ RESULTS & WINNER REGISTRATION MODAL ═══ */}
      {showResultModal && auctionResult && (
        <div className="auc-modal-backdrop">
          <div className="auc-modal">
            {successMessage ? (
              <div className="auc-success-view">
                <div className="auc-success-icon">
                  <RiCheckLine size={40} color="#10b981" />
                </div>
                <h3>{t('Winner Registered!')}</h3>
                <p>{successMessage}</p>
              </div>
            ) : (
              <>
                <div className="auc-modal-header">
                  <h3>
                    {auctionResult.isDefaultWinner
                      ? t('👑 Month {month} Final Cycle Winner!', { month: auctionCycleMonth })
                      : (auctionResult.type === 'betting'
                          ? t('Auction Result - Month {month}', { month: auctionCycleMonth })
                          : t('🎉 Month {month} Lucky Winner!', { month: auctionCycleMonth }))}
                  </h3>
                  <button className="auc-modal-close" onClick={() => setShowResultModal(false)}>
                    <RiCloseLine size={20} />
                  </button>
                </div>
                <div className="auc-modal-body">
                  {(() => {
                    const winnerIneligible = isMemberIneligibleForCurrentCycle(auctionResult.winner);
                    return (
                      <div className="auc-winner-hero" style={winnerIneligible ? { background: '#fef2f2', border: '1px solid #fecdd3', borderRadius: 12, padding: '16px' } : undefined}>
                        <div className="auc-w-avatar" style={winnerIneligible ? { background: '#fee2e2', color: '#b91c1c' } : undefined}>
                          {(auctionResult.winner.name || 'U').substring(0, 2).toUpperCase()}
                        </div>
                        <h4 style={{ color: winnerIneligible ? '#991b1b' : undefined }}>{auctionResult.winner.name}</h4>
                        <p>{auctionResult.winner.phone}</p>
                        {winnerIneligible && (
                          <div style={{ marginTop: 8, background: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 800 }}>
                            {t('⛔ NOT ELIGIBLE - AUCTION PRIZE ALREADY TAKEN')}
                          </div>
                        )}
                        {auctionResult.isDefaultWinner && (
                          <div style={{ marginTop: 8, background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 800 }}>
                            {t('👑 DEFAULT WINNER (FINAL CYCLE)')}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="auc-results-box">
                    <div className="auc-res-row">
                      <span>{t('Total Chit Amount:')}</span>
                      <strong>{formatCurrency(selectedGroup?.groupAmount || 0)}</strong>
                    </div>
                    <div className="auc-res-row">
                      <span>{auctionResult.type === 'betting' ? t('Winner Bid Amount:') : t('Winner Receives:')}</span>
                      <strong style={{ color: '#2563eb' }}>{formatCurrency(auctionResult.amountTaken)}</strong>
                    </div>
                    {auctionResult.isDefaultWinner && (
                      <div className="auc-res-row">
                        <span>{t('Selection Method:')}</span>
                        <strong style={{ color: '#059669' }}>{t('Final Cycle Default Winner')}</strong>
                      </div>
                    )}
                    {auctionResult.type === 'betting' && auctionResult.dividend > 0 && (
                      <div className="auc-res-row">
                        <span>{t('Dividend Collected:')}</span>
                        <strong style={{ color: '#10b981' }}>+ {formatCurrency(auctionResult.dividend)}</strong>
                      </div>
                    )}
                    {!auctionResult.isDefaultWinner && auctionResult.type === 'random' && auctionResult.diceValue && (
                      <div className="auc-res-row">
                        <span>{t('Dice Value:')}</span>
                        <strong>{auctionResult.diceValue}</strong>
                      </div>
                    )}
                  </div>
                </div>
                <div className="auc-modal-body" style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 16 }}>
                  <p style={{ margin: '0 0 12px', fontSize: 13, color: '#64748b', textAlign: 'center', fontWeight: 600 }}>
                    {t('Do you want to finalize this winner in the database or re-run the auction with fresh member approvals?')}
                  </p>
                </div>
                <div className="auc-modal-footer" style={{ display: 'flex', gap: 12, width: '100%' }}>
                  <button
                    className="auc-btn-cancel"
                    style={{ flex: 1, margin: 0, padding: '12px 16px', background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: 8, fontWeight: 700 }}
                    onClick={() => {
                      setShowResultModal(false);
                      setAuctionResult(null);
                      setJoinedParticipants(new Set());
                      setDeclinedParticipants(new Set());
                      if (selectedGroup?.id && wsConnected) {
                        AuctionWS.resetAuction(selectedGroup.id);
                      }
                      if (auctionType === 'betting') {
                        handleResetBettingAuction();
                      } else {
                        setShowDiceResult(false);
                        setDiceValue(1);
                        setIsRolling(false);
                      }
                      if (selectedGroup?.id && wsConnected && selectedMembers.length >= 2) {
                        setTimeout(() => {
                          AuctionWS.setupAuction(
                            selectedGroup.id,
                            auctionType,
                            selectedMembers.map(m => String(m.userId)),
                            {
                              cycleMonth: auctionCycleMonth,
                              collectionPeriod: targetCyclePeriod.periodStr,
                              isRerun: true,
                              drawStrategy: auctionType === 'random' && drawMode === 'manual' ? 'privilege' : 'random',
                              privilegedWinnerId: auctionType === 'random' && drawMode === 'manual' ? String(selectedWinnerId || '') : null,
                            }
                          );
                        }, 150);
                        showToast({
                          title: t('Re-run Invitation Sent'),
                          text: t('Fresh approval requests sent to all selected participants.'),
                          type: 'success'
                        });
                      }
                    }}
                    disabled={savingWinner}
                  >
                    {t('Re-run Auction')}
                  </button>
                  <button
                    className="auc-btn-confirm"
                    style={{
                      flex: 1,
                      margin: 0,
                      padding: '12px 16px',
                      borderRadius: 8,
                      fontWeight: 700,
                      background: isMemberIneligibleForCurrentCycle(auctionResult.winner) ? '#94a3b8' : undefined,
                      cursor: isMemberIneligibleForCurrentCycle(auctionResult.winner) ? 'not-allowed' : undefined
                    }}
                    onClick={saveWinner}
                    disabled={savingWinner || isMemberIneligibleForCurrentCycle(auctionResult.winner)}
                  >
                    {savingWinner ? (
                      <RiLoader4Line size={16} className="spin-anim" />
                    ) : (
                      t('Confirm Month {month} Winner', { month: auctionCycleMonth })
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Auction;
