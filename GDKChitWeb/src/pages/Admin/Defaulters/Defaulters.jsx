import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import Lottie from 'lottie-react';
import noFileAnimation from '../../../animation/no-file.json';
import {
  AlertTriangle as RiAlertLine,
  AlertOctagon as RiAlertOctagonLine,
  Search as RiSearchLine,
  RefreshCw as RiRefreshLine,
  Phone as RiPhoneLine,
  MessageSquare as RiMessageSquareLine,
  Clock as RiTimeLine,
  Check as RiCheckLine,
  ChevronRight as RiArrowRightSLine,
  X as RiCloseLine,
  Send as RiSendLine,
  Loader2 as RiLoaderLine,
  ExternalLink as RiExternalLinkLine,
  Wallet as RiWalletLine,
  ArrowUpDown as RiSortLine
} from 'lucide-react';
import './Defaulters.css';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';

const LottieComponent = Lottie.default || Lottie;

const WhatsAppIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#25D366"
      d="M12.04 2C6.52 2 2.03 6.49 2.03 12.01c0 1.764.46 3.488 1.334 5.006L2 22l5.122-1.343a9.98 9.98 0 0 0 4.918 1.285h.005c5.518 0 10.008-4.49 10.008-10.01 0-2.673-1.041-5.186-2.932-7.078A9.94 9.94 0 0 0 12.04 2z"
    />
    <path
      fill="#FFFFFF"
      d="M17.472 14.382c-.301-.15-1.782-.879-2.058-.98-.276-.1-.476-.15-.676.15-.2.3-.777.98-.952 1.18-.175.2-.351.225-.652.075-.301-.15-1.27-.468-2.42-1.494-.895-.799-1.5-1.786-1.675-2.086-.175-.301-.019-.463.132-.613.136-.135.301-.35.452-.526.15-.175.2-.3.301-.5.1-.2.05-.376-.025-.526-.075-.15-.677-1.631-.927-2.233-.244-.585-.492-.506-.677-.515-.175-.008-.376-.01-.577-.01-.2 0-.526.075-.802.375-.276.3-1.053 1.029-1.053 2.508 0 1.48 1.078 2.909 1.229 3.109.15.2 2.122 3.24 5.141 4.544.718.31 1.279.496 1.716.635.722.23 1.379.197 1.898.12.578-.087 1.782-.728 2.033-1.431.25-.703.25-1.306.175-1.432-.075-.125-.276-.2-.577-.35z"
    />
  </svg>
);

