import React, { useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import {
  View,
  Text,
  ScrollView,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  Alert,
  ActivityIndicator,
  DeviceEventEmitter,
  BackHandler,
  InteractionManager,
  Platform,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Header from '../../../../components/HeaderComponent/Header';
import ApiService from '../../../../services/ApiService';
import GlobalNotificationService from '../../../../services/GlobalNotificationService';
import { useLanguage } from '../../../../utils/LanguageContext';
import styles from './NotificationStyles';
import measureOnScreen from '../../../../utils/measureOnScreen';

const CACHE_KEY = 'cached_user_notifications';

// Shared deterministic classifier used by both tab counts and list filtering
const classifyNotificationCategory = (notif) => {
  const type = String(notif?.type || '').toLowerCase().trim();
  const title = String(notif?.title || '').toLowerCase();
  const message = String(notif?.message || '').toLowerCase();

  if (type === 'otp_request' || Boolean(notif?.otpRequestId) || title.includes('otp')) {
    return 'OTP';
  }

  const isExplicitPaymentType =
    type === 'danger' ||
    type === 'warning' ||
    type === 'payment_due' ||
    type === 'payment_overdue' ||
    type === 'daily_overdue' ||
    type === 'payment_update';

  const hasPaymentKeyword =
    title.includes('payment') ||
    title.includes('installment') ||
    title.includes('overdue') ||
    title.includes('due') ||
    title.includes('receipt') ||
    title.includes('paid') ||
    title.includes('chit fee');

  const isAuctionAnnouncement =
    title.includes('auction') && !hasPaymentKeyword && type !== 'danger' && type !== 'warning';

  if (
    !isAuctionAnnouncement &&
    (isExplicitPaymentType ||
      hasPaymentKeyword ||
      (type === 'success' && (hasPaymentKeyword || message.includes('payment') || message.includes('installment'))))
  ) {
    return 'PAYMENTS';
  }

  return 'ANNOUNCEMENTS';
};

const formatTimestamp = (dateString) => {
  if (!dateString) return 'Just now';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'Recently';

    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
  } catch (_) {
    return 'Recently';
  }
};

const getNotificationTheme = (notif, isRead) => {
  const type = String(notif?.type || '').toLowerCase();
  const title = String(notif?.title || '').toLowerCase();

  if (type === 'otp_request' || notif?.otpRequestId || title.includes('otp')) {
    return {
      cardStyle: isRead ? null : styles.cardOtp,
      iconBg: '#F3E8FF',
      iconName: 'shield-key-outline',
      iconColor: '#411E73',
      titleColor: '#1E293B',
      tagBg: isRead ? '#F1F5F9' : '#F3E8FF',
      tagColor: isRead ? '#64748B' : '#411E73',
      actionLabel: 'View OTP',
      actionIcon: 'arrow-right',
    };
  }

  if (type === 'danger' || title.includes('overdue')) {
    return {
      cardStyle: isRead ? null : styles.cardOverdue,
      iconBg: '#FEE2E2',
      iconName: 'alert-circle',
      iconColor: '#DC2626',
      titleColor: isRead ? '#1E293B' : '#991B1B',
      tagBg: isRead ? '#F1F5F9' : '#FEE2E2',
      tagColor: isRead ? '#64748B' : '#991B1B',
      actionLabel: 'Pay Now',
      actionIcon: 'chevron-right',
    };
  }

  if (type === 'warning' || title.includes('due') || title.includes('reminder')) {
    return {
      cardStyle: isRead ? null : styles.cardWarning,
      iconBg: '#FEF3C7',
      iconName: 'clock-alert-outline',
      iconColor: '#D97706',
      titleColor: isRead ? '#1E293B' : '#92400E',
      tagBg: isRead ? '#F1F5F9' : '#FEF3C7',
      tagColor: isRead ? '#64748B' : '#B45309',
      actionLabel: 'View Due',
      actionIcon: 'chevron-right',
    };
  }

  if (type === 'success' || title.includes('confirmation') || title.includes('received') || title.includes('paid')) {
    return {
      cardStyle: isRead ? null : styles.cardSuccess,
      iconBg: '#DCFCE7',
      iconName: 'check-circle-outline',
      iconColor: '#16A34A',
      titleColor: isRead ? '#1E293B' : '#166534',
      tagBg: isRead ? '#F1F5F9' : '#DCFCE7',
      tagColor: isRead ? '#64748B' : '#166534',
      actionLabel: 'View Ledger',
      actionIcon: 'chevron-right',
    };
  }

  return {
    cardStyle: isRead ? null : styles.cardUnread,
    iconBg: '#F3E8FF',
    iconName: 'bullhorn-outline',
    iconColor: '#411E73',
    titleColor: '#1E293B',
    tagBg: isRead ? '#F1F5F9' : '#F3E8FF',
    tagColor: isRead ? '#64748B' : '#411E73',
    actionLabel: null,
    actionIcon: null,
  };
};

const NotificationCard = memo(({ item, notifId, onPress, onClear, t }) => {
  const isRead = Boolean(item.is_read);
  const theme = getNotificationTheme(item, isRead);

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPress(item, notifId)}
      style={[styles.card, theme.cardStyle, isRead && { opacity: 0.88 }]}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderLeft}>
          <View style={[styles.iconContainer, { backgroundColor: theme.iconBg }]}>
            <MaterialCommunityIcons
              name={theme.iconName}
              size={20}
              color={theme.iconColor}
            />
          </View>
          {!isRead && <View style={styles.unreadDot} />}
          <Text style={[styles.cardTitle, { color: theme.titleColor }]} numberOfLines={2}>
            {item.title}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.dismissButton}
          onPress={() => onClear(notifId)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <MaterialCommunityIcons name="close" size={18} color="#94A3B8" />
        </TouchableOpacity>
      </View>

      <Text style={styles.cardMessage}>{item.message}</Text>

      <View style={styles.cardFooter}>
        <Text style={styles.timestampText}>{formatTimestamp(item.date)}</Text>

        {theme.actionLabel ? (
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => onPress(item, notifId)}
            activeOpacity={0.7}
          >
            <Text style={styles.actionButtonText}>
              {t(theme.actionLabel) || theme.actionLabel}
            </Text>
            <MaterialCommunityIcons name={theme.actionIcon} size={14} color="#FFFFFF" />
          </TouchableOpacity>
        ) : (
          <View style={[styles.statusBadge, { backgroundColor: theme.tagBg }]}>
            <Text style={[styles.statusBadgeText, { color: theme.tagColor }]}>
              {isRead ? t('Read') || 'Read' : t('New') || 'New'}
            </Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
});

const NotificationScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { t } = useLanguage();

  const [notifications, setNotifications] = useState(() => {
    const initial = route?.params?.initialNotifications;
    return Array.isArray(initial) ? initial : [];
  });
  const [selectedFilter, setSelectedFilter] = useState('ALL'); // 'ALL' | 'UNREAD' | 'PAYMENTS' | 'OTP' | 'ANNOUNCEMENTS'
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const syncTimeoutRef = useRef(null);
  const inFlightFetchRef = useRef(null);
  const notificationsRef = useRef(notifications);
  const notifBackRef = useRef(null);
  const notifContentRef = useRef(null);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  const measureNotifModal = useCallback(async () => {
    const rect = await measureOnScreen(notifContentRef);
    if (rect) {
      DeviceEventEmitter.emit('NOTIF_MODAL_MEASURED', rect);
    }
  }, []);

  const measureNotifBack = useCallback(async () => {
    const rect = await measureOnScreen(notifBackRef);
    if (rect) {
      DeviceEventEmitter.emit('NOTIF_CROSS_LAYOUT_MEASURED', rect);
    }
  }, []);

  useEffect(() => {
    const reqModalSub = DeviceEventEmitter.addListener('REQUEST_NOTIF_MODAL_LAYOUT', () => {
      measureNotifModal();
      setTimeout(measureNotifModal, 150);
      setTimeout(measureNotifModal, 400);
    });
    const reqCrossSub = DeviceEventEmitter.addListener('REQUEST_NOTIF_CROSS_LAYOUT', () => {
      measureNotifBack();
      setTimeout(measureNotifBack, 150);
      setTimeout(measureNotifBack, 400);
    });
    const closeTourSub = DeviceEventEmitter.addListener('CLOSE_NOTIFICATIONS_TOUR', () => {
      DeviceEventEmitter.emit('NOTIFICATIONS_CLOSED');
      navigation.goBack();
    });

    return () => {
      reqModalSub.remove();
      reqCrossSub.remove();
      closeTourSub.remove();
    };
  }, [measureNotifModal, measureNotifBack, navigation]);

  // Handle hardware back button on Android
  useEffect(() => {
    const onBackPress = () => {
      navigation.goBack();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [navigation]);

  // Load cached notifications only if route params didn't already supply them
  useEffect(() => {
    if (notificationsRef.current.length > 0) return undefined;
    let isMounted = true;

    const loadLocalCache = async () => {
      try {
        const cachedData = await AsyncStorage.getItem(CACHE_KEY);
        if (cachedData && isMounted && notificationsRef.current.length === 0) {
          try {
            const parsed = JSON.parse(cachedData);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setNotifications(parsed);
            }
          } catch (_) {}
        }
      } catch (err) {
        console.warn('⚠️ [NotificationScreen] Failed to load local cache:', err);
      }
    };

    loadLocalCache();

    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch live notifications from the database via backend API (deduped in-flight)
  const fetchFreshNotifications = useCallback(async (showLoadingIndicator = false) => {
    if (inFlightFetchRef.current) {
      return inFlightFetchRef.current;
    }

    const shouldSpin = showLoadingIndicator || notificationsRef.current.length === 0;
    if (shouldSpin) setLoading(true);

    const requestPromise = (async () => {
      try {
        const response = await ApiService.getNotifications();
        if (response && response.success && Array.isArray(response.data)) {
          setNotifications(response.data);
          AsyncStorage.setItem(CACHE_KEY, JSON.stringify(response.data)).catch(() => {});
          DeviceEventEmitter.emit('NOTIFICATIONS_UPDATED');
        }
      } catch (error) {
        console.warn('⚠️ [NotificationScreen] Error fetching notifications from DB:', error?.message);
      } finally {
        inFlightFetchRef.current = null;
        if (shouldSpin) setLoading(false);
      }
    })();

    inFlightFetchRef.current = requestPromise;
    return requestPromise;
  }, []);

  // Pull to refresh handler
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchFreshNotifications(false).finally(() => {
      setRefreshing(false);
    });
  }, [fetchFreshNotifications]);

  // Keep WebSocket connected & fetch strictly after native transition finishes so slide stays 60fps
  useFocusEffect(
    useCallback(() => {
      const task = InteractionManager.runAfterInteractions(() => {
        GlobalNotificationService.ensureConnected();
        fetchFreshNotifications(false);
      });
      return () => task.cancel();
    }, [fetchFreshNotifications])
  );

  // Real-time notification socket listener
  useEffect(() => {
    const realtimeSub = DeviceEventEmitter.addListener('REALTIME_NOTIFICATION_RECEIVED', (newItem) => {
      if (!newItem) return;
      setNotifications((prev) => {
        const itemKey = newItem.notification_key || newItem.id;
        const existingIdx = prev.findIndex((n) =>
          (itemKey && (n.id === itemKey || n.notification_key === itemKey)) ||
          (n.title === newItem.title && n.message === newItem.message)
        );
        let updated;
        if (existingIdx !== -1) {
          updated = [...prev];
          updated[existingIdx] = { ...updated[existingIdx], ...newItem };
        } else {
          updated = [newItem, ...prev];
        }
        AsyncStorage.setItem(CACHE_KEY, JSON.stringify(updated)).catch(() => {});
        return updated;
      });
      DeviceEventEmitter.emit('NOTIFICATIONS_UPDATED');

      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = setTimeout(() => {
        fetchFreshNotifications(false);
      }, 350);
    });

    const refreshSub = DeviceEventEmitter.addListener('REFRESH_NOTIFICATIONS', () => {
      fetchFreshNotifications(false);
    });

    return () => {
      realtimeSub.remove();
      refreshSub.remove();
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [fetchFreshNotifications]);

  // Mark all visible notifications as read (persisted in DB)
  const handleMarkAllAsRead = useCallback(async () => {
    setNotifications((prev) => {
      const updated = prev.map((n) => ({ ...n, is_read: true }));
      AsyncStorage.setItem(CACHE_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
    DeviceEventEmitter.emit('NOTIFICATIONS_UPDATED');

    try {
      await ApiService.markNotificationRead(null, true);
    } catch (e) {
      console.warn('⚠️ [NotificationScreen] Failed to mark all as read in DB:', e?.message);
    }
  }, []);

  // Mark single notification as read (persisted in DB)
  const handleMarkSingleAsRead = useCallback(async (id) => {
    if (!id) return;

    setNotifications((prev) => {
      const updated = prev.map((n) => {
        if (String(n.id) === String(id) || n.notification_key === id) {
          return { ...n, is_read: true };
        }
        return n;
      });
      AsyncStorage.setItem(CACHE_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
    DeviceEventEmitter.emit('NOTIFICATIONS_UPDATED');

    try {
      await ApiService.markNotificationRead(id, false);
    } catch (e) {
      console.warn('⚠️ [NotificationScreen] Failed to mark notification as read in DB:', e?.message);
    }
  }, []);

  // Clear a single notification (persisted in DB)
  const handleClearSingleNotification = useCallback(async (id) => {
    if (!id) return;

    setNotifications((prev) => {
      const updated = prev.filter(
        (n) => String(n.id) !== String(id) && n.notification_key !== id
      );
      AsyncStorage.setItem(CACHE_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
    DeviceEventEmitter.emit('NOTIFICATIONS_UPDATED');

    try {
      await ApiService.clearNotifications(id, false);
    } catch (e) {
      console.warn('⚠️ [NotificationScreen] Failed to clear notification in DB:', e?.message);
    }
  }, []);

  // Prompt confirmation before clearing all notifications (persisted in DB)
  const handleConfirmClearAll = useCallback(() => {
    Alert.alert(
      t('Clear all notifications?') || 'Clear all notifications?',
      t('This will remove all notification alerts from your list.') ||
        'This will remove all notification alerts from your list.',
      [
        { text: t('Cancel') || 'Cancel', style: 'cancel' },
        {
          text: t('Clear all') || 'Clear all',
          style: 'destructive',
          onPress: async () => {
            setNotifications([]);
            await AsyncStorage.setItem(CACHE_KEY, JSON.stringify([])).catch(() => {});
            DeviceEventEmitter.emit('NOTIFICATIONS_UPDATED');

            try {
              await ApiService.clearNotifications(null, true);
            } catch (e) {
              console.warn('⚠️ [NotificationScreen] Failed to clear all notifications in DB:', e?.message);
            }
          },
        },
      ]
    );
  }, [t]);

  // Navigation action based on notification category & metadata
  const handleNotificationPress = useCallback((notif, notifId) => {
    handleMarkSingleAsRead(notifId);

    const category = classifyNotificationCategory(notif);
    if (category === 'OTP') {
      navigation.navigate('OTPRequests');
    } else if (category === 'PAYMENTS') {
      const targetGroupId = notif.groupId || notif.group_id;
      const targetMonth = notif.month || notif.collection_period || notif.dueDate || notif.due_date;
      navigation.navigate('UserTabs', {
        screen: 'Portfolio',
        params: {
          openGroupId: targetGroupId,
          targetMonth: targetMonth,
        },
      });
    } else if (
      String(notif.title || '').toLowerCase().includes('auction') ||
      notif.groupId
    ) {
      if (notif.groupId) {
        navigation.navigate('AuctionScreen', { groupId: String(notif.groupId) });
      } else {
        navigation.navigate('UserTabs', { screen: 'Portfolio' });
      }
    }
  }, [handleMarkSingleAsRead, navigation]);

  // Counts by category + unread (single pass, shared classifier guarantees counts match tab filtering)
  const counts = useMemo(() => {
    let unread = 0;
    let payments = 0;
    let otp = 0;
    let announcements = 0;

    for (let i = 0; i < notifications.length; i += 1) {
      const n = notifications[i];
      if (!n.is_read) unread += 1;

      const cat = classifyNotificationCategory(n);
      if (cat === 'OTP') {
        otp += 1;
      } else if (cat === 'PAYMENTS') {
        payments += 1;
      } else {
        announcements += 1;
      }
    }

    return { all: notifications.length, unread, payments, otp, announcements };
  }, [notifications]);

  const unreadCount = counts.unread;

  // Filtered list based strictly on active tab rule
  const filteredNotifications = useMemo(() => {
    if (selectedFilter === 'ALL') return notifications;
    if (selectedFilter === 'UNREAD') {
      return notifications.filter((n) => !n.is_read);
    }
    return notifications.filter((n) => classifyNotificationCategory(n) === selectedFilter);
  }, [notifications, selectedFilter]);

  const keyExtractor = useCallback((item, index) => {
    return String(item.id || item.notification_key || `notif-${index}`);
  }, []);

  const renderNotificationItem = useCallback(
    ({ item, index }) => {
      const notifId = item.id || item.notification_key || `notif-${index}`;
      return (
        <NotificationCard
          item={item}
          notifId={notifId}
          onPress={handleNotificationPress}
          onClear={handleClearSingleNotification}
          t={t}
        />
      );
    },
    [handleNotificationPress, handleClearSingleNotification, t]
  );

  // Header right action component (no search button)
  const renderHeaderRight = () => (
    <View style={styles.headerActions}>
      {unreadCount > 0 && (
        <View style={styles.unreadHeaderBadge}>
          <Text style={styles.unreadHeaderBadgeText}>
            {unreadCount} {t('New') || 'New'}
          </Text>
        </View>
      )}

      {notifications.length > 0 && (
        <>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={handleMarkAllAsRead}
            activeOpacity={0.7}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <MaterialCommunityIcons
              name="check-all"
              size={20}
              color={unreadCount > 0 ? '#411E73' : '#94A3B8'}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={handleConfirmClearAll}
            activeOpacity={0.7}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <MaterialCommunityIcons name="trash-can-outline" size={19} color="#EF4444" />
          </TouchableOpacity>
        </>
      )}
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent={true} />

      {/* Official App Header */}
      <Header
        title={t('Notifications')}
        onBack={() => {
          DeviceEventEmitter.emit('NOTIFICATIONS_CLOSED');
          navigation.goBack();
        }}
        showBackButton={true}
        backButtonRef={notifBackRef}
        rightComponent={renderHeaderRight()}
      />

      <View
        ref={notifContentRef}
        collapsable={false}
        style={{ flex: 1 }}
      >

      {/* Category Chips Bar */}
      <View style={styles.chipsScrollView}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsContainer}
        >
          {/* ALL */}
          <TouchableOpacity
            style={[styles.chip, selectedFilter === 'ALL' && styles.chipActive]}
            onPress={() => setSelectedFilter('ALL')}
            activeOpacity={0.8}
          >
            <Text style={[styles.chipText, selectedFilter === 'ALL' && styles.chipTextActive]}>
              {t('All') || 'All'}
            </Text>
            <View
              style={selectedFilter === 'ALL' ? styles.chipBadge : styles.chipBadgeInactive}
            >
              <Text
                style={
                  selectedFilter === 'ALL' ? styles.chipBadgeText : styles.chipBadgeTextInactive
                }
              >
                {counts.all}
              </Text>
            </View>
          </TouchableOpacity>

          {/* UNREAD */}
          <TouchableOpacity
            style={[styles.chip, selectedFilter === 'UNREAD' && styles.chipActive]}
            onPress={() => setSelectedFilter('UNREAD')}
            activeOpacity={0.8}
          >
            <Text style={[styles.chipText, selectedFilter === 'UNREAD' && styles.chipTextActive]}>
              {t('Unread') || 'Unread'}
            </Text>
            {counts.unread > 0 && (
              <View
                style={
                  selectedFilter === 'UNREAD' ? styles.chipBadge : styles.chipBadgeInactive
                }
              >
                <Text
                  style={
                    selectedFilter === 'UNREAD'
                      ? styles.chipBadgeText
                      : styles.chipBadgeTextInactive
                  }
                >
                  {counts.unread}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {/* PAYMENTS */}
          <TouchableOpacity
            style={[styles.chip, selectedFilter === 'PAYMENTS' && styles.chipActive]}
            onPress={() => setSelectedFilter('PAYMENTS')}
            activeOpacity={0.8}
          >
            <Text style={[styles.chipText, selectedFilter === 'PAYMENTS' && styles.chipTextActive]}>
              {t('Payments') || 'Payments'}
            </Text>
            {counts.payments > 0 && (
              <View
                style={
                  selectedFilter === 'PAYMENTS' ? styles.chipBadge : styles.chipBadgeInactive
                }
              >
                <Text
                  style={
                    selectedFilter === 'PAYMENTS'
                      ? styles.chipBadgeText
                      : styles.chipBadgeTextInactive
                  }
                >
                  {counts.payments}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {/* OTP */}
          <TouchableOpacity
            style={[styles.chip, selectedFilter === 'OTP' && styles.chipActive]}
            onPress={() => setSelectedFilter('OTP')}
            activeOpacity={0.8}
          >
            <Text style={[styles.chipText, selectedFilter === 'OTP' && styles.chipTextActive]}>
              {t('Security & OTP') || 'Security & OTP'}
            </Text>
            {counts.otp > 0 && (
              <View
                style={
                  selectedFilter === 'OTP' ? styles.chipBadge : styles.chipBadgeInactive
                }
              >
                <Text
                  style={
                    selectedFilter === 'OTP'
                      ? styles.chipBadgeText
                      : styles.chipBadgeTextInactive
                  }
                >
                  {counts.otp}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {/* ANNOUNCEMENTS */}
          <TouchableOpacity
            style={[styles.chip, selectedFilter === 'ANNOUNCEMENTS' && styles.chipActive]}
            onPress={() => setSelectedFilter('ANNOUNCEMENTS')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.chipText,
                selectedFilter === 'ANNOUNCEMENTS' && styles.chipTextActive,
              ]}
            >
              {t('Announcements') || 'Announcements'}
            </Text>
            {counts.announcements > 0 && (
              <View
                style={
                  selectedFilter === 'ANNOUNCEMENTS'
                    ? styles.chipBadge
                    : styles.chipBadgeInactive
                }
              >
                <Text
                  style={
                    selectedFilter === 'ANNOUNCEMENTS'
                      ? styles.chipBadgeText
                      : styles.chipBadgeTextInactive
                  }
                >
                  {counts.announcements}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Virtualized Notification Cards List */}
      <FlatList
        data={filteredNotifications}
        keyExtractor={keyExtractor}
        renderItem={renderNotificationItem}
        contentContainerStyle={
          filteredNotifications.length === 0 ? styles.emptyListContent : styles.listContent
        }
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        updateCellsBatchingPeriod={40}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#411E73']}
            tintColor="#411E73"
          />
        }
        ListHeaderComponent={
          loading && filteredNotifications.length === 0 ? (
            <View style={{ paddingVertical: 20, alignItems: 'center' }}>
              <ActivityIndicator size="small" color="#411E73" />
            </View>
          ) : null
        }
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconContainer}>
                <MaterialCommunityIcons name="bell-sleep-outline" size={42} color="#411E73" />
              </View>
              <Text style={styles.emptyTitle}>
                {selectedFilter === 'ALL'
                  ? t('No new notifications') || 'No new notifications'
                  : t('No notifications in this tab') || 'No notifications in this category'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {selectedFilter === 'ALL'
                  ? t('All caught up!') || 'All caught up! New alerts will show up right here.'
                  : t('Switch tabs or tap refresh to check for new alerts.') ||
                    'Switch tabs or tap refresh to check for new alerts.'}
              </Text>
              <TouchableOpacity
                style={styles.refreshButton}
                onPress={() => fetchFreshNotifications(true)}
                activeOpacity={0.7}
              >
                <MaterialCommunityIcons name="refresh" size={16} color="#FFFFFF" />
                <Text style={styles.refreshButtonText}>{t('Refresh') || 'Refresh'}</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
      />
      </View>
    </View>
  );
};

export default NotificationScreen;
