import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import AuctionWebSocketService from '../../../services/AuctionWebSocketService.js';
import { formatDate } from '../../../utils/formatters.js';
import {
  Gavel, Clock, Users, Trophy, Sparkles,
  ShieldCheck, CheckCircle2, AlertCircle, RefreshCw, Loader2,
  ChevronRight, ArrowLeft, Crown, Bot, Zap, Calendar,
  Coins, Info, X, History, Check, Landmark,
  CircleDollarSign, Search
} from 'lucide-react';
import '../GroupCard/GroupCard.css';
import './UserAuction.css';

const formatINR = (amt) => {
  if (amt == null || amt === '' || isNaN(Number(amt))) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(Number(amt));
};

const formatTime = (seconds) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

// 3D Dice Dots Subcomponent
const DiceDots = ({ value }) => {
  const dotPositions = {
    1: ['center'],
    2: ['top-left', 'bottom-right'],
    3: ['top-left', 'center', 'bottom-right'],
    4: ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
    5: ['top-left', 'top-right', 'center', 'bottom-left', 'bottom-right'],
    6: ['top-left', 'top-right', 'middle-left', 'middle-right', 'bottom-left', 'bottom-right']
  };

  return (
    <div className={`ua-dice-face-dots ua-dots-${value}`}>
      {(dotPositions[value] || ['center']).map((pos, idx) => (
        <span key={idx} className={`ua-dot ua-dot-${pos}`} />
      ))}
    </div>
  );
};