const DefaultersSkeleton = () => {
  const { t } = useLanguage();
  return (
    <div className="def-table-card skeleton-pulse">
      <div className="def-table-topbar">
        <div style={{ width: 180, height: 16, background: '#E2E7E2', borderRadius: 4 }} />
        <div style={{ width: 110, height: 28, background: '#E2E7E2', borderRadius: 6 }} />
      </div>
      <div className="def-table-wrapper">
        <table className="def-table">
          <thead>
            <tr>
              <th className="def-col-idx">#</th>
              <th>{t('Subscriber')}</th>
              <th>{t('Scheme & Cycle')}</th>
              <th>{t('Status & Due Date')}</th>
              <th className="def-col-amount">{t('Due Amount')}</th>
              <th className="def-col-action">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 5 }).map((_, i) => (
              <tr key={i} style={{ pointerEvents: 'none' }}>
                <td className="def-cell-idx">{i + 1}</td>
                <td>
                  <div className="def-member-cell">
                    <div style={{ width: 36, height: 36, background: '#E2E7E2', borderRadius: '50%' }} />
                    <div>
                      <div style={{ width: 120, height: 14, background: '#E2E7E2', borderRadius: 4, marginBottom: 6 }} />
                      <div style={{ width: 85, height: 10, background: '#E2E7E2', borderRadius: 4 }} />
                    </div>
                  </div>
                </td>
                <td>
                  <div style={{ width: 95, height: 14, background: '#E2E7E2', borderRadius: 4, marginBottom: 6 }} />
                  <div style={{ width: 70, height: 10, background: '#E2E7E2', borderRadius: 4 }} />
                </td>
                <td>
                  <div style={{ width: 68, height: 18, background: '#E2E7E2', borderRadius: 999, marginBottom: 6 }} />
                  <div style={{ width: 95, height: 10, background: '#E2E7E2', borderRadius: 4 }} />
                </td>
                <td className="def-amount-cell">
                  <div style={{ width: 72, height: 16, background: '#E2E7E2', borderRadius: 4, marginLeft: 'auto' }} />
                </td>
                <td className="def-action-cell">
                  <div style={{ width: 220, height: 32, background: '#E2E7E2', borderRadius: 8, marginLeft: 'auto' }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const Defaulters = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [defaulters, setDefaulters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('all'); // all, pending, overdue, critical
  const [sortBy, setSortBy] = useState('days'); // 'days' | 'amount'

  // Quick Accept Payment State
  const [acceptingItem, setAcceptingItem] = useState(null);
  const [acceptAmount, setAcceptAmount] = useState('');
  const [acceptNotes, setAcceptNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [isAccepting, setIsAccepting] = useState(false);

  // In-App Reminder Modal State
  const [reminderModalTarget, setReminderModalTarget] = useState(null);
  const [reminderMessage, setReminderMessage] = useState('');
  const [sendingReminder, setSendingReminder] = useState(false);
  const [notice, setNotice] = useState(null);

  const showToast = (msg, isError = false) => {
    setNotice({ msg, isError });
    setTimeout(() => setNotice(null), 4000);
  };

  const fetchDefaulters = async (showSpinner = true) => {
    try {
      if (showSpinner) setLoading(true);
      setError(null);
      const res = await makeRequest('/admin/collections/defaulters');
      const data = await safeJson(res);
      if (res.ok && data.success) {
        setDefaulters(data.data || []);
      } else {
        setError(data.message || 'Failed to fetch defaulters list');
      }
    } catch (err) {
      console.error(err);
      setError('A network error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDefaulters(false);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Quick Accept Payment Handler
  const handleConfirmPayment = async () => {
    if (!acceptingItem) return;
    const finalAmount = acceptAmount !== '' && !Number.isNaN(Number(acceptAmount))
      ? Number(acceptAmount)
      : Number(acceptingItem.amount);

    if (finalAmount <= 0) {
      showToast(t('Please enter a valid payment amount.'), true);
      return;
    }

    try {
      setIsAccepting(true);
      const res = await makeRequest('/admin/reports/payment-status', {
        method: 'POST',
        body: JSON.stringify({
          groupId: acceptingItem.group_id,
          userId: acceptingItem.user_id,
          month: acceptingItem.month,
          year: acceptingItem.year,
          status: 'paid',
          amount: finalAmount,
          dueDate: acceptingItem.due_date,
          paymentMethod: paymentMethod,
          notes: acceptNotes.trim() || undefined,
        })
      });

      const data = await safeJson(res);
      if (res.ok && data?.success) {
        showToast(t('Payment of {amount} accepted for {name}.', { amount: formatCurrency(finalAmount), name: acceptingItem.user_name }));
        setDefaulters(prev => prev.filter(d => d.id !== acceptingItem.id));
        setAcceptingItem(null);
        setAcceptAmount('');
        setAcceptNotes('');
      } else {
        showToast(data?.message || t('Failed to accept payment'), true);
      }
    } catch (err) {
      console.error('Payment acceptance failed:', err);
      showToast(t('Network error while processing payment. Please try again.'), true);
    } finally {
      setIsAccepting(false);
    }
  };

  // Reminder Modal
  const openReminderModal = (item) => {
    const defaultMsg = t(
      'Dear {name}, this is a gentle reminder from DK Chit Funds. Your monthly contribution of {amount} for {month} in "{group}" is currently {status}. Kindly complete your payment at the earliest.',
      {
        name: item.user_name,
        amount: formatCurrency(item.amount),
        month: item.monthName,
        group: item.group_name,
        status: t(String(item.status || 'pending').toUpperCase()),
      }
    );
    setReminderMessage(defaultMsg);
    setReminderModalTarget(item);
  };

  const handleSendInAppReminder = async () => {
    if (!reminderModalTarget || !reminderMessage.trim()) return;
    setSendingReminder(true);
    try {
      const roomRes = await makeRequest('/chats/privateRoom', {
        method: 'POST',
        body: JSON.stringify({ targetUserId: reminderModalTarget.user_id })
      });
      const roomData = await safeJson(roomRes);
      if (!roomRes.ok || !roomData?.success) {
        throw new Error(roomData?.message || t('Could not open chat room with user'));
      }

      const sendRes = await makeRequest('/chats/send', {
        method: 'POST',
        body: JSON.stringify({
          roomId: roomData.roomId,
          message: reminderMessage.trim()
        })
      });
      const sendData = await safeJson(sendRes);
      if (!sendRes.ok || !sendData?.success) {
        throw new Error(sendData?.message || t('Failed to send message'));
      }

      showToast(t('Reminder sent to {name} via Chat.', { name: reminderModalTarget.user_name }));
      setReminderModalTarget(null);
    } catch (err) {
      showToast(err.message || t('Failed to send in-app reminder'), true);
    } finally {
      setSendingReminder(false);
    }
  };

  const handleOpenDirectChat = async (item) => {
    try {
      const roomRes = await makeRequest('/chats/privateRoom', {
        method: 'POST',
        body: JSON.stringify({ targetUserId: item.user_id })
      });
      const roomData = await safeJson(roomRes);
      if (roomRes.ok && roomData?.success) {
        navigate('/admin/chat', {
          state: {
            chat: {
              chatId: roomData.roomId,
              chatName: item.user_name,
              isGroup: false,
              userId: item.user_id
            }
          }
        });
      } else {
        navigate('/admin/chat');
      }
    } catch {
      navigate('/admin/chat');
    }
  };

  // WhatsApp reminder with robust phone sanitization
  const handleWhatsApp = (phone, name, amount, groupName, monthName) => {
    if (!phone) {
      showToast(t('No phone number available for this subscriber.'), true);
      return;
    }
    let cleanPhone = phone.replace(/\D/g, '');
    cleanPhone = cleanPhone.replace(/^0+/, '');
    if (cleanPhone.length === 10) {
      cleanPhone = `91${cleanPhone}`;
    }
    const message = t(
      'Hello {name}, this is a gentle reminder from DK Chit Funds. Your payment of {amount} for {month} in group "{group}" is currently pending. Please make the payment at your earliest convenience. Thank you!',
      {
        name,
        amount: formatCurrency(amount),
        month: monthName,
        group: groupName,
      }
    );
    const encodedMessage = encodeURIComponent(message);
    window.open(`https://wa.me/${cleanPhone}?text=${encodedMessage}`, '_blank');
  };

  // Direct group inspection in Reports
  const handleInspectGroup = (item) => {
    navigate('/admin/reports', {
      state: {
        groupId: item.group_id,
        groupName: item.group_name
      }
    });
  };

  // Statistics calculation
  const stats = useMemo(() => {
    let totalOutstanding = 0;
    let pendingCount = 0;
    let pendingAmount = 0;
    let overdueCount = 0;
    let overdueAmount = 0;
    let criticalCount = 0;
    let criticalAmount = 0;

    defaulters.forEach(d => {
      const amt = Number(d.amount) || 0;
      totalOutstanding += amt;

      if (d.status === 'pending') {
        pendingCount += 1;
        pendingAmount += amt;
      } else if (d.status === 'overdue') {
        overdueCount += 1;
        overdueAmount += amt;
        if (d.days_overdue > 30) {
          criticalCount += 1;
          criticalAmount += amt;
        }
      }
    });

    return {
      totalCount: defaulters.length,
      totalOutstanding,
      pendingCount,
      pendingAmount,
      overdueCount,
      overdueAmount,
      criticalCount,
      criticalAmount
    };
  }, [defaulters]);

  // Filtering + Sorting
  const filteredDefaulters = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = defaulters.filter(d => {
      const matchesSearch =
        !q ||
        d.user_name?.toLowerCase().includes(q) ||
        d.group_name?.toLowerCase().includes(q) ||
        d.user_phone?.includes(q) ||
        d.monthName?.toLowerCase().includes(q);

      let matchesStatus = true;
      if (activeTab === 'pending') {
        matchesStatus = d.status === 'pending';
      } else if (activeTab === 'overdue') {
        matchesStatus = d.status === 'overdue';
      } else if (activeTab === 'critical') {
        matchesStatus = d.status === 'overdue' && d.days_overdue > 30;
      }

      return matchesSearch && matchesStatus;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'amount') {
        return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      }
      return (Number(b.days_overdue) || 0) - (Number(a.days_overdue) || 0);
    });
  }, [defaulters, searchQuery, activeTab, sortBy]);

  const TABS = [
    { key: 'all', label: t('All'), count: stats.totalCount },
    { key: 'pending', label: t('Pending'), count: stats.pendingCount },
    { key: 'overdue', label: t('Overdue'), count: stats.overdueCount },
    { key: 'critical', label: t('Critical >30d'), count: stats.criticalCount },
  ];

  return (
    <div className="def-page">
      {/* ── Top-Right Floating Toast ── */}
      {notice && (
        <div className={`def-toast ${notice.isError ? 'error' : ''}`} role="status">
          {notice.isError ? <RiAlertLine size={16} /> : <RiCheckLine size={16} />}
          <span>{notice.msg}</span>
        </div>
      )}

      {/* ── Page Filter & Search Bar ── */}
      <div className="def-toolbar-card">
        <div className="def-filter-bar" role="tablist" aria-label={t('Filter overdue dues')}>
          {TABS.map(tab => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`def-tab-btn ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => {
                setActiveTab(tab.key);
                setSearchQuery('');
              }}
            >
              <span>{tab.label}</span>
              <span className="def-tab-count">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="def-toolbar-right">
          <div className="def-search-wrap">
            <RiSearchLine className="def-search-icon" size={15} />
            <input
              type="text"
              className="def-search-input"
              placeholder={t('Search member, phone or group...')}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="def-search-clear"
                onClick={() => setSearchQuery('')}
                title={t('Clear search')}
                aria-label={t('Clear search')}
              >
                <RiCloseLine size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            className="def-refresh-btn"
            onClick={() => fetchDefaulters(true)}
            title={t('Refresh records')}
          >
            <RiRefreshLine size={14} className={loading ? 'spin-anim' : ''} />
            <span>{t('Refresh')}</span>
          </button>
        </div>
      </div>

      {/* ── Executive KPI Metric Cards ── */}
      <div className="def-stats-grid">
        <button
          type="button"
          className={`def-stat-card ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => setActiveTab('all')}
          title={t('Show all outstanding records')}
        >
          <div className="def-stat-icon-wrap forest">
            <RiWalletLine size={19} />
          </div>
          <div className="def-stat-info">
            <span className="def-stat-label">{t('Total Outstanding')}</span>
            <span className="def-stat-value">{formatCurrency(stats.totalOutstanding)}</span>
            <span className="def-stat-sub">{t('{count} total dues', { count: stats.totalCount })}</span>
          </div>
        </button>

        <button
          type="button"
          className={`def-stat-card ${activeTab === 'pending' ? 'active' : ''}`}
          onClick={() => setActiveTab('pending')}
          title={t('Filter current cycle pending dues')}
        >
          <div className="def-stat-icon-wrap slate">
            <RiTimeLine size={19} />
          </div>
          <div className="def-stat-info">
            <span className="def-stat-label">{t('Current Cycle')}</span>
            <span className="def-stat-value">{formatCurrency(stats.pendingAmount)}</span>
            <span className="def-stat-sub">{t('{count} pending dues', { count: stats.pendingCount })}</span>
          </div>
        </button>

        <button
          type="button"
          className={`def-stat-card ${activeTab === 'overdue' ? 'active' : ''}`}
          onClick={() => setActiveTab('overdue')}
          title={t('Filter overdue dues')}
        >
          <div className="def-stat-icon-wrap warn">
            <RiAlertLine size={19} />
          </div>
          <div className="def-stat-info">
            <span className="def-stat-label">{t('Overdue Dues')}</span>
            <span className="def-stat-value">{formatCurrency(stats.overdueAmount)}</span>
            <span className="def-stat-sub">{t('{count} overdue dues', { count: stats.overdueCount })}</span>
          </div>
        </button>

        <button
          type="button"
          className={`def-stat-card ${activeTab === 'critical' ? 'active' : ''}`}
          onClick={() => setActiveTab('critical')}
          title={t('Filter critical dues (>30d late)')}
        >
          <div className="def-stat-icon-wrap danger">
            <RiAlertOctagonLine size={19} />
          </div>
          <div className="def-stat-info">
            <span className="def-stat-label">{t('Critical (>30d Late)')}</span>
            <span className="def-stat-value">{formatCurrency(stats.criticalAmount)}</span>
            <span className="def-stat-sub">{t('{count} high-risk dues', { count: stats.criticalCount })}</span>
          </div>
        </button>
      </div>

      {/* ── Main Content Table / Empty / Error ── */}
      {loading ? (
        <DefaultersSkeleton />
      ) : error ? (
        <div className="def-table-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 340, textAlign: 'center', padding: '40px 20px' }}>
          <RiAlertLine size={42} color="#B91C1C" style={{ marginBottom: 12 }} />
          <h3 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 700, color: '#0B140E' }}>{t('Unable to Load Records')}</h3>
          <p style={{ margin: '0 0 16px', fontSize: 13, color: '#6B7A6E' }}>{t(error)}</p>
          <button type="button" className="def-refresh-btn" onClick={() => fetchDefaulters(true)}>
            <RiRefreshLine size={14} />
            <span>{t('Retry')}</span>
          </button>
        </div>
      ) : filteredDefaulters.length === 0 ? (
        <div className="def-table-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 360, textAlign: 'center', padding: '44px 20px' }}>
          <LottieComponent
            animationData={noFileAnimation}
            loop={true}
            style={{ width: 200, height: 200, marginBottom: 10 }}
          />
          <h3 style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 800, color: '#0B140E' }}>
            {t('All Caught Up!')}
          </h3>
          <p style={{ margin: 0, fontSize: 13, color: '#6B7A6E', fontWeight: 500, maxWidth: 360 }}>
            {searchQuery ? t('No dues matched "{query}".', { query: searchQuery }) : t('There are no pending or overdue installments in this category.')}
          </p>
        </div>
      ) : (
        <div className="def-table-card">
          <div className="def-table-topbar">
            <div className="def-table-topbar-left">
              <h3 className="def-table-title">{t('Outstanding Installment Queue')}</h3>
              <span className="def-table-count-pill">
                {filteredDefaulters.length === 1 ? t('{count} Record', { count: filteredDefaulters.length }) : t('{count} Records', { count: filteredDefaulters.length })}
              </span>
            </div>
            <button
              type="button"
              className="def-sort-toggle"
              onClick={() => setSortBy(prev => (prev === 'days' ? 'amount' : 'days'))}
              title={t('Toggle sort order')}
            >
              <RiSortLine size={13} />
              <span>{t('Sort:')} {sortBy === 'days' ? t('Most Overdue First') : t('Highest Amount First')}</span>
            </button>
          </div>

          <div className="def-table-wrapper">
            <table className="def-table">
              <thead>
                <tr>
                  <th className="def-col-idx">#</th>
                  <th>{t('Subscriber')}</th>
                  <th>{t('Scheme & Cycle')}</th>
                  <th>{t('Status & Due Date')}</th>
                  <th className="def-col-amount">{t('Due Amount')}</th>
                  <th className="def-col-action">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredDefaulters.map((item, idx) => {
                  const isCritical = item.days_overdue > 30;
                  const statusClass = isCritical ? 'critical' : item.status;
                  const statusLabel = isCritical ? 'CRITICAL' : String(item.status || 'pending').toUpperCase();
                  return (
                    <tr key={item.id}>
                      <td className="def-cell-idx">{idx + 1}</td>
                      <td>
                        <div className="def-member-cell">
                          <div className="def-member-avatar">
                            {item.user_name ? item.user_name.charAt(0).toUpperCase() : '?'}
                          </div>
                          <div className="def-member-meta">
                            <span className="def-member-name">{item.user_name}</span>
                            <span className="def-member-phone">
                              <RiPhoneLine size={11} />
                              <span>{item.user_phone || t('No phone')}</span>
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <button
                            type="button"
                            className="def-group-link-btn"
                            onClick={() => handleInspectGroup(item)}
                            title={t('Open group collection report')}
                          >
                            <span>{item.group_name}</span>
                            <RiExternalLinkLine size={12} style={{ opacity: 0.55 }} />
                          </button>
                        </div>
                        <div className="def-month-lbl">{item.monthName}</div>
                      </td>
                      <td>
                        <span className={`def-badge ${statusClass}`}>
                          {isCritical ? (
                            <RiAlertOctagonLine size={11} />
                          ) : item.status === 'overdue' ? (
                            <RiAlertLine size={11} />
                          ) : (
                            <RiTimeLine size={11} />
                          )}
                          <span>{t(statusLabel)}</span>
                        </span>
                        <div className="def-due-date">
                          {formatDate(item.due_date)}
                          {item.days_overdue > 0 && (
                            <span className="def-days-late"> · {t('{days}d late', { days: item.days_overdue })}</span>
                          )}
                        </div>
                      </td>
                      <td className="def-amount-cell">
                        <strong className="def-amount">{formatCurrency(item.amount)}</strong>
                      </td>
                      <td className="def-action-cell">
                        <div className="def-action-group">
                          <button
                            type="button"
                            className="def-accept-btn"
                            onClick={() => {
                              setAcceptingItem(item);
                              setAcceptAmount(String(item.amount || ''));
                              setAcceptNotes('');
                            }}
                            title={t('Accept and Record Payment')}
                          >
                            <RiCheckLine size={14} />
                            <span>{t('Accept')}</span>
                          </button>

                          <button
                            type="button"
                            className="def-reminder-btn"
                            onClick={() => openReminderModal(item)}
                            title={t('Send In-App Chat Reminder')}
                          >
                            <RiMessageSquareLine size={13} />
                            <span>{t('Reminder')}</span>
                          </button>

                          <button
                            type="button"
                            className="def-icon-btn whatsapp"
                            onClick={() => handleWhatsApp(item.user_phone, item.user_name, item.amount, item.group_name, item.monthName)}
                            title={t('Send WhatsApp Reminder')}
                            aria-label={t('Send WhatsApp Reminder')}
                          >
                            <WhatsAppIcon size={17} />
                          </button>

                          <button
                            type="button"
                            className="def-icon-btn"
                            onClick={() => handleInspectGroup(item)}
                            title={t('View Group Collection Ledger')}
                            aria-label={t('View Group Collection Ledger')}
                          >
                            <RiArrowRightSLine size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Quick Accept Payment Confirmation Modal ── */}
      {acceptingItem && (
        <div className="def-modal-backdrop" onClick={() => !isAccepting && setAcceptingItem(null)}>
          <div className="def-modal-card" onClick={e => e.stopPropagation()}>
            <div className="def-modal-header">
              <div className="def-modal-title-wrap">
                <div className="def-modal-title-icon">
                  <RiCheckLine size={17} />
                </div>
                <div>
                  <h3 className="def-modal-title">{t('Record Installment Payment')}</h3>
                  <p className="def-modal-subtitle">{t('Confirm collected amount and update ledger')}</p>
                </div>
              </div>
              <button
                type="button"
                className="def-modal-close"
                onClick={() => !isAccepting && setAcceptingItem(null)}
                aria-label={t('Close')}
              >
                <RiCloseLine size={17} />
              </button>
            </div>

            <div className="def-modal-body">
              <div className="def-modal-summary">
                <div className="def-member-avatar" style={{ width: 42, height: 42, fontSize: 15 }}>
                  {acceptingItem.user_name?.charAt(0).toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h4 style={{ margin: 0, fontSize: 14.5, fontWeight: 700, color: '#0B140E' }}>
                    {acceptingItem.user_name}
                  </h4>
                  <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#6B7A6E' }}>
                    {acceptingItem.group_name} · {acceptingItem.monthName}
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: 11, color: '#6B7A6E', fontWeight: 600, display: 'block' }}>{t('Due Amount')}</span>
                  <strong style={{ fontSize: 16, color: '#1B3322', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                    {formatCurrency(acceptingItem.amount)}
                  </strong>
                </div>
              </div>

              <div>
                <label className="def-modal-label">{t('Amount Collected (₹)')}</label>
                <input
                  type="number"
                  className="def-modal-input"
                  style={{ fontWeight: 700 }}
                  value={acceptAmount}
                  onChange={e => setAcceptAmount(e.target.value)}
                  disabled={isAccepting}
                />
              </div>

              <div>
                <label className="def-modal-label">{t('Payment Method')}</label>
                <select
                  className="def-modal-input"
                  value={paymentMethod}
                  onChange={e => setPaymentMethod(e.target.value)}
                  disabled={isAccepting}
                >
                  <option value="cash">{t('Cash')}</option>
                  <option value="upi">{t('UPI / GPay / PhonePe')}</option>
                  <option value="bank_transfer">{t('Bank Transfer / NEFT')}</option>
                  <option value="cheque">{t('Cheque')}</option>
                </select>
              </div>

              <div>
                <label className="def-modal-label">{t('Admin Note / Waiver Remark (Optional)')}</label>
                <input
                  type="text"
                  className="def-modal-input"
                  value={acceptNotes}
                  onChange={e => setAcceptNotes(e.target.value)}
                  placeholder={t('e.g. Discount adjusted or late fee waived')}
                  disabled={isAccepting}
                />
              </div>

              <p style={{ margin: 0, fontSize: 12, color: '#6B7A6E', lineHeight: 1.5 }}>
                {t("Recording this payment immediately updates the collection ledger, generates a receipt reference, and clears the member's overdue status.")}
              </p>
            </div>

            <div className="def-modal-footer">
              <button
                type="button"
                className="def-refresh-btn"
                onClick={() => setAcceptingItem(null)}
                disabled={isAccepting}
              >
                {t('Cancel')}
              </button>

              <button
                type="button"
                className="def-accept-btn"
                onClick={handleConfirmPayment}
                disabled={isAccepting}
                style={{ height: 38, padding: '0 18px', fontSize: 13 }}
              >
                {isAccepting ? (
                  <>
                    <RiLoaderLine size={14} className="spin-anim" />
                    <span>{t('Processing...')}</span>
                  </>
                ) : (
                  <>
                    <RiCheckLine size={15} />
                    <span>{t('Confirm & Mark Paid')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Send In-App Chat Reminder Modal ── */}
      {reminderModalTarget && (
        <div className="def-modal-backdrop" onClick={() => setReminderModalTarget(null)}>
          <div className="def-modal-card" onClick={e => e.stopPropagation()}>
            <div className="def-modal-header">
              <div className="def-modal-title-wrap">
                <div className="def-modal-title-icon">
                  <RiMessageSquareLine size={17} />
                </div>
                <div>
                  <h3 className="def-modal-title">{t('Send Payment Reminder')}</h3>
                  <p className="def-modal-subtitle">{t("Delivers directly to member's in-app chat")}</p>
                </div>
              </div>
              <button
                type="button"
                className="def-modal-close"
                onClick={() => setReminderModalTarget(null)}
                aria-label={t('Close')}
              >
                <RiCloseLine size={17} />
              </button>
            </div>

            <div className="def-modal-body">
              <div className="def-modal-summary">
                <div className="def-member-avatar" style={{ width: 40, height: 40, fontSize: 14 }}>
                  {reminderModalTarget.user_name?.charAt(0).toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0B140E' }}>
                    {reminderModalTarget.user_name}
                  </h4>
                  <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#6B7A6E' }}>
                    {reminderModalTarget.group_name} · {t('Due:')} <strong style={{ color: '#0B140E' }}>{formatCurrency(reminderModalTarget.amount)}</strong>
                  </p>
                </div>
              </div>

              <div>
                <label className="def-modal-label">{t('Reminder Message')}</label>
                <textarea
                  rows={4}
                  className="def-modal-input"
                  style={{ resize: 'vertical', lineHeight: 1.5 }}
                  value={reminderMessage}
                  onChange={e => setReminderMessage(e.target.value)}
                />
              </div>
            </div>

            <div className="def-modal-footer">
              <button
                type="button"
                className="def-refresh-btn"
                onClick={() => handleOpenDirectChat(reminderModalTarget)}
                title={t('Open direct chat conversation')}
                style={{ marginRight: 'auto' }}
              >
                <RiExternalLinkLine size={14} />
                <span>{t('Open Chat Screen')}</span>
              </button>

              <button
                type="button"
                className="def-refresh-btn"
                onClick={() => setReminderModalTarget(null)}
                disabled={sendingReminder}
              >
                {t('Cancel')}
              </button>

              <button
                type="button"
                className="def-accept-btn"
                onClick={handleSendInAppReminder}
                disabled={sendingReminder || !reminderMessage.trim()}
                style={{ height: 38, padding: '0 16px', fontSize: 13 }}
              >
                {sendingReminder ? (
                  <>
                    <RiLoaderLine size={14} className="spin-anim" />
                    <span>{t('Sending...')}</span>
                  </>
                ) : (
                  <>
                    <RiSendLine size={14} />
                    <span>{t('Send Reminder')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Defaulters;
