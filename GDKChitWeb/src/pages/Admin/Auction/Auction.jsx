import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { makeRequest, safeJson, tokenStore } from '../../../api/apiClient.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import AuctionWS from '../../../services/AuctionWebSocketService.js';
import { useAuth } from '../../../context/AuthContext.jsx';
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

const StatusIcon = ({ status, size = 11 }) => {
  const s = String(status).toLowerCase();
  const Icon = s === 'completed' || s === 'active' || s === 'ongoing' ? RiCheckLine : RiTimeLine;
  return <Icon size={size} color={scOf(s)} style={{ verticalAlign: 'middle', marginRight: 4 }} />;
};

const Auction = () => {
  const { user } = useAuth();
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
      title: notice.title || (notice.type === 'success' ? 'Success' : notice.type === 'warning' ? 'Attention' : 'Notice')
    });
    toastTimerRef.current = setTimeout(() => {
      setPageNotice({ text: '', type: 'error', title: '' });
    }, duration);
  }, []);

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
      time: new Date(timestamp).toLocaleTimeString(),
    }]);

    setActiveBidders(prev => {
      const exists = prev.find(b => String(b.userId) === String(userId));
      if (exists) {
        return prev.map(b => String(b.userId) === String(userId) ? { ...b, amount, timestamp } : b);
      }
      return [...prev, { userId, userName, amount, timestamp }];
    });
  }, []);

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
          totalMembers: g.totalMembers || g.total_members || 0,
          duration: g.duration || 20,
          groupAmount: g.groupAmount || g.group_amount || 0,
          startDate: g.startDate || g.start_date,
          endDate: g.endDate || g.end_date,
          completedCycles: g.completedCycles || 0,
          groupCode: g.groupCode || '',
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
      const amtStr = member.amountTaken ? ` (₹${Number(member.amountTaken).toLocaleString('en-IN')})` : '';
      showToast({
        title: 'Member Ineligible',
        text: `${member.name} has already received the auction prize${amtStr} and is NOT ELIGIBLE to participate in the auction.`,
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
        title: 'Cycle Already Completed',
        text: `Month ${auctionCycleMonth} already has a recorded winner. Click "Re-run Month ${auctionCycleMonth}" to override it.`,
        type: 'warning'
      });
      return;
    }

    if (isLastSingleMember) {
      if (selectedMembers.length !== 1) {
        showToast({
          title: 'Selection Required',
          text: 'Please select the remaining member to confirm default winner.',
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
      showToast({ title: 'Selection Required', text: 'Please select at least 2 members for the auction.', type: 'warning' });
      return;
    }

    if (auctionType === 'random' && drawMode === 'manual') {
      const winnerInSelection = selectedMembers.some(m => String(m.userId) === String(selectedWinnerId));
      if (!selectedWinnerId || !winnerInSelection) {
        showToast({
          title: 'Admin Privilege Winner Required',
          text: 'Please choose a designated winner from the selected participants below, or switch back to Pure Random Draw.',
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
        title: 'Realtime Sync Disconnected',
        text: 'Auction server socket is reconnecting. Please wait a moment and try again.',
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
        title: 'Cycle Already Completed',
        text: `Month ${auctionCycleMonth} already has a winner. Click "Re-run Month ${auctionCycleMonth}" to update it.`,
        type: 'warning'
      });
      return;
    }

    const chosenMember = members.find(m => String(m.userId) === String(directWinnerMemberId));
    const winnerName = chosenMember ? chosenMember.name : directWinnerName.trim();
    const amountNum = parseFloat(directAmountTaken);

    if (!winnerName) {
      showToast({ title: 'Winner Required', text: 'Please select a member or enter the winner name.', type: 'warning' });
      return;
    }
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      showToast({ title: 'Amount Required', text: 'Please enter a valid prize amount taken.', type: 'warning' });
      return;
    }
    if (chosenMember && isMemberIneligibleForCurrentCycle(chosenMember)) {
      showToast({
        title: 'Member Ineligible',
        text: `${chosenMember.name} has already won a prize in another cycle of this group.`,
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
          title: 'Winner Saved!',
          text: `${winnerName} has been recorded for Month ${auctionCycleMonth}.`,
          type: 'success',
          duration: 4000,
        });
        await fetchCompletedAuctions(selectedGroup.id);
        fetchGroups();
        resetAuction();
      } else {
        showToast({ title: 'Save Failed', text: data.message || 'Could not save auction winner.', type: 'error' });
      }
    } catch (err) {
      console.error('Error saving direct winner:', err);
      showToast({ title: 'Connection Error', text: 'Could not reach server to save winner.', type: 'error' });
    } finally {
      setSavingDirectWinner(false);
    }
  };

  // ──── BETTING: Start/Pause/Resume/End/Reset ────
  const handleStartBettingAuction = () => {
    const pAmt = parseFloat(poolAmount);
    if (Number.isNaN(pAmt) || pAmt <= 0) {
      showToast({ title: 'Invalid Pool Amount', text: 'Please enter a valid pool amount before starting.', type: 'error' });
      return;
    }
    const amt = parseFloat(initialAmount);
    if (!amt || amt <= 0) {
      showToast({ title: 'Invalid Bid Amount', text: 'Please enter a valid initial bidding amount before starting.', type: 'error' });
      return;
    }
    if (!selectedGroup?.id) {
      showToast({ title: 'No Group Selected', text: 'No group selected.', type: 'error' });
      return;
    }

    const allJoined = participants.length > 0 && participants.every(p => joinedParticipants.has(String(p.userId || p.id)));
    if (!allJoined) {
      showToast({ title: 'Waiting for Participants', text: 'Please wait until all selected members have applied and joined the auction before starting.', type: 'warning' });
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
      showToast({ title: 'No Participants', text: 'No participants available for the random draw.', type: 'error' });
      return;
    }

    const amt = parseFloat(poolAmount);
    if (Number.isNaN(amt) || amt <= 0) {
      showToast({ title: 'Invalid Pool Amount', text: 'Please enter a valid pool prize amount for the draw.', type: 'error' });
      return;
    }

    const allJoined = participants.length > 0 && participants.every(p => joinedParticipants.has(String(p.userId || p.id)));
    if (!allJoined) {
      showToast({ title: 'Waiting for Participants', text: 'Please wait until all selected participants have applied and joined the draw.', type: 'warning' });
      return;
    }

    const maxDiceValue = Math.min(participants.length, 6);
    let winner = null;
    let finalValue = 1;

    if (drawMode === 'manual') {
      if (!selectedWinnerId) {
        showToast({ title: 'Designated Winner Required', text: 'Please select a participant from the list below as designated winner before starting.', type: 'warning' });
        return;
      }
      const winnerIdx = participants.findIndex(p => String(p.userId || p.id) === String(selectedWinnerId));
      if (winnerIdx === -1) {
        showToast({ title: 'Participant Not Found', text: 'Selected participant not found in list.', type: 'error' });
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
        title: 'Cannot Save Winner',
        text: `${auctionResult.winner.name} has already taken or won an auction prize in another cycle of this group.`,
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
          title: 'Auction Completed!',
          text: `${auctionResult.winner.name} successfully registered as winner!`,
          type: 'success',
          duration: 4000
        });
        setSuccessMessage(`${auctionResult.winner.name} successfully registered as winner!`);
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
          title: 'Save Failed',
          text: data.message || 'Failed to save winner',
          type: 'error'
        });
      }
    } catch (err) {
      console.error('Error saving auction winner:', err);
      showToast({
        title: 'Connection Error',
        text: 'Connection failed. Could not save winner details.',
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
                { key: 'active', label: `Active (${counts.active})` },
                { key: 'completed', label: `Completed (${counts.completed})` },
              ].map(t => (
                <button
                  key={t.key}
                  className={`reports-tab-btn ${activeTab === t.key ? 'active' : ''}`}
                  onClick={() => {
                    setActiveTab(t.key);
                    setGroupSearchQuery('');
                    setSelectedGroup(null);
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Search, Action Buttons */}
            <div className="reports-filters-wrapper">
              <div className={`auc-ws-badge ${wsConnected ? 'connected' : 'disconnected'}`}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: wsConnected ? '#10B981' : '#EF4444', display: 'inline-block' }} />
                <span>{wsConnected ? 'Live' : 'Offline'}</span>
              </div>

              <div className="reports-search-container">
                <RiSearchLine className="reports-search-icon" size={16} />
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Search groups..."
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
                <span>Refresh</span>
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
                {pageNotice.title || (pageNotice.type === 'success' ? 'Success' : pageNotice.type === 'warning' ? 'Attention' : 'Notice')}
              </h5>
              <p className="auc-toast-desc">{pageNotice.text}</p>
            </div>
            <button
              type="button"
              className="auc-toast-close"
              onClick={hideToast}
              aria-label="Close notification"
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
              <h3 style={{ color: '#030712', fontWeight: 700 }}>No active groups found</h3>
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
                          title: 'Group Completed',
                          text: 'This group has completed all monthly cycles. You cannot run new auctions for it.',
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <h3 className="gc-name" style={{ margin: 0 }}>{g.name}</h3>
                          {g.groupCode && (
                            <span className="mg-code-chip">{g.groupCode}</span>
                          )}
                        </div>
                        <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="gc-badge" style={{ background: color }}>
                            <StatusIcon status={g.status} size={10} />
                            {g.status.toUpperCase()}
                          </span>
                        </div>
                      </div>
                      <button className="gc-arrow-btn" title="Configure Auction">
                        <RiChevronRightLine size={24} color="#9CA3AF" />
                      </button>
                    </div>

                    <div className="gc-content">
                      {/* Financial & Membership Stats Matrix */}
                      <div className="mg-card-metrics-grid">
                        <div className="mg-metric-item">
                          <span className="mg-metric-lbl">
                            <RiGroupLine size={13} color="#64748b" /> Total Members
                          </span>
                          <strong className="mg-metric-val">{g.totalMembers} Members</strong>
                        </div>

                        <div className="mg-metric-item">
                          <span className="mg-metric-lbl">
                            <RiMoneyDollarCircleLine size={13} color="#64748b" /> Monthly Share
                          </span>
                          <strong className="mg-metric-val">{formatCurrency(monthlyAmount)}/mo</strong>
                        </div>

                        <div className="mg-metric-item">
                          <span className="mg-metric-lbl">
                            <RiMoneyDollarCircleLine size={13} color="#10b981" /> Pool Value
                          </span>
                          <strong className="mg-metric-val" style={{ color: '#0f172a' }}>{formatCurrency(poolValue)}</strong>
                        </div>

                        <div className="mg-metric-item">
                          <span className="mg-metric-lbl">
                            <RiTimeLine size={13} color="#64748b" /> Duration
                          </span>
                          <strong className="mg-metric-val">{totalCycles} Months</strong>
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div className="gc-progress-wrap" style={{ marginTop: 14, marginBottom: 14 }}>
                        <div className="gc-progress-hd">
                          <span className="gc-progress-txt">{completed}/{totalCycles} Cycles ({remainingCycles} left)</span>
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
                          <RiTimeLine size={13} color="#64748b" />
                          Start: {formatDate(g.startDate)}
                        </span>
                        <span className="gc-date" style={{ textAlign: 'right', display: 'inline-flex', alignItems: 'center', gap: 5, justifyContent: 'flex-end' }}>
                          End: {formatDate(g.endDate)}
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
                  <h4 style={{ margin: 0 }}>{selectedGroup?.name || 'Group'}</h4>
                  {selectedGroup?.groupCode && (
                    <span className="mg-code-chip">{selectedGroup.groupCode}</span>
                  )}
                  <span className="gc-badge" style={{ background: '#2E7D32', color: '#ffffff', fontSize: '11px', padding: '2px 8px', borderRadius: '4px', textTransform: 'uppercase' }}>
                    Live Session
                  </span>
                </div>
                <p>
                  Pool Amount:{' '}
                  <strong style={{ color: '#0B140E', fontSize: '14.5px' }}>
                    {formatCurrency(parseFloat(poolAmount) || selectedGroup?.groupAmount || 0)}
                  </strong>
                  {' · Installment: '}
                  <strong style={{ color: '#1B3322' }}>
                    {formatCurrency((selectedGroup?.groupAmount || 0) / (selectedGroup?.duration || 20))}/mo
                  </strong>
                  {' · Total Members: '}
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
                Exit Auction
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
                  {isOverridingCompletedMonth && (
                    <span style={{
                      fontSize: 10.5, fontWeight: 800, color: '#b91c1c', background: '#fee2e2',
                      border: '1px solid #fecaca', padding: '2px 8px', borderRadius: 999,
                      textTransform: 'uppercase', letterSpacing: '0.04em'
                    }}>
                      Re-run Mode
                    </span>
                  )}
                </div>
                <div className="auc-drawer-meta-row">
                  <span className="auc-drawer-meta-chip">
                    Pool <strong>{formatCurrency(selectedGroup.groupAmount)}</strong>
                  </span>
                  <span className="auc-drawer-meta-chip">
                    Cycle <strong>{auctionCycleMonth}/{selectedGroup.duration || 20}</strong>
                  </span>
                  <span className="auc-drawer-meta-chip">
                    Eligible <strong>{eligibleMembers.length}</strong>
                  </span>
                </div>
              </div>
              <button type="button" className="auc-drawer-close" onClick={() => setSelectedGroup(null)} aria-label="Close drawer">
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
                    Cycle Timeline • Month {auctionCycleMonth} of {selectedGroup.duration || 20}
                  </span>
                  <span className="auc-cycle-progress-pill">
                    <RiTrophyLine size={11} color="#7c3aed" />
                    {completedAuctions.length} of {selectedGroup.duration || 20} Completed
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
                        <span>Month {cycleNum}</span>
                        {isDone && (
                          <RiCheckLine
                            size={12}
                            color={isSelected ? '#ffffff' : '#16a34a'}
                            strokeWidth={3}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ═══ VIEW 1: MONTH AUCTION ALREADY COMPLETED ═══ */}
              {currentCycleWinner && !isOverridingCompletedMonth ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
                  <div style={{
                    background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)',
                    border: '1px solid #bbf7d0',
                    borderRadius: 12,
                    padding: 16,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
                      <span style={{
                        fontSize: 11, fontWeight: 800, color: '#15803d', background: '#dcfce7',
                        border: '1px solid #86efac', padding: '3px 10px', borderRadius: 999,
                        letterSpacing: '0.04em', textTransform: 'uppercase', display: 'inline-flex',
                        alignItems: 'center', gap: 5
                      }}>
                        <RiCheckCircle2 size={13} color="#16a34a" />
                        Completed • Month {auctionCycleMonth}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#166534' }}>
                        Winner Registered
                      </span>
                    </div>

                    <div style={{
                      background: '#ffffff', border: '1px solid #d1fae5', borderRadius: 10,
                      padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14
                    }}>
                      <div style={{
                        position: 'relative', width: 48, height: 48, borderRadius: '50%',
                        background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                        color: '#ffffff', fontWeight: 800, fontSize: 16, display: 'flex',
                        alignItems: 'center', justifyContent: 'center', flexShrink: 0
                      }}>
                        {(currentCycleWinner.winner_name || 'W').substring(0, 2).toUpperCase()}
                        <span style={{
                          position: 'absolute', bottom: -3, right: -3, background: '#fef08a',
                          border: '1px solid #ca8a04', borderRadius: '50%', width: 18, height: 18,
                          display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                          <RiCrownLine size={11} color="#a16207" />
                        </span>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <h4 style={{ margin: '0 0 2px', fontSize: 16, fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {currentCycleWinner.winner_name}
                        </h4>
                        <p style={{ margin: 0, fontSize: 12.5, color: '#64748b', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <RiPhoneLine size={13} color="#94a3b8" />
                          {currentCycleWinner.winner_member_phone || 'Registered Subscriber'}
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
                      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: 3 }}>
                          Prize Taken
                        </span>
                        <span style={{ fontSize: 17, fontWeight: 800, color: '#059669' }}>
                          {formatCurrency(currentCycleWinner.amount_taken || 0)}
                        </span>
                      </div>
                      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', display: 'block', marginBottom: 3 }}>
                          Auction Date
                        </span>
                        <span style={{ fontSize: 13.5, fontWeight: 700, color: '#1e293b' }}>
                          {currentCycleWinner.auction_date ? formatDate(currentCycleWinner.auction_date) : 'Completed'}
                        </span>
                      </div>
                    </div>

                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '10px 12px', fontSize: 12, color: '#475569', lineHeight: 1.5 }}>
                      Month {auctionCycleMonth} prize was awarded to <strong>{currentCycleWinner.winner_name}</strong>. Use <strong>Re-run Month {auctionCycleMonth}</strong> below to re-invite members or enter a replacement winner.
                    </div>
                  </div>
                </div>
              ) : (
                /* ═══ VIEW 2: CONFIGURE AUCTION MODE & PARTICIPANTS ═══ */
                <>
                  {isOverridingCompletedMonth && currentCycleWinner && (
                    <div style={{
                      background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10,
                      padding: '10px 14px', display: 'flex', alignItems: 'center',
                      justifyContent: 'space-between', gap: 10
                    }}>
                      <div style={{ fontSize: 12, color: '#991b1b', lineHeight: 1.45 }}>
                        <strong>Re-run Active (Month {auctionCycleMonth}):</strong> Replacing <strong>{currentCycleWinner.winner_name}</strong>. Previous cycle winner is unlocked for participation & fresh approval requests will be sent.
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsOverridingCompletedMonth(false)}
                        style={{
                          background: '#ffffff', border: '1px solid #fca5a5', borderRadius: 6,
                          padding: '5px 10px', fontSize: 11.5, fontWeight: 700, color: '#b91c1c',
                          cursor: 'pointer', flexShrink: 0
                        }}
                      >
                        Cancel Re-run
                      </button>
                    </div>
                  )}

                  {/* 3-Mode Segmented Selector: Random Draw | Betting Auction | Enter Winner */}
                  <div>
                    <span className="auc-drawer-section-lbl">Auction Execution Mode</span>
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
                        Random Draw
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
                        Betting Auction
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
                        Enter Winner
                      </button>
                    </div>
                  </div>

                  {/* Random Draw Strategy: Pure Random vs Secret Admin Privilege */}
                  {setupMode === 'random' && (
                    <div className="auc-privilege-box">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span className="auc-drawer-section-lbl" style={{ marginBottom: 0 }}>
                          Random Draw Winner Rule
                        </span>
                        {drawMode === 'manual' && (
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#92400e', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <RiLockLine size={11} />
                            Admin Only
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
                          Pure Random Winner
                        </button>
                        <button
                          type="button"
                          className={`auc-strategy-btn privilege ${drawMode === 'manual' ? 'active' : ''}`}
                          onClick={() => setDrawMode('manual')}
                        >
                          <RiCrownLine size={14} />
                          Admin Privilege
                        </button>
                      </div>
                      {drawMode === 'manual' ? (
                        <div className="auc-priv-notice secret">
                          <RiLockLine size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                          <span>
                            <strong>Confidential Privilege:</strong> Select your designated winner using <strong>Set Winner</strong> on any eligible member below before starting. Users only receive a normal auction invitation & 30s dice roll — the result is revealed strictly after the roll finishes.
                          </span>
                        </div>
                      ) : (
                        <div className="auc-priv-notice normal">
                          <RiInfoLine size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                          <span>
                            Normal live draw: invited members approve on Mobile/Web, dice rolls for 30s, and the server selects a random participant.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Conditional Body: Direct Winner Form vs Participant Picker */}
                  {setupMode === 'direct' ? (
                    <div className="auc-direct-form-card">
                      <div className="auc-direct-field">
                        <label>Select Eligible Group Member *</label>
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
                          <option value="">-- Choose an eligible member --</option>
                          {eligibleMembers.map(m => (
                            <option key={m.userId} value={m.userId}>
                              {m.name} ({m.phone || 'No phone'})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="auc-direct-field">
                        <label>Winner Display Name *</label>
                        <input
                          type="text"
                          className="auc-direct-input"
                          placeholder="Auto-filled or enter winner name"
                          value={directWinnerName}
                          onChange={(e) => setDirectWinnerName(e.target.value)}
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                        <div className="auc-direct-field">
                          <label>Prize Amount Taken (₹) *</label>
                          <input
                            type="number"
                            className="auc-direct-input"
                            placeholder="e.g. 50000"
                            value={directAmountTaken}
                            onChange={(e) => setDirectAmountTaken(e.target.value)}
                          />
                        </div>
                        <div className="auc-direct-field">
                          <label>Auction Date</label>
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
                          Direct entry skips live bidding/dice roll and immediately registers the Month {auctionCycleMonth} winner across Web & Mobile passbooks.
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
                          placeholder="Search group members..."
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
                                  ? 'Deselect All'
                                  : (isLastSingleMember ? 'Select Default Winner' : `Select All Eligible (${eligibleMembers.length})`)}
                              </button>
                              {ineligibleCount > 0 && (
                                <span style={{ fontSize: 12, fontWeight: 600, color: '#dc2626' }}>
                                  {ineligibleCount} prize claimed (ineligible)
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </div>

                      {isLastSingleMember && (
                        <div style={{
                          background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10,
                          padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12
                        }}>
                          <div style={{
                            width: 34, height: 34, borderRadius: '50%', backgroundColor: '#dcfce7',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a', flexShrink: 0
                          }}>
                            <RiCrownLine size={18} />
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#065f46' }}>
                              Final Cycle (Month {auctionCycleMonth}) • Default Winner
                            </div>
                            <div style={{ fontSize: 12, color: '#047857', marginTop: 2 }}>
                              Only 1 eligible member remains ({eligibleMembers[0]?.name}). Confirm directly as default winner.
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
                            No members match search query.
                          </div>
                        ) : (
                          filteredMembers.map(m => {
                            const isSelected = selectedMembers.some(sm => sm.userId === m.userId);
                            const isIneligible = isMemberIneligibleForCurrentCycle(m);
                            const isPrivWinner = setupMode === 'random' && drawMode === 'manual' && String(selectedWinnerId) === String(m.userId);
                            return (
                              <div
                                key={m.userId}
                                className={`auc-drawer-member-row ${isIneligible ? 'ineligible' : isPrivWinner ? 'privileged' : isSelected ? 'selected' : ''}`}
                                onClick={() => toggleMemberSelection(m)}
                              >
                                <div className="mg2-picker-checkbox" style={{
                                  background: isIneligible ? '#fee2e2' : isSelected ? '#1b3322' : '#ffffff',
                                  borderColor: isIneligible ? '#f87171' : isSelected ? '#1b3322' : '#cbd5e1'
                                }}>
                                  {isIneligible ? (
                                    <RiCloseLine size={12} color="#dc2626" />
                                  ) : isSelected ? (
                                    <RiCheckLine size={12} color="#ffffff" />
                                  ) : null}
                                </div>
                                <div className="mg2-mem-avatar" style={{
                                  width: 34, height: 34, fontSize: 12, flexShrink: 0,
                                  background: isIneligible ? '#fee2e2' : isPrivWinner ? '#fef3c7' : undefined,
                                  color: isIneligible ? '#b91c1c' : isPrivWinner ? '#b45309' : undefined
                                }}>
                                  {(m.name || 'U').substring(0, 2).toUpperCase()}
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <p className="mg2-mem-name" style={{ color: isIneligible ? '#991b1b' : undefined, margin: 0 }}>{m.name}</p>
                                    {isIneligible && (
                                      <span style={{
                                        fontSize: 10, fontWeight: 800, color: '#b91c1c', background: '#fee2e2',
                                        border: '1px solid #fca5a5', borderRadius: 4, padding: '1px 6px'
                                      }}>
                                        NOT ELIGIBLE
                                      </span>
                                    )}
                                  </div>
                                  <p className="mg2-mem-phone" style={{ margin: '2px 0 0' }}>
                                    {m.phone}
                                    {isIneligible && (
                                      <span style={{ color: '#dc2626', fontWeight: 600, marginLeft: 8 }}>
                                        • Prize Taken: {m.amountTaken ? `₹${Number(m.amountTaken).toLocaleString('en-IN')}` : 'Claimed'}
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
                                    {isPrivWinner ? 'Privileged' : 'Set Winner'}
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
                    className="auc-drawer-cta-btn"
                    style={{ background: '#fff1f2', color: '#b91c1c', border: '1px solid #fecaca', boxShadow: 'none' }}
                    onClick={() => setIsOverridingCompletedMonth(true)}
                  >
                    <RiResetLine size={15} />
                    <span>Re-run Month {auctionCycleMonth}</span>
                  </button>
                  {firstPendingMonth && firstPendingMonth !== auctionCycleMonth && (
                    <button
                      type="button"
                      className="auc-drawer-cta-btn"
                      onClick={() => handleSelectCycleMonth(firstPendingMonth)}
                    >
                      <span>Next: Month {firstPendingMonth}</span>
                      <RiArrowRightLine size={15} />
                    </button>
                  )}
                </>
              ) : setupMode === 'direct' ? (
                <>
                  <div className="auc-drawer-footer-summary">
                    {directWinnerName
                      ? <>Ready to save <strong>{directWinnerName}</strong> for Month {auctionCycleMonth}</>
                      : <>Select a member & amount for Month {auctionCycleMonth}</>}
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
                        <span>Save Month {auctionCycleMonth} Winner</span>
                        <RiCheckLine size={16} />
                      </>
                    )}
                  </button>
                </>
              ) : (
                <>
                  <div className="auc-drawer-footer-summary">
                    {isLastSingleMember ? (
                      <span style={{ color: '#059669', fontWeight: 700 }}>
                        1 remaining member ({eligibleMembers[0]?.name}) ready
                      </span>
                    ) : (
                      <>
                        <strong>{selectedMembers.length}</strong> of {eligibleMembers.length} eligible selected
                        {setupMode === 'random' && drawMode === 'manual' && selectedWinnerId && (
                          <div style={{ fontSize: 11.5, color: '#b45309', marginTop: 2 }}>
                            🔒 Privilege winner locked (hidden from users)
                          </div>
                        )}
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    className="auc-drawer-cta-btn"
                    style={isLastSingleMember ? { background: '#059669' } : undefined}
                    disabled={
                      isLastSingleMember
                        ? selectedMembers.length !== 1
                        : (selectedMembers.length < 2 || (setupMode === 'random' && drawMode === 'manual' && !selectedWinnerId))
                    }
                    onClick={startAuctionSetup}
                  >
                    <span>
                      {isLastSingleMember
                        ? 'Confirm Default Winner'
                        : setupMode === 'betting'
                          ? 'Start Bidding'
                          : isOverridingCompletedMonth
                            ? 'Send Re-run Invite'
                            : 'Send Invite & Open'}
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
                <h3>Winner Registered!</h3>
                <p>{successMessage}</p>
              </div>
            ) : (
              <>
                <div className="auc-modal-header">
                  <h3>
                    {auctionResult.isDefaultWinner
                      ? `👑 Month ${auctionCycleMonth} Final Cycle Winner!`
                      : (auctionResult.type === 'betting' ? `Auction Result - Month ${auctionCycleMonth}` : `🎉 Month ${auctionCycleMonth} Lucky Winner!`)}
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
                            ⛔ NOT ELIGIBLE - AUCTION PRIZE ALREADY TAKEN
                          </div>
                        )}
                        {auctionResult.isDefaultWinner && (
                          <div style={{ marginTop: 8, background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '4px 10px', borderRadius: 6, fontSize: 11, fontWeight: 800 }}>
                            👑 DEFAULT WINNER (FINAL CYCLE)
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="auc-results-box">
                    <div className="auc-res-row">
                      <span>Total Chit Amount:</span>
                      <strong>{formatCurrency(selectedGroup?.groupAmount || 0)}</strong>
                    </div>
                    <div className="auc-res-row">
                      <span>{auctionResult.type === 'betting' ? 'Winner Bid Amount:' : 'Winner Receives:'}</span>
                      <strong style={{ color: '#2563eb' }}>{formatCurrency(auctionResult.amountTaken)}</strong>
                    </div>
                    {auctionResult.isDefaultWinner && (
                      <div className="auc-res-row">
                        <span>Selection Method:</span>
                        <strong style={{ color: '#059669' }}>Final Cycle Default Winner</strong>
                      </div>
                    )}
                    {auctionResult.type === 'betting' && auctionResult.dividend > 0 && (
                      <div className="auc-res-row">
                        <span>Dividend Collected:</span>
                        <strong style={{ color: '#10b981' }}>+ {formatCurrency(auctionResult.dividend)}</strong>
                      </div>
                    )}
                    {!auctionResult.isDefaultWinner && auctionResult.type === 'random' && auctionResult.diceValue && (
                      <div className="auc-res-row">
                        <span>Dice Value:</span>
                        <strong>{auctionResult.diceValue}</strong>
                      </div>
                    )}
                  </div>
                </div>
                <div className="auc-modal-body" style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: 16 }}>
                  <p style={{ margin: '0 0 12px', fontSize: 13, color: '#64748b', textAlign: 'center', fontWeight: 600 }}>
                    Do you want to finalize this winner in the database or re-run the auction with fresh member approvals?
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
                          title: 'Re-run Invitation Sent',
                          text: 'Fresh approval requests sent to all selected participants.',
                          type: 'success'
                        });
                      }
                    }}
                    disabled={savingWinner}
                  >
                    Re-run Auction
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
                      `Confirm Month ${auctionCycleMonth} Winner`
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