const UserAuction = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUserId = user?.id || localStorage.getItem('userId');

  // Groups and selection state
  const [userGroups, setUserGroups] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [schemeFilter, setSchemeFilter] = useState('all'); // 'all' | 'active' | 'completed'
  const [schemeSearch, setSchemeSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [targetGroupForModal, setTargetGroupForModal] = useState(null);
  const [showNotActiveModal, setShowNotActiveModal] = useState(false);

  // Room feedback & inline notices (replaces browser alerts)
  const [roomNotice, setRoomNotice] = useState(null);
  const [showEligibilityInfo, setShowEligibilityInfo] = useState(false);
  const [autoBidError, setAutoBidError] = useState('');

  const notifyRoom = useCallback((type, text) => {
    setRoomNotice({ type, text, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!roomNotice) return;
    const timer = setTimeout(() => setRoomNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [roomNotice]);

  // Auction Room States
  const [activeMode, setActiveMode] = useState('betting'); // 'betting' | 'random'
  const [auctionPhase, setAuctionPhase] = useState('setup'); // 'setup' | 'active'
  const [isAuctionActive, setIsAuctionActive] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(300);
  const [liveAmount, setLiveAmount] = useState(null);
  const [myBid, setMyBid] = useState(0);
  const [bidInput, setBidInput] = useState('');
  const [isSubmittingBid, setIsSubmittingBid] = useState(false);

  // Bids and participants
  const [allBids, setAllBids] = useState([]);
  const [bidHistory, setBidHistory] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [activeParticipantsList, setActiveParticipantsList] = useState([]);

  // Sub-tabs in Betting: 'leaderboard' | 'history' | 'members'
  const [bettingTab, setBettingTab] = useState('leaderboard');

  // Anti-sniping notification
  const [antiSnipingAlert, setAntiSnipingAlert] = useState(null);

  // Eligibility
  const [eligibility, setEligibility] = useState({
    checked: false,
    isEligible: true,
    reason: '',
  });

  // Auto-bid
  const [showAutoBidModal, setShowAutoBidModal] = useState(false);
  const [autoBidFloor, setAutoBidFloor] = useState('');
  const [autoBidActive, setAutoBidActive] = useState(false);
  const [activeAutoBidFloor, setActiveAutoBidFloor] = useState(null);

  // Concluded Summary Modal
  const [showWinnerModal, setShowWinnerModal] = useState(false);
  const [auctionWinner, setAuctionWinner] = useState(null);
  const [auctionSummary, setAuctionSummary] = useState(null);

  // Random Auction (Lucky Draw) States
  const [isDiceRolling, setIsDiceRolling] = useState(false);
  const [diceValue, setDiceValue] = useState(1);
  const [rollTimer, setRollTimer] = useState(30);
  const [hasJoinedLuckyDraw, setHasJoinedLuckyDraw] = useState(false);
  const [luckyDrawWinner, setLuckyDrawWinner] = useState(null);

  // 1. Fetch User Portfolio Groups
  const fetchUserGroups = useCallback(async () => {
    setLoadingGroups(true);
    try {
      const res = await makeRequest('/user/portfolio');
      const data = await safeJson(res);
      if (data && data.success && Array.isArray(data.data)) {
        const transformed = data.data.map((grp) => {
          const totalMonths = Number(grp.totalMonths) || 20;
          const investmentAmount = Number(grp.investmentAmount) || 100000;
          const currentMonth = Number(grp.currentMonth) || 1;
          const monthlyShare = Number(grp.monthlyContribution) || Math.round(investmentAmount / totalMonths);
          const totalPaid = Number(grp.totalPaid) || 0;
          const status = grp.paymentStatus || 'active';

          return {
            id: String(grp.id),
            name: grp.groupName || grp.group_name || `Group ${grp.id}`,
            totalMembers: grp.totalMembers || totalMonths,
            currentMembers: grp.currentMembers || grp.totalMembers || totalMonths,
            monthlyAmount: monthlyShare,
            completedCycles: grp.groupCompletedCycles !== undefined ? grp.groupCompletedCycles : currentMonth,
            totalCycles: totalMonths,
            collectedAmount: grp.groupCollectedAmount !== undefined ? grp.groupCollectedAmount : totalPaid,
            nextDueDate: grp.startDate || grp.estimatedPayDate || grp.endDate,
            groupAmount: investmentAmount,
            status: status,
          };
        });
        setUserGroups(transformed);
      } else {
        setUserGroups([]);
      }
    } catch (err) {
      console.error('Error fetching user groups:', err);
      setUserGroups([]);
    } finally {
      setLoadingGroups(false);
    }
  }, []);

  useEffect(() => {
    fetchUserGroups();
  }, [fetchUserGroups]);

  const initialPoolAmount = selectedGroup?.groupAmount || 100000;

  const sortedBids = useMemo(() => {
    return [...allBids].sort((a, b) => a.bid - b.bid);
  }, [allBids]);

  const getCurrentLowestBid = useCallback(() => {
    const bids = allBids.map((b) => b.bid);
    return bids.length > 0 ? Math.min(...bids) : initialPoolAmount;
  }, [allBids, initialPoolAmount]);

  // 2. Select group handler
  const handleGroupSelect = useCallback(async (group, autoJoinedFlag = false) => {
    setTargetGroupForModal(group);
    setLiveAmount(group.groupAmount || null);
    setLuckyDrawWinner(null);
    setShowWinnerModal(false);

    const cleanGroupId = encodeURIComponent(String(group.id).trim());

    try {
      const resp = await makeRequest(`/user/groups/getMembers?groupId=${cleanGroupId}`);
      const data = await safeJson(resp);
      if (data && data.success && Array.isArray(data.members)) {
        const transformedMembers = data.members.map((m) => ({
          id: String(m.id || m.userId),
          name: m.name || m.user_name || 'Member',
          phone: m.phone || '',
          avatar: (m.name || m.user_name || 'MB').substring(0, 2).toUpperCase(),
        }));
        setParticipants(transformedMembers);
      } else {
        setParticipants([]);
      }
    } catch (e) {
      console.error('Error loading members:', e);
      setParticipants([]);
    }

    let active = false;
    let phase = 'setup';
    try {
      const res = await makeRequest(`/user/auctions/active?groupId=${cleanGroupId}`);
      const auctionData = await safeJson(res);
      if (auctionData && auctionData.success && auctionData.active) {
        active = true;
        phase = auctionData.auctionStatus || 'active';
        if (auctionData.currentBid) setLiveAmount(auctionData.currentBid);
        if (auctionData.timeLeft) setTimeRemaining(auctionData.timeLeft);
        if (auctionData.auctionType) setActiveMode(auctionData.auctionType);
        if (auctionData.hasJoined || autoJoinedFlag) setHasJoinedLuckyDraw(true);
        else setHasJoinedLuckyDraw(false);
      }
    } catch {
      active = false;
    }

    if (active) {
      setAuctionPhase(phase);
      setIsAuctionActive(phase === 'active');
      setSelectedGroup(group);
      setShowNotActiveModal(false);
    } else {
      setIsAuctionActive(false);
      setSelectedGroup(null);
      setShowNotActiveModal(true);
    }
  }, []);

  // Auto-enter group when navigated from GlobalAuctionModal
  useEffect(() => {
    const qGroupId = searchParams.get('groupId');
    const qType = searchParams.get('auctionType');
    const qJoined = searchParams.get('joined') === '1';
    if (qGroupId && userGroups.length > 0) {
      const matched = userGroups.find(g => String(g.id) === String(qGroupId));
      if (matched) {
        if (qType) setActiveMode(qType);
        handleGroupSelect(matched, qJoined);
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, userGroups, handleGroupSelect, setSearchParams]);

  // 3. WebSocket Realtime Engine
  useEffect(() => {
    const activeTarget = selectedGroup || targetGroupForModal;
    if (!activeTarget) return;

    let cleanupFns = [];
    const token = localStorage.getItem('accessToken');
    const userId = currentUserId;

    if (!token || !userId) return;

    AuctionWebSocketService.connect(token, userId, 'user')
      .then(() => {
        if (activeTarget.id) {
          AuctionWebSocketService.checkEligibility(activeTarget.id);
        }

        const unsubStart = AuctionWebSocketService.on('auction_started', (data) => {
          if (!data.groupId || String(data.groupId) === String(activeTarget.id)) {
            setAuctionPhase('active');
            setIsAuctionActive(true);
            setShowNotActiveModal(false);
            setSelectedGroup(activeTarget);
            if (data.initialAmount) setLiveAmount(data.initialAmount);
            if (data.remainingTime !== undefined) setTimeRemaining(data.remainingTime);
            else if (data.duration) setTimeRemaining(data.duration);

            if (Array.isArray(data.bids)) {
              const formattedBids = data.bids.map((b) => ({
                id: b.userId,
                name: b.userName || `Member #${b.userId}`,
                bid: Number(b.amount || b.bidAmount),
                bidTime: new Date(b.timestamp || Date.now()),
                avatar: (b.userName || 'MB').substring(0, 2).toUpperCase(),
                isMe: String(b.userId) === String(userId),
              }));
              setAllBids(formattedBids);
              setBidHistory(formattedBids);
              const myPrebid = formattedBids.find((b) => b.isMe);
              if (myPrebid) setMyBid(myPrebid.bid);
            }
          }
        });

        const unsubBid = AuctionWebSocketService.on('bid_placed', (data) => {
          const { userId: bUserId, userName, amount, timestamp, antiSnipingExtended, newRemainingTime } = data;
          const bidVal = Number(amount || data.bidAmount);

          if (antiSnipingExtended) {
            setAntiSnipingAlert('+30s Anti-Sniping Extension Activated!');
            setTimeout(() => setAntiSnipingAlert(null), 6000);
            if (newRemainingTime !== undefined) {
              setTimeRemaining(newRemainingTime);
            }
          }

          const newBidItem = {
            id: bUserId,
            name: userName || `Member #${bUserId}`,
            bid: bidVal,
            bidTime: new Date(timestamp || Date.now()),
            avatar: (userName || 'MB').substring(0, 2).toUpperCase(),
            isMe: String(bUserId) === String(userId),
          };

          setActiveParticipantsList((prev) => {
            if (!prev.some((p) => String(p.id) === String(bUserId))) {
              return [...prev, { id: bUserId, name: newBidItem.name, avatar: newBidItem.avatar }];
            }
            return prev;
          });

          setBidHistory((prev) => [newBidItem, ...prev]);

          setAllBids((prev) => {
            const filtered = prev.filter((b) => String(b.id) !== String(bUserId));
            return [...filtered, newBidItem];
          });

          setLiveAmount(bidVal);

          if (String(bUserId) === String(userId)) {
            setMyBid(bidVal);
          }
        });

        const unsubTime = AuctionWebSocketService.on('time_update', (data) => {
          if (data.remainingTime !== undefined) {
            setTimeRemaining(data.remainingTime);
          }
        });

        const unsubDice = AuctionWebSocketService.on('dice_rolling', (data) => {
          if (!data.groupId || String(data.groupId) === String(activeTarget.id)) {
            setActiveMode('random');
            setIsAuctionActive(true);
            setIsDiceRolling(true);
            const durationSec = Math.floor((Number(data.duration) || 30000) / 1000);
            setRollTimer(durationSec);
            if (data.initialAmount) setLiveAmount(data.initialAmount);

            const timerCountdown = setInterval(() => {
              setRollTimer((prev) => {
                if (prev <= 1) {
                  clearInterval(timerCountdown);
                  return 0;
                }
                return prev - 1;
              });
            }, 1000);

            setTimeout(() => {
              clearInterval(timerCountdown);
              setIsDiceRolling(false);
              const finalVal = data.finalValue || 1;
              setDiceValue(finalVal);
              const winObj = data.winner || { name: `Lucky Winner #${finalVal}` };
              setLuckyDrawWinner(winObj);
              setAuctionWinner({
                id: winObj.userId || winObj.id,
                name: winObj.name || winObj.userName || `Lucky Winner #${finalVal}`,
                bid: Number(data.initialAmount) || liveAmount || initialPoolAmount,
                avatar: (winObj.name || winObj.userName || 'LW').substring(0, 2).toUpperCase(),
              });
              setTimeout(() => {
                setShowWinnerModal(true);
              }, 800);
            }, Number(data.duration) || 30000);
          }
        });

        const unsubReset = AuctionWebSocketService.on('auction_reset', (data) => {
          if (!data?.groupId || String(data.groupId) === String(activeTarget.id)) {
            setIsAuctionActive(false);
            setAuctionPhase('setup');
            setIsDiceRolling(false);
            setAllBids([]);
            setBidHistory([]);
            setMyBid(0);
            setLuckyDrawWinner(null);
            setShowWinnerModal(false);
            setHasJoinedLuckyDraw(false);
          }
        });

        const unsubEnd = AuctionWebSocketService.on('auction_ended', (data) => {
          setIsAuctionActive(false);
          setIsDiceRolling(false);
          const { winner: winData, summary } = data;
          if (summary) setAuctionSummary(summary);
          if (winData) {
            setAuctionWinner({
              id: winData.userId,
              name: winData.userName || winData.name || 'Winning Member',
              bid: winData.amount || winData.bid || getCurrentLowestBid(),
              avatar: (winData.userName || winData.name || 'WN').substring(0, 2).toUpperCase(),
            });
          }
          setShowWinnerModal(true);
        });

        const unsubElig = AuctionWebSocketService.on('eligibility_status', (data) => {
          setEligibility({
            checked: true,
            isEligible: Boolean(data.isEligible),
            reason: data.reason || '',
          });
        });

        const unsubAutoBid = AuctionWebSocketService.on('auto_bid_status', (data) => {
          setAutoBidActive(Boolean(data.enabled));
          if (data.enabled) {
            setActiveAutoBidFloor(data.floorAmount);
          } else {
            setActiveAutoBidFloor(null);
          }
        });

        const unsubParts = AuctionWebSocketService.on('participants_updated', (data) => {
          if (Array.isArray(data.participants)) {
            setActiveParticipantsList(
              data.participants.map((p) => ({
                id: p.userId,
                name: p.userName || 'Member',
                avatar: (p.userName || 'MB').substring(0, 2).toUpperCase(),
              }))
            );
          }
        });

        cleanupFns = [unsubStart, unsubBid, unsubTime, unsubDice, unsubReset, unsubEnd, unsubElig, unsubAutoBid, unsubParts];
      })
      .catch((err) => console.log('Auction WS error:', err));

    return () => {
      cleanupFns.forEach((fn) => typeof fn === 'function' && fn());
    };
  }, [selectedGroup, targetGroupForModal, currentUserId, getCurrentLowestBid]);

  // Submit Bid
  const handlePlaceBid = async (customAmount = null) => {
    if (isSubmittingBid) return;

    if (!eligibility.isEligible && eligibility.checked) {
      notifyRoom('error', `${t('Not Eligible')}: ${eligibility.reason || t('You cannot place bids in this group.')}`);
      return;
    }

    const targetBid = Number(customAmount !== null ? customAmount : bidInput);
    if (!targetBid || isNaN(targetBid) || targetBid <= 0) {
      notifyRoom('error', t('Please enter a valid bid amount.'));
      return;
    }

    const currentLowest = getCurrentLowestBid();
    if (targetBid > currentLowest - 500) {
      notifyRoom(
        'error',
        t('Your bid must be at least ₹500 lower than {current} (Max allowed: {max}).', {
          current: formatINR(currentLowest),
          max: formatINR(currentLowest - 500),
        })
      );
      return;
    }

    if (targetBid % 100 !== 0) {
      notifyRoom('error', t('Bid amount must be entered in multiples of ₹100.'));
      return;
    }

    setIsSubmittingBid(true);
    try {
      const idempotencyKey = `${currentUserId || 'u'}-${selectedGroup?.id}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

      AuctionWebSocketService.placeBid(selectedGroup.id, targetBid, idempotencyKey);
      setBidInput('');
      notifyRoom('success', t('Bid of {amount} submitted to the floor.', { amount: formatINR(targetBid) }));
    } catch (err) {
      console.error('Place bid error:', err);
      notifyRoom('error', t('Failed to place bid. Please try again.'));
    } finally {
      setIsSubmittingBid(false);
    }
  };

  const handleQuickDecrement = (decrement) => {
    const currentLowest = getCurrentLowestBid();
    const newBid = Math.max(0, currentLowest - decrement);
    setBidInput(String(newBid));
    handlePlaceBid(newBid);
  };

  const handleToggleAutoBid = () => {
    if (!eligibility.isEligible && eligibility.checked) {
      notifyRoom('error', eligibility.reason || t('You are not eligible to configure auto-bid.'));
      return;
    }
    if (autoBidActive) {
      AuctionWebSocketService.setAutoBid(selectedGroup.id, 0, false);
      setAutoBidActive(false);
      setActiveAutoBidFloor(null);
      notifyRoom('info', t('Auto-bid disabled for this session.'));
    } else {
      setAutoBidError('');
      setShowAutoBidModal(true);
    }
  };

  const handleSaveAutoBid = () => {
    const floor = parseFloat(autoBidFloor);
    if (isNaN(floor) || floor <= 0) {
      setAutoBidError(t('Please enter a valid floor prize amount.'));
      return;
    }
    const currentLowest = getCurrentLowestBid();
    if (floor >= currentLowest) {
      setAutoBidError(t('Floor amount must be lower than the current lowest bid ({current}).', { current: formatINR(currentLowest) }));
      return;
    }
    AuctionWebSocketService.setAutoBid(selectedGroup.id, floor, true);
    setShowAutoBidModal(false);
    setAutoBidError('');
    setAutoBidFloor('');
    notifyRoom('success', t('Auto-bid armed with floor limit {floor}.', { floor: formatINR(floor) }));
  };

  const handleJoinLuckyDraw = () => {
    if (hasJoinedLuckyDraw || isDiceRolling) return;
    try {
      AuctionWebSocketService.joinAuction(selectedGroup.id, currentUserId);
      makeRequest('/user/auctions/respond', {
        method: 'POST',
        body: JSON.stringify({ groupId: selectedGroup.id, status: 'joined' }),
      }).catch(() => {});
      setHasJoinedLuckyDraw(true);
      notifyRoom('success', t('Participation confirmed. Waiting for admin to begin.'));
    } catch (e) {
      console.error(e);
    }
  };

  const handleBackToGroupList = () => {
    setSelectedGroup(null);
    setActiveMode('betting');
    setRoomNotice(null);
    setShowEligibilityInfo(false);
  };

  const filteredGroups = useMemo(() => {
    const q = schemeSearch.trim().toLowerCase();
    return userGroups.filter((group) => {
      const isPaid = ['completed', 'paid'].includes(String(group.status || '').toLowerCase());
      if (schemeFilter === 'active' && isPaid) return false;
      if (schemeFilter === 'completed' && !isPaid) return false;
      if (!q) return true;
      return String(group.name || '').toLowerCase().includes(q) || String(group.id || '').includes(q);
    });
  }, [userGroups, schemeFilter, schemeSearch]);

  const activeSchemesCount = useMemo(
    () => userGroups.filter((g) => !['completed', 'paid'].includes(String(g.status || '').toLowerCase())).length,
    [userGroups]
  );
  const completedSchemesCount = useMemo(
    () => userGroups.filter((g) => ['completed', 'paid'].includes(String(g.status || '').toLowerCase())).length,
    [userGroups]
  );

  // ══════════════════════════════════════════════════════════════
  // RENDER VIEW 1: EXECUTIVE SCHEME SELECTION (No top banner card)
  // ══════════════════════════════════════════════════════════════
  if (!selectedGroup) {
    return (
      <div className="ua-container">
        {/* Compact Filter + Search Toolbar (No bulky header card) */}
        {!loadingGroups && userGroups.length > 0 && (
          <div className="ua-toolbar-row">
            <div className="ua-filter-pills" role="tablist" aria-label={t('Filter enrolled chit schemes')}>
              <button
                type="button"
                role="tab"
                aria-selected={schemeFilter === 'all'}
                className={`ua-filter-pill ${schemeFilter === 'all' ? 'active' : ''}`}
                onClick={() => setSchemeFilter('all')}
              >
                {t('All Schemes')} ({userGroups.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={schemeFilter === 'active'}
                className={`ua-filter-pill ${schemeFilter === 'active' ? 'active' : ''}`}
                onClick={() => setSchemeFilter('active')}
              >
                {t('Active')} ({activeSchemesCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={schemeFilter === 'completed'}
                className={`ua-filter-pill ${schemeFilter === 'completed' ? 'active' : ''}`}
                onClick={() => setSchemeFilter('completed')}
              >
                {t('Completed')} ({completedSchemesCount})
              </button>
            </div>

            <div className="ua-toolbar-actions">
              <div className="ua-search-wrap">
                <Search size={14} className="ua-search-icon" />
                <input
                  type="text"
                  className="ua-search-input"
                  placeholder={t('Search enrolled scheme...')}
                  value={schemeSearch}
                  onChange={(e) => setSchemeSearch(e.target.value)}
                />
                {schemeSearch && (
                  <button
                    type="button"
                    className="ua-search-clear"
                    onClick={() => setSchemeSearch('')}
                    aria-label={t('Clear search')}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <button
                type="button"
                className="ua-refresh-btn"
                onClick={fetchUserGroups}
                disabled={loadingGroups}
                title={t('Refresh enrolled schemes')}
              >
                <RefreshCw size={14} className={loadingGroups ? 'ua-spin' : ''} />
                <span>{t('Refresh')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Content Body */}
        {loadingGroups ? (
          <div className="ua-skeleton-list">
            {[1, 2, 3].map((n) => (
              <div key={n} className="ua-card-skeleton">
                <div className="ua-sk-top">
                  <div className="ua-sk-box title" />
                  <div className="ua-sk-box badge" />
                </div>
                <div className="ua-sk-box grid" />
                <div className="ua-sk-box line" />
                <div className="ua-sk-row">
                  <div className="ua-sk-box half" />
                  <div className="ua-sk-box half" />
                </div>
              </div>
            ))}
          </div>
        ) : userGroups.length === 0 ? (
          <div className="ua-empty-card">
            <div className="ua-empty-icon-wrap">
              <Landmark size={28} />
            </div>
            <h3>{t('No Chit Groups Enrolled')}</h3>
            <p>{t('You have not joined any active chit schemes yet to participate in monthly live auctions.')}</p>
            <a href="/user/join-group" className="ua-btn-primary">
              {t('Join a Chit Group')}
            </a>
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="ua-empty-card">
            <div className="ua-empty-icon-wrap">
              <Search size={24} />
            </div>
            <h3>{t('No Matching Schemes')}</h3>
            <p>{t('No enrolled chit schemes match your current filter or search query.')}</p>
            <button
              type="button"
              className="ua-btn-primary"
              onClick={() => {
                setSchemeFilter('all');
                setSchemeSearch('');
              }}
            >
              {t('Reset Filters')}
            </button>
          </div>
        ) : (
          <div className="ua-schemes-grid">
            {filteredGroups.map((group) => {
              const totalMonths = Number(group.totalCycles) || 20;
              const currentMonth = Number(group.completedCycles) || 1;
              const progressPercent = Math.min(100, Math.max(0, Math.round((currentMonth / totalMonths) * 100)));
              const poolValue = Number(group.groupAmount) || 100000;
              const monthlyShare = Number(group.monthlyAmount) || Math.round(poolValue / totalMonths);
              const userPaid = Number(group.collectedAmount) || 0;
              const isPaid = ['completed', 'paid'].includes(String(group.status || '').toLowerCase());
              const formattedDue = group.nextDueDate ? formatDate(group.nextDueDate) : t('Standard Schedule');

              return (
                <div
                  key={group.id}
                  className="ua-scheme-card"
                  onClick={() => handleGroupSelect(group)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleGroupSelect(group);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                >
                  {/* Card Header */}
                  <div className="ua-card-header">
                    <div className="ua-card-header-left">
                      <h3 className="ua-card-title">{group.name}</h3>
                      <div className="ua-card-badges-row">
                        <span className={`ua-status-pill ${isPaid ? 'completed' : 'active'}`}>
                          <span className="ua-status-dot" />
                          {isPaid ? t('COMPLETED') : t('ACTIVE')}
                        </span>
                        <span className="ua-cycle-pill">
                          <Calendar size={11} />
                          {t('Cycle {cur} of {total}', { cur: currentMonth, total: totalMonths })}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="ua-card-arrow-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleGroupSelect(group);
                      }}
                      aria-label={`Enter ${group.name} auction floor`}
                    >
                      <ChevronRight size={17} />
                    </button>
                  </div>

                  {/* Uniform 2x2 Executive Financial Matrix */}
                  <div className="ua-metrics-box">
                    <div className="ua-metric-item">
                      <span className="ua-metric-lbl">
                        <Landmark size={12} />
                        {t('Chit Value')}
                      </span>
                      <strong className="ua-metric-val">{formatINR(poolValue)}</strong>
                    </div>

                    <div className="ua-metric-item">
                      <span className="ua-metric-lbl">
                        <CircleDollarSign size={12} />
                        {t('Monthly Share')}
                      </span>
                      <strong className="ua-metric-val">{formatINR(monthlyShare)}{t('/mo')}</strong>
                    </div>

                    <div className="ua-metric-item">
                      <span className="ua-metric-lbl">
                        <Users size={12} />
                        {t('Subscribers')}
                      </span>
                      <strong className="ua-metric-val">{group.totalMembers} {t('Members')}</strong>
                    </div>

                    <div className="ua-metric-item">
                      <span className="ua-metric-lbl">
                        <CheckCircle2 size={12} className="ua-emerald-icon" />
                        {t('Total Paid')}
                      </span>
                      <strong className="ua-metric-val emerald">{formatINR(userPaid)}</strong>
                    </div>
                  </div>

                  {/* Cycle Progress */}
                  <div className="ua-progress-section">
                    <div className="ua-progress-header">
                      <span>{t('Cycle Progress')}</span>
                      <strong>{t('{pct}% Complete', { pct: progressPercent })}</strong>
                    </div>
                    <div className="ua-progress-track">
                      <div
                        className={`ua-progress-fill ${isPaid ? 'completed' : ''}`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="ua-card-footer">
                    <span className="ua-due-info">
                      {t('Next Due:')} <strong>{formattedDue}</strong>
                    </span>
                    <span className="ua-enter-cta">
                      {t('Enter Auction')} <ChevronRight size={14} />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            AUCTION NOT ACTIVE / STANDBY MODAL
           ══════════════════════════════════════════════════════════ */}
        {showNotActiveModal && targetGroupForModal && !isAuctionActive && (
          <div
            className="ua-modal-overlay"
            onClick={() => {
              setShowNotActiveModal(false);
              setTargetGroupForModal(null);
            }}
          >
            <div className="ua-modal-not-active" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="ua-modal-close-x"
                aria-label={t('Close dialog')}
                onClick={() => {
                  setShowNotActiveModal(false);
                  setTargetGroupForModal(null);
                }}
              >
                <X size={16} />
              </button>

              <div className="ua-na-icon-circle">
                <Gavel size={24} />
              </div>

              <div className="ua-na-badge-pill">
                <span className="ua-na-dot" />
                <span>{t('Auction Standby')}</span>
              </div>

              <h2 className="ua-na-title">{t('Auction Not Active')}</h2>

              <p className="ua-na-desc">
                {t('The live reverse auction for {group} is not open right now.', { group: targetGroupForModal?.name })}
              </p>

              <p className="ua-na-subtext">
                {t("Entry opens automatically once the administrator initiates this month's auction session.")}
              </p>

              <button
                type="button"
                className="ua-btn-na-ok"
                onClick={() => {
                  setShowNotActiveModal(false);
                  setTargetGroupForModal(null);
                }}
              >
                {t('Understood')}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════
  // RENDER VIEW 2: EXECUTIVE LIVE AUCTION ROOM
  // ══════════════════════════════════════════════════════════════
  const effectiveLivePool = liveAmount !== null ? liveAmount : selectedGroup.groupAmount;

  return (
    <div className="ua-container">
      {/* Room Header Bar + Mode Switcher */}
      <div className="ua-room-topbar">
        <div className="ua-room-topbar-left">
          <button
            type="button"
            className="ua-btn-back"
            onClick={handleBackToGroupList}
          >
            <ArrowLeft size={15} />
            <span>{t('All Schemes')}</span>
          </button>

          <div className="ua-room-identity">
            <div className="ua-room-title-row">
              <h2 className="ua-room-group-name">{selectedGroup.name}</h2>
              <span className={`ua-room-status-pill ${isAuctionActive ? 'live' : 'setup'}`}>
                <span className="ua-room-status-dot" />
                {isAuctionActive ? t('Live Floor') : t('Standby Setup')}
              </span>
            </div>
            <span className="ua-room-sub-meta">
              {t('Cycle {cur} of {total}', { cur: selectedGroup.completedCycles || 1, total: selectedGroup.totalCycles || 20 })} · {t('Room')} #{selectedGroup.id}
            </span>
          </div>
        </div>

        <div className="ua-room-topbar-right">
          <div className="ua-room-cash-badge">
            <Coins size={15} />
            <span>{t('Prize Pot')}:</span>
            <strong>{formatINR(effectiveLivePool)}</strong>
          </div>

          <div className="ua-mode-tabs-container" role="tablist" aria-label={t('Auction mode')}>
            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'betting'}
              className={`ua-mode-tab ${activeMode === 'betting' ? 'active' : ''}`}
              onClick={() => setActiveMode('betting')}
            >
              <Gavel size={14} />
              <span>{t('Betting Auction')}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeMode === 'random'}
              className={`ua-mode-tab ${activeMode === 'random' ? 'active' : ''}`}
              onClick={() => setActiveMode('random')}
            >
              <Sparkles size={14} />
              <span>{t('Random Draw')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Room Feedback Toast Banner (Replaces native alert popups) */}
      {roomNotice && (
        <div className={`ua-room-notice ${roomNotice.type}`}>
          <div className="ua-rn-content">
            {roomNotice.type === 'error' ? (
              <AlertCircle size={16} />
            ) : roomNotice.type === 'success' ? (
              <CheckCircle2 size={16} />
            ) : (
              <Info size={16} />
            )}
            <span>{roomNotice.text}</span>
          </div>
          <button
            type="button"
            className="ua-rn-close"
            onClick={() => setRoomNotice(null)}
            aria-label={t('Dismiss notice')}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* TAB 1: BETTING AUCTION */}
      {activeMode === 'betting' ? (
        <div className="ua-betting-shell">
          {auctionPhase === 'setup' && !isAuctionActive && (
            <div className={`ua-approval-banner ${hasJoinedLuckyDraw ? 'approved' : 'pending'}`}>
              <div className="ua-approval-left">
                <div className="ua-approval-icon">
                  {hasJoinedLuckyDraw ? <CheckCircle2 size={18} /> : <Clock size={18} />}
                </div>
                <div>
                  <div className="ua-approval-title">
                    {hasJoinedLuckyDraw
                      ? t('Participation Confirmed — Awaiting Admin Start')
                      : t('Auction Participation Approval Required')}
                  </div>
                  <div className="ua-approval-sub">
                    {hasJoinedLuckyDraw
                      ? t('You will enter live reverse bidding automatically once the administrator opens the floor.')
                      : t('Confirm your readiness below so the administrator can initiate the live bidding clock.')}
                  </div>
                </div>
              </div>
              {!hasJoinedLuckyDraw && (
                <button
                  type="button"
                  className="ua-btn-approve-join"
                  onClick={handleJoinLuckyDraw}
                >
                  <Check size={15} />
                  <span>{t('Approve & Join')}</span>
                </button>
              )}
            </div>
          )}

          {antiSnipingAlert && (
            <div className="ua-anti-sniping-banner">
              <Zap size={16} />
              <span>{t(antiSnipingAlert)}</span>
            </div>
          )}

          {eligibility.checked && (
            <button
              type="button"
              className={`ua-eligibility-card ${eligibility.isEligible ? 'eligible' : 'ineligible'}`}
              onClick={() => setShowEligibilityInfo((prev) => !prev)}
            >
              <div className="ua-elig-main">
                <div className="ua-elig-left">
                  {eligibility.isEligible ? (
                    <ShieldCheck size={16} />
                  ) : (
                    <AlertCircle size={16} />
                  )}
                  <span>
                    {eligibility.isEligible ? t('Verified Eligible to Bid') : t('Bidding Restricted for Account')}
                  </span>
                </div>
                <span className="ua-elig-toggle-hint">
                  <Info size={14} />
                  <span>{showEligibilityInfo ? t('Hide Details') : t('Details')}</span>
                </span>
              </div>
              {showEligibilityInfo && (
                <div className="ua-elig-detail">
                  {eligibility.isEligible
                    ? t('Your installments and account standing are verified. You hold full clearance to submit bids in this cycle.')
                    : eligibility.reason || t('Bidding clearance is restricted for this group.')}
                </div>
              )}
            </button>
          )}

          {/* 2-Column Executive Trading Floor */}
          <div className="ua-betting-grid">
            {/* LEFT: Clock, Lowest Bid & Bid Submission */}
            <div className="ua-betting-primary">
              <div className="ua-metrics-two-col">
                <div className={`ua-timer-card ${timeRemaining < 60 ? 'urgent' : ''}`}>
                  <div className="ua-card-kicker">
                    <Clock size={14} />
                    <span>{t('Remaining Time')}</span>
                  </div>
                  <div className={`ua-timer-digits ${timeRemaining < 60 ? 'warning' : ''}`}>
                    {formatTime(timeRemaining)}
                  </div>
                  <div className="ua-timer-sub-row">
                    <span className="ua-clock-dot" />
                    <span>{t('Server-Synced Clock')}</span>
                  </div>
                  {timeRemaining <= 30 && (
                    <div className="ua-sniping-notice-badge">
                      <ShieldCheck size={11} />
                      <span>{t('Anti-sniping: bids <30s add +30s')}</span>
                    </div>
                  )}
                </div>

                <div className="ua-lowest-bid-card">
                  <div className="ua-lb-header">
                    <Trophy size={14} className="ua-trophy-icon" />
                    <span>{t('Current Lowest Prize Bid')}</span>
                  </div>
                  <div className="ua-lb-amount">{formatINR(getCurrentLowestBid())}</div>
                  <div className="ua-lb-meta">
                    {myBid > 0 ? (
                      <span className="ua-my-bid-pill active">
                        {t('Your best:')} <strong>{formatINR(myBid)}</strong>
                      </span>
                    ) : (
                      <span className="ua-my-bid-pill">{t('No personal bid yet')}</span>
                    )}
                    {activeAutoBidFloor && (
                      <span className="ua-autobid-floor-badge">
                        <Bot size={11} />
                        {t('Floor')}: {formatINR(activeAutoBidFloor)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="ua-bidding-card">
                <div className="ua-bidding-top">
                  <div>
                    <h3 className="ua-bidding-title">{t('Place Reverse Bid')}</h3>
                    <span className="ua-bidding-subtitle">
                      {t('Enter a lower prize amount to win this cycle')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`ua-btn-autobid-toggle ${autoBidActive ? 'active' : ''}`}
                    onClick={handleToggleAutoBid}
                  >
                    <Bot size={14} />
                    <span>{autoBidActive ? t('Auto-Bid ON') : t('Setup Auto-Bid')}</span>
                  </button>
                </div>

                <div className="ua-bid-input-container">
                  <span className="ua-currency-sym">₹</span>
                  <input
                    type="number"
                    className="ua-bid-text-input"
                    placeholder={`${t('Max')} ${formatINR(Math.max(0, getCurrentLowestBid() - 500))}`}
                    value={bidInput}
                    onChange={(e) => setBidInput(e.target.value)}
                    disabled={isSubmittingBid || !eligibility.isEligible}
                  />
                </div>

                <div className="ua-quick-bid-buttons">
                  <button
                    type="button"
                    className="ua-quick-btn"
                    onClick={() => handleQuickDecrement(1000)}
                    disabled={isSubmittingBid || !eligibility.isEligible}
                  >
                    −₹1,000
                  </button>
                  <button
                    type="button"
                    className="ua-quick-btn"
                    onClick={() => handleQuickDecrement(5000)}
                    disabled={isSubmittingBid || !eligibility.isEligible}
                  >
                    −₹5,000
                  </button>
                  <button
                    type="button"
                    className="ua-quick-btn"
                    onClick={() => handleQuickDecrement(10000)}
                    disabled={isSubmittingBid || !eligibility.isEligible}
                  >
                    −₹10,000
                  </button>
                </div>

                <button
                  type="button"
                  className="ua-btn-submit-bid"
                  onClick={() => handlePlaceBid()}
                  disabled={isSubmittingBid || !eligibility.isEligible || !bidInput}
                >
                  {isSubmittingBid ? (
                    <>
                      <Loader2 size={16} className="ua-spin" />
                      <span>{t('Submitting Bid...')}</span>
                    </>
                  ) : (
                    <>
                      <Gavel size={16} />
                      <span>{t('Submit Bid')}</span>
                    </>
                  )}
                </button>

                <div className="ua-bid-rule-hint">
                  {t('Minimum decrement ₹500 · Bids must be in multiples of ₹100')}
                </div>
              </div>
            </div>

            {/* RIGHT: Order Book / History / Enrolled Subscribers */}
            <div className="ua-subtabs-card">
              <div className="ua-subtabs-nav">
                <button
                  type="button"
                  className={`ua-subtab-btn ${bettingTab === 'leaderboard' ? 'active' : ''}`}
                  onClick={() => setBettingTab('leaderboard')}
                >
                  <Trophy size={13} />
                  <span>{t('Leaderboard')} ({allBids.length})</span>
                </button>

                <button
                  type="button"
                  className={`ua-subtab-btn ${bettingTab === 'history' ? 'active' : ''}`}
                  onClick={() => setBettingTab('history')}
                >
                  <History size={13} />
                  <span>{t('History')} ({bidHistory.length})</span>
                </button>

                <button
                  type="button"
                  className={`ua-subtab-btn ${bettingTab === 'members' ? 'active' : ''}`}
                  onClick={() => setBettingTab('members')}
                >
                  <Users size={13} />
                  <span>{t('Members')} ({activeParticipantsList.length || participants.length})</span>
                </button>
              </div>

              <div className="ua-subtabs-content">
                {bettingTab === 'leaderboard' && (
                  <>
                    {sortedBids.length === 0 ? (
                      <div className="ua-subtab-empty">
                        <Gavel size={26} />
                        <p>{t('No bids placed yet in this session')}</p>
                      </div>
                    ) : (
                      <div className="ua-leaderboard-list">
                        {sortedBids.map((item, idx) => (
                          <div
                            key={item.id ? `${item.id}-${idx}` : idx}
                            className={`ua-leader-row ${idx === 0 ? 'top-rank' : ''}`}
                          >
                            <div className="ua-lr-left">
                              <span className={`ua-rank-circle ${idx === 0 ? 'top' : ''}`}>
                                #{idx + 1}
                              </span>
                              <div className="ua-avatar-circle">{item.avatar}</div>
                              <div className="ua-lr-info">
                                <span className="ua-lr-name">{item.name}</span>
                                {item.isMe && <span className="ua-lr-me-tag">{t('Your bid')}</span>}
                              </div>
                            </div>

                            <div className="ua-lr-right">
                              <strong className="ua-lr-bid">{formatINR(item.bid)}</strong>
                              {idx === 0 && <Crown size={15} className="ua-crown-icon" />}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {bettingTab === 'history' && (
                  <>
                    {bidHistory.length === 0 ? (
                      <div className="ua-subtab-empty">
                        <Clock size={26} />
                        <p>{t('No bid history recorded yet')}</p>
                      </div>
                    ) : (
                      <div className="ua-history-list">
                        {bidHistory.map((item, idx) => {
                          const timeStr = item.bidTime
                            ? new Date(item.bidTime).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                              })
                            : '';
                          return (
                            <div key={idx} className="ua-history-row">
                              <div className="ua-hist-left">
                                <div className="ua-hist-chevron">
                                  <ChevronRight size={13} />
                                </div>
                                <div>
                                  <div className="ua-hist-name">
                                    {item.name} {item.isMe && <span className="ua-lr-me-tag">({t('You')})</span>}
                                  </div>
                                  <div className="ua-hist-time">{timeStr}</div>
                                </div>
                              </div>
                              <strong className="ua-hist-val">{formatINR(item.bid)}</strong>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {bettingTab === 'members' && (
                  <>
                    {(activeParticipantsList.length > 0 ? activeParticipantsList : participants).length === 0 ? (
                      <div className="ua-subtab-empty">
                        <Users size={26} />
                        <p>{t('No participants enrolled in this session')}</p>
                      </div>
                    ) : (
                      <div className="ua-members-list">
                        {(activeParticipantsList.length > 0 ? activeParticipantsList : participants).map((m, idx) => {
                          const name = m.name || m.userName || `${t('Member')} #${idx + 1}`;
                          const avatar = name.substring(0, 2).toUpperCase();
                          const hasBid = allBids.some((b) => String(b.id) === String(m.id || m.userId));

                          return (
                            <div key={m.id || idx} className="ua-member-row">
                              <div className="ua-mem-left">
                                <div className="ua-avatar-circle">{avatar}</div>
                                <div>
                                  <div className="ua-mem-name">{name}</div>
                                  <div className="ua-mem-role">{t('Registered Subscriber')}</div>
                                </div>
                              </div>

                              <span className={`ua-mem-badge ${hasBid ? 'active' : ''}`}>
                                {hasBid ? t('Bid Placed') : t('Observing')}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* TAB 2: RANDOM AUCTION (LUCKY DRAW) */
        <div className="ua-random-layout">
          <div className="ua-dice-arena-card">
            <div className="ua-dice-top-bar">
              <div>
                <h2 className="ua-dice-title">{t('Lucky Draw Floor')}</h2>
                <span className="ua-dice-subtitle">{t('Random verified draw among approved participants')}</span>
              </div>
              <span className="ua-dice-count-badge">
                <Users size={12} />
                {participants.length} {t('Enrolled')}
              </span>
            </div>

            {!isDiceRolling && !luckyDrawWinner && (
              <div className="ua-dice-waiting-badge">
                <Clock size={14} />
                <span>{t('Waiting for Admin to start the draw...')}</span>
              </div>
            )}

            {isDiceRolling && (
              <div className="ua-dice-rolling-badge">
                <Clock size={14} className="ua-spin" />
                <span>{t('Rolling in progress ({secs}s)...', { secs: rollTimer })}</span>
              </div>
            )}

            <div className="ua-dice-stage">
              <div className={`ua-cube ${isDiceRolling ? 'rolling' : ''} show-${diceValue}`}>
                <div className="ua-face ua-face-1"><DiceDots value={1} /></div>
                <div className="ua-face ua-face-2"><DiceDots value={2} /></div>
                <div className="ua-face ua-face-3"><DiceDots value={3} /></div>
                <div className="ua-face ua-face-4"><DiceDots value={4} /></div>
                <div className="ua-face ua-face-5"><DiceDots value={5} /></div>
                <div className="ua-face ua-face-6"><DiceDots value={6} /></div>
              </div>
            </div>

            {luckyDrawWinner && (
              <div className="ua-lucky-winner-reveal">
                <span className="ua-lw-label">{t('Winning Roll')}:</span>
                <div className="ua-lw-box">
                  <span className="ua-lw-num">{diceValue}</span>
                </div>
                <span className="ua-lw-name">
                  {luckyDrawWinner?.name || t('Lucky Participant')}
                </span>
              </div>
            )}

            {!hasJoinedLuckyDraw && !isDiceRolling && !luckyDrawWinner && (
              <button
                type="button"
                className="ua-btn-join-draw"
                onClick={handleJoinLuckyDraw}
              >
                <Sparkles size={15} />
                <span>{t('Join Lucky Draw')}</span>
              </button>
            )}

            {hasJoinedLuckyDraw && !isDiceRolling && !luckyDrawWinner && (
              <div className="ua-joined-confirmed-chip">
                <Check size={14} />
                <span>{t('Joined Successfully · Waiting for Admin Roll')}</span>
              </div>
            )}
          </div>

          <div className="ua-draw-participants-card">
            <div className="ua-dp-header">
              <h3 className="ua-dp-title">{t('Draw Participants')}</h3>
              <span className="ua-dp-count">{participants.length}</span>
            </div>
            <div className="ua-dp-grid">
              {(participants.length > 0 ? participants : Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: `${t('Member')} ${i + 1}` }))).map((p, idx) => {
                const name = p.name || `${t('Member')} ${idx + 1}`;
                const avatar = name.substring(0, 2).toUpperCase();
                return (
                  <div key={p.id || idx} className="ua-dp-item">
                    <span className="ua-dp-num-pill">{idx + 1}</span>
                    <div className="ua-avatar-circle">{avatar}</div>
                    <span className="ua-dp-name">{name.split(' ')[0]}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* AUTO-BID CONFIGURATION MODAL */}
      {showAutoBidModal && (
        <div className="ua-modal-overlay" onClick={() => setShowAutoBidModal(false)}>
          <div className="ua-autobid-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ua-ab-header">
              <div className="ua-ab-title-wrap">
                <div className="ua-ab-icon-box">
                  <Bot size={18} />
                </div>
                <h3 className="ua-ab-title">{t('Configure Auto-Bid')}</h3>
              </div>
              <button
                type="button"
                className="ua-modal-close-x inline"
                onClick={() => setShowAutoBidModal(false)}
                aria-label={t('Close auto-bid dialog')}
              >
                <X size={16} />
              </button>
            </div>

            <p className="ua-ab-desc">
              {t('Proxy bidding automatically counters incoming bids by ₹500 down to your specified floor limit.')}
            </p>

            <div className="ua-ab-field">
              <label>{t('Floor Prize Money (Minimum accepted)')}</label>
              <div className="ua-ab-input-wrap">
                <span className="ua-currency-sym">₹</span>
                <input
                  type="number"
                  placeholder={t('e.g. 75000')}
                  value={autoBidFloor}
                  onChange={(e) => {
                    setAutoBidFloor(e.target.value);
                    if (autoBidError) setAutoBidError('');
                  }}
                />
              </div>
              <span className="ua-ab-help">
                {t('Current lowest bid')}: <strong>{formatINR(getCurrentLowestBid())}</strong>
              </span>
              {autoBidError && (
                <div className="ua-ab-error">
                  <AlertCircle size={13} />
                  <span>{autoBidError}</span>
                </div>
              )}
            </div>

            <div className="ua-ab-actions">
              <button
                type="button"
                className="ua-btn-ab-cancel"
                onClick={() => setShowAutoBidModal(false)}
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                className="ua-btn-ab-save"
                onClick={handleSaveAutoBid}
              >
                {t('Activate Auto-Bid')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AUCTION CONCLUDED SUMMARY MODAL */}
      {showWinnerModal && (
        <div className="ua-modal-overlay" onClick={() => setShowWinnerModal(false)}>
          <div className="ua-winner-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ua-wm-header">
              <div className="ua-wm-trophy-badge">
                <Trophy size={28} />
              </div>
              <h2>{t('Auction Concluded')}</h2>
              <p className="ua-wm-winner-name">
                {t('Winner')}: {auctionWinner?.name || luckyDrawWinner?.name || t('Declared Member')}
              </p>
            </div>

            {(() => {
              const summary = auctionSummary || {
                chitValue: initialPoolAmount,
                winningBid: auctionWinner?.bid || initialPoolAmount,
                discountAmount: Math.max(0, initialPoolAmount - (auctionWinner?.bid || initialPoolAmount)),
                commission: Math.round(initialPoolAmount * 0.05),
                netDividendPool: Math.max(0, initialPoolAmount - (auctionWinner?.bid || initialPoolAmount) - Math.round(initialPoolAmount * 0.05)),
                totalMembers: selectedGroup?.totalMembers || 20,
                dividendPerMember: Math.round(Math.max(0, initialPoolAmount - (auctionWinner?.bid || initialPoolAmount) - Math.round(initialPoolAmount * 0.05)) / (selectedGroup?.totalMembers || 20)),
                nextInstallmentAmount: Math.max(0, Math.round(initialPoolAmount / (selectedGroup?.totalMembers || 20)) - Math.round(Math.max(0, initialPoolAmount - (auctionWinner?.bid || auctionWinner?.amount || initialPoolAmount) - Math.round(initialPoolAmount * 0.05)) / (selectedGroup?.totalMembers || 20))),
              };

              return (
                <div className="ua-wm-table-card">
                  <h4 className="ua-wm-table-title">{t('Financial Settlement Breakdown')}</h4>
                  <div className="ua-wm-row">
                    <span>{t('Total Chit Value')}</span>
                    <strong>{formatINR(summary.chitValue)}</strong>
                  </div>
                  <div className="ua-wm-row highlight-green">
                    <span>{t('Winning Prize Disbursal')}</span>
                    <strong>{formatINR(summary.winningBid)}</strong>
                  </div>
                  <div className="ua-wm-row">
                    <span>{t('Gross Dividend (Discount)')}</span>
                    <strong>{formatINR(summary.discountAmount)}</strong>
                  </div>
                  <div className="ua-wm-row">
                    <span>{t('Foreman Commission (5%)')}</span>
                    <strong>{formatINR(summary.commission)}</strong>
                  </div>
                  <div className="ua-wm-row highlight-dark">
                    <span>{t('Net Dividend Distributed')}</span>
                    <strong>{formatINR(summary.netDividendPool)}</strong>
                  </div>
                  <div className="ua-wm-row">
                    <span>{t('Dividend Per Subscriber')}</span>
                    <strong className="text-emerald">{formatINR(summary.dividendPerMember)}</strong>
                  </div>
                  <div className="ua-wm-row total">
                    <span>{t('Next Month Installment')}</span>
                    <strong>{formatINR(summary.nextInstallmentAmount)}</strong>
                  </div>
                </div>
              );
            })()}

            <button
              type="button"
              className="ua-btn-wm-close"
              onClick={() => {
                setShowWinnerModal(false);
                handleBackToGroupList();
              }}
            >
              {t('Close & Return to Schemes')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserAuction;
