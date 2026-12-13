import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { makeRequest, safeJson } from '../../../api/apiClient.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import {
  BellOff, CheckCheck, Trash2, RefreshCw, Search,
  AlertTriangle, CreditCard, Gavel, Radio, CheckCircle2,
  X, ChevronRight, Check
} from 'lucide-react';
import './Notifications.css';

const Notifications = () => {
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState('ALL'); // 'ALL' | 'UNREAD' | 'PAYMENTS' | 'AUCTIONS' | 'ANNOUNCEMENTS'
  const [searchQuery, setSearchQuery] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [actionInProgress, setActionInProgress] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [toast, setToast] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const showToast = useCallback((type, text) => {
    setToast({ type, text, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Fetch notifications from backend API
  const fetchNotifications = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const res = await makeRequest('/user/notifications');
      const data = await safeJson(res);
      if (data && data.success && Array.isArray(data.data)) {
        setNotifications(data.data);
      }
    } catch (err) {
      console.warn('Error fetching notifications:', err);
      if (!isSilent) showToast('error', t('Unable to refresh notifications right now.'));
    } finally {
      setNowMs(Date.now());
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    fetchNotifications();

    const interval = setInterval(() => {
      fetchNotifications(true);
    }, 30000);

    return () => clearInterval(interval);
  }, [fetchNotifications]);

  // Mark all notifications as read
  const handleMarkAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1, isRead: true })));
    try {
      const res = await makeRequest('/user/notifications/read', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      if (!res.ok) throw new Error('Failed');
      showToast('success', t('All notifications marked as read.'));
    } catch (err) {
      console.error('Failed to mark all as read:', err);
      showToast('error', t('Failed to mark all notifications as read.'));
      fetchNotifications(true);
    }
  };

  // Mark single notification as read
  const handleMarkSingleAsRead = async (id, e) => {
    if (e) e.stopPropagation();
    if (!id) return;

    setNotifications((prev) =>
      prev.map((n) =>
        String(n.id) === String(id) || n.notification_key === id
          ? { ...n, is_read: 1, isRead: true }
          : n
      )
    );

    try {
      await makeRequest('/user/notifications/read', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, all: false }),
      });
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  };

  // Clear single notification
  const handleClearSingle = async (id, e) => {
    if (e) e.stopPropagation();
    if (!id) return;

    setNotifications((prev) =>
      prev.filter((n) => String(n.id) !== String(id) && n.notification_key !== id)
    );

    try {
      await makeRequest('/user/notifications/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, all: false }),
      });
    } catch (err) {
      console.error('Failed to clear notification:', err);
      showToast('error', t('Failed to dismiss notification.'));
      fetchNotifications(true);
    }
  };

  // Clear all notifications
  const handleClearAll = async () => {
    setShowClearConfirm(false);
    setActionInProgress(true);
    setNotifications([]);

    try {
      const res = await makeRequest('/user/notifications/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      if (!res.ok) throw new Error('Failed');
      showToast('success', t('All notifications cleared.'));
    } catch (err) {
      console.error('Failed to clear all notifications:', err);
      showToast('error', t('Unable to clear notifications.'));
      fetchNotifications(true);
    } finally {
      setActionInProgress(false);
    }
  };

  // Resolve contextual route for a notification
  const getTargetRoute = (notif) => {
    const text = `${notif.title || ''} ${notif.message || ''}`.toLowerCase();
    if (text.includes('auction') || text.includes('bid') || text.includes('draw') || text.includes('winner')) {
      return { path: '/user/auction', label: 'Auction' };
    }
    if (text.includes('payment') || text.includes('due') || text.includes('overdue') || text.includes('collection')) {
      return { path: '/user/group-card', label: 'Passbook' };
    }
    if (text.includes('statement') || text.includes('dividend')) {
      return { path: '/user/finance', label: 'Finance' };
    }
    if (text.includes('message') || text.includes('chat')) {
      return { path: '/user/chat', label: 'Messages' };
    }
    return null;
  };

  const handleRowClick = (notif) => {
    const key = notif.id || notif.notification_key;
    const isUnread = !(notif.is_read === 1 || notif.isRead === true);
    if (isUnread) {
      handleMarkSingleAsRead(key);
    }
    setExpandedId((prev) => (prev === key ? null : key));
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !(n.is_read === 1 || n.isRead === true)).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      const text = `${n.title || ''} ${n.message || ''}`.toLowerCase();

      if (selectedFilter === 'UNREAD') {
        if (n.is_read === 1 || n.isRead === true) return false;
      } else if (selectedFilter === 'PAYMENTS') {
        if (!text.includes('payment') && !text.includes('due') && !text.includes('collection') && !text.includes('overdue')) return false;
      } else if (selectedFilter === 'AUCTIONS') {
        if (!text.includes('auction') && !text.includes('bid') && !text.includes('draw') && !text.includes('winner')) return false;
      } else if (selectedFilter === 'ANNOUNCEMENTS') {
        if (!text.includes('announcement') && !text.includes('broadcast') && !text.includes('notice') && n.type !== 'broadcast') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        if (!text.includes(q)) return false;
      }

      return true;
    });
  }, [notifications, selectedFilter, searchQuery]);

  const formatTime = (ts) => {
    if (!ts) return t('Recent');
    const date = new Date(ts);
    if (isNaN(date.getTime())) return t('Recent');

    const diffSec = Math.floor((nowMs - date.getTime()) / 1000);
    if (diffSec < 60) return t('Just now');
    if (diffSec < 3600) return t('{n}m ago', { n: Math.floor(diffSec / 60) });
    if (diffSec < 86400) return t('{n}h ago', { n: Math.floor(diffSec / 3600) });
    if (diffSec < 604800) return t('{n}d ago', { n: Math.floor(diffSec / 86400) });

    return date.toLocaleDateString(language === 'ta' ? 'ta-IN' : 'en-IN', { day: '2-digit', month: 'short' });
  };

  const getCardStyle = (notif) => {
    const text = `${notif.title || ''} ${notif.message || ''}`.toLowerCase();
    const type = String(notif.type || '').toLowerCase();

    if (type === 'danger' || text.includes('overdue') || text.includes('late')) {
      return {
        icon: <AlertTriangle size={16} />,
        iconClass: 'notif-icon-danger',
        category: 'Overdue',
      };
    }
    if (type === 'broadcast' || text.includes('announcement') || text.includes('broadcast')) {
      return {
        icon: <Radio size={16} />,
        iconClass: 'notif-icon-forest',
        category: 'Notice',
      };
    }
    if (text.includes('auction') || text.includes('winner') || text.includes('draw') || text.includes('bid')) {
      return {
        icon: <Gavel size={16} />,
        iconClass: 'notif-icon-forest',
        category: 'Auction',
      };
    }
    if (text.includes('payment') || text.includes('due') || text.includes('paid')) {
      return {
        icon: <CreditCard size={16} />,
        iconClass: 'notif-icon-neutral',
        category: 'Payment',
      };
    }

    return {
      icon: <CheckCircle2 size={16} />,
      iconClass: 'notif-icon-neutral',
      category: 'System',
    };
  };

  return (
    <div className="notif-page-container">
      {/* ── CLEAN SINGLE-ROW EXECUTIVE TOOLBAR ── */}
      <div className="notif-toolbar">
        <div className="notif-pills-row" role="tablist" aria-label={t('Filter notifications')}>
          <button
            type="button"
            role="tab"
            aria-selected={selectedFilter === 'ALL'}
            className={`notif-pill ${selectedFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setSelectedFilter('ALL')}
          >
            <span>{t('All')}</span>
            <span className="notif-pill-count">{notifications.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedFilter === 'UNREAD'}
            className={`notif-pill ${selectedFilter === 'UNREAD' ? 'active' : ''}`}
            onClick={() => setSelectedFilter('UNREAD')}
          >
            <span>{t('Unread')}</span>
            {unreadCount > 0 && (
              <span className="notif-pill-count unread">{unreadCount}</span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedFilter === 'PAYMENTS'}
            className={`notif-pill ${selectedFilter === 'PAYMENTS' ? 'active' : ''}`}
            onClick={() => setSelectedFilter('PAYMENTS')}
          >
            <span>{t('Payments')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedFilter === 'AUCTIONS'}
            className={`notif-pill ${selectedFilter === 'AUCTIONS' ? 'active' : ''}`}
            onClick={() => setSelectedFilter('AUCTIONS')}
          >
            <span>{t('Auctions')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={selectedFilter === 'ANNOUNCEMENTS'}
            className={`notif-pill ${selectedFilter === 'ANNOUNCEMENTS' ? 'active' : ''}`}
            onClick={() => setSelectedFilter('ANNOUNCEMENTS')}
          >
            <span>{t('Notices')}</span>
          </button>
        </div>

        <div className="notif-toolbar-right">
          <div className="notif-search-wrap">
            <Search size={14} className="notif-search-icon" />
            <input
              type="text"
              className="notif-search-input"
              placeholder={t('Search alerts...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="notif-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label={t('Clear search')}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <button
            type="button"
            className="notif-icon-tool-btn"
            onClick={() => {
              setRefreshing(true);
              fetchNotifications(false);
            }}
            disabled={loading || refreshing}
            title={t('Refresh notifications')}
            aria-label={t('Refresh notifications')}
          >
            <RefreshCw size={14} className={refreshing ? 'notif-spin' : ''} />
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              className="notif-btn notif-btn-primary"
              onClick={handleMarkAllAsRead}
              title={t('Mark all notifications as read')}
            >
              <CheckCheck size={14} />
              <span>{t('Mark all read')}</span>
            </button>
          )}

          {notifications.length > 0 && (
            <button
              type="button"
              className="notif-icon-tool-btn danger"
              onClick={() => setShowClearConfirm(true)}
              title={t('Clear all notifications')}
              aria-label={t('Clear all notifications')}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {toast && (
        <div className={`notif-toast ${toast.type}`}>
          <div className="notif-toast-left">
            {toast.type === 'error' ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
            <span>{toast.text}</span>
          </div>
          <button type="button" className="notif-toast-close" onClick={() => setToast(null)} aria-label={t('Dismiss notice')}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── CLEAN EXECUTIVE NOTIFICATION FEED ── */}
      {loading ? (
        <div className="notif-feed-card">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="notif-skeleton-row">
              <div className="notif-sk-icon" />
              <div className="notif-sk-body">
                <div className="notif-sk-line title" />
                <div className="notif-sk-line msg" />
              </div>
              <div className="notif-sk-time" />
            </div>
          ))}
        </div>
      ) : filteredNotifications.length === 0 ? (
        <div className="notif-empty-state">
          <div className="notif-empty-icon-box">
            <BellOff size={24} />
          </div>
          <h3>{t("You're All Caught Up")}</h3>
          <p>
            {searchQuery
              ? t('No alerts matched "{q}". Try clearing your search.', { q: searchQuery })
              : selectedFilter !== 'ALL'
              ? t('No matching notifications right now.')
              : t('There are no new notifications in your inbox.')}
          </p>
          {(searchQuery || selectedFilter !== 'ALL') && (
            <button
              type="button"
              className="notif-btn notif-btn-secondary"
              onClick={() => {
                setSearchQuery('');
                setSelectedFilter('ALL');
              }}
            >
              {t('Show All Alerts')}
            </button>
          )}
        </div>
      ) : (
        <div className="notif-feed-card">
          {filteredNotifications.map((notif, idx) => {
            const key = notif.id || notif.notification_key || idx;
            const isUnread = !(notif.is_read === 1 || notif.isRead === true);
            const isExpanded = expandedId === key;
            const meta = getCardStyle(notif);
            const routeInfo = getTargetRoute(notif);

            return (
              <div
                key={key}
                className={`notif-row ${isUnread ? 'unread' : ''} ${isExpanded ? 'expanded' : ''}`}
                onClick={() => handleRowClick(notif)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleRowClick(notif);
                  }
                }}
              >
                <div className={`notif-item-icon ${meta.iconClass}`}>
                  {meta.icon}
                </div>

                <div className="notif-item-content">
                  <div className="notif-item-headline">
                    <div className="notif-title-group">
                      {isUnread && <span className="notif-unread-dot" aria-label={t('Unread')} />}
                      <h4 className="notif-item-title">{notif.title || t('Account Notification')}</h4>
                      <span className="notif-category-meta">· {t(meta.category)}</span>
                    </div>
                  </div>

                  <p className={`notif-item-msg ${isExpanded ? 'expanded' : ''}`}>
                    {notif.message}
                  </p>
                </div>

                <div className="notif-row-right" onClick={(e) => e.stopPropagation()}>
                  <span className="notif-time-text">
                    {formatTime(notif.created_at || notif.updated_at)}
                  </span>

                  <div className="notif-item-actions">
                    {routeInfo && (
                      <button
                        type="button"
                        className="notif-link-btn"
                        onClick={() => {
                          if (isUnread) handleMarkSingleAsRead(key);
                          navigate(routeInfo.path);
                        }}
                      >
                        <span>{t(routeInfo.label)}</span>
                        <ChevronRight size={13} />
                      </button>
                    )}

                    {isUnread && (
                      <button
                        type="button"
                        className="notif-card-action-btn"
                        onClick={(e) => handleMarkSingleAsRead(key, e)}
                        title={t('Mark as read')}
                        aria-label={t('Mark as read')}
                      >
                        <Check size={14} />
                      </button>
                    )}

                    <button
                      type="button"
                      className="notif-card-action-btn delete"
                      onClick={(e) => handleClearSingle(key, e)}
                      title={t('Dismiss')}
                      aria-label={t('Dismiss notification')}
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── CONFIRM CLEAR ALL MODAL ── */}
      {showClearConfirm && (
        <div className="notif-modal-backdrop" onClick={() => setShowClearConfirm(false)}>
          <div className="notif-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="notif-modal-header">
              <div className="notif-modal-title-wrap">
                <div className="notif-item-icon notif-icon-danger">
                  <Trash2 size={16} />
                </div>
                <h4>{t('Clear all notifications?')}</h4>
              </div>
              <button
                type="button"
                className="notif-card-action-btn"
                onClick={() => setShowClearConfirm(false)}
                aria-label={t('Close dialog')}
              >
                <X size={15} />
              </button>
            </div>

            <p className="notif-modal-desc">
              {t('This will permanently remove all alerts from your notification feed. This action cannot be undone.')}
            </p>

            <div className="notif-modal-actions">
              <button
                type="button"
                className="notif-btn notif-btn-secondary"
                onClick={() => setShowClearConfirm(false)}
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                className="notif-btn notif-btn-danger"
                onClick={handleClearAll}
                disabled={actionInProgress}
              >
                {actionInProgress ? t('Clearing...') : t('Clear All')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Notifications;
