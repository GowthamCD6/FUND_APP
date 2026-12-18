import { AppState, Platform, DeviceEventEmitter, NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PushNotificationService from './PushNotificationService';
import ApiService from './ApiService';

const { GdkNotification } = NativeModules;
const SHOWN_NOTIF_KEYS_STORAGE = '@gdk_shown_notif_keys';
const USER_NOTIFS_CACHE_KEY = 'cached_user_notifications';
const RECENT_CONTENT_DEDUP_MS = 30 * 60 * 1000;
const stripEmojis = (str = '') => String(str || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').trim();

class GlobalNotificationService {
  constructor() {
    this.ws = null;
    this.userId = null;
    this.userRole = null;
    this.token = null;
    this.activeChatRoomId = null;
    this.isConnecting = false;
    this.reconnectTimer = null;
    this.pingInterval = null;
    this.pollInterval = null;
    this.appStateSubscription = null;
    this.shownNotificationIds = new Set();
    this.recentContentSignatures = new Map();
    this.loadedShownKeys = false;
    this.lastPollTimestamp = Date.now();
    this.checkInFlight = false;
    this.lastCheckAt = 0;
  }

  /**
   * Ensure WebSocket notification connection is active (safe to call from Home or Notification screen)
   */
  async ensureConnected() {
    try {
      if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
        return;
      }
      if (this.token && this.userId) {
        this.connect();
        return;
      }
      const [accessToken, userToken, storedUserId, storedRole] = await Promise.all([
        AsyncStorage.getItem('accessToken'),
        AsyncStorage.getItem('userToken'),
        AsyncStorage.getItem('userId'),
        AsyncStorage.getItem('userRole'),
      ]);
      const tok = accessToken || userToken;
      if (tok && storedUserId) {
        await this.init(tok, storedUserId, storedRole || 'User');
      }
    } catch (_) {}
  }

  buildContentSignature(title = '', message = '') {
    return `${stripEmojis(title).toLowerCase()}|${stripEmojis(message).toLowerCase()}`;
  }

  wasRecentlyShown(notifKey, title = '', message = '') {
    const cleanKey = notifKey ? String(notifKey).trim() : '';
    if (cleanKey && this.shownNotificationIds.has(cleanKey)) {
      return true;
    }
    const sig = this.buildContentSignature(title, message);
    if (!sig || sig === '|') return false;
    const prevAt = this.recentContentSignatures.get(sig);
    const now = Date.now();
    for (const [k, ts] of this.recentContentSignatures.entries()) {
      if (now - ts > RECENT_CONTENT_DEDUP_MS) {
        this.recentContentSignatures.delete(k);
      }
    }
    if (prevAt && (now - prevAt) < RECENT_CONTENT_DEDUP_MS) {
      return true;
    }
    return false;
  }

  async markContentAndKeyShown(notifKey, title = '', message = '') {
    const cleanKey = notifKey ? String(notifKey).trim() : '';
    const sig = this.buildContentSignature(title, message);
    if (sig && sig !== '|') {
      this.recentContentSignatures.set(sig, Date.now());
    }
    if (cleanKey) {
      this.shownNotificationIds.add(cleanKey);
      if (Platform.OS === 'android' && GdkNotification?.markNotificationKeysSeen) {
        try {
          GdkNotification.markNotificationKeysSeen([cleanKey]);
        } catch (_) {}
      }
      await this.persistShownNotificationKeys();
    }
  }

  async appendToLocalNotificationsCache(notifItem) {
    if (!notifItem) return;
    try {
      const raw = await AsyncStorage.getItem(USER_NOTIFS_CACHE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const arr = Array.isArray(list) ? list : [];
      const key = notifItem.notification_key || notifItem.id;
      const existingIdx = arr.findIndex((n) =>
        (key && (n.notification_key === key || n.id === key)) ||
        (n.title === notifItem.title && n.message === notifItem.message)
      );
      let updated;
      if (existingIdx !== -1) {
        updated = [...arr];
        updated[existingIdx] = { ...updated[existingIdx], ...notifItem };
      } else {
        updated = [notifItem, ...arr].slice(0, 100);
      }
      await AsyncStorage.setItem(USER_NOTIFS_CACHE_KEY, JSON.stringify(updated));
      DeviceEventEmitter.emit('NOTIFICATIONS_UPDATED');
    } catch (_) {}
  }

  /**
   * Initialize Global Notification Service when user logs in or app boots
   */
  async init(token, userId, userRole = 'User') {
    if (!token || !userId) return;

    this.token = token;
    this.userId = Number(userId);
    this.userRole = userRole;

    // Schedule native Android background notification sync (works even when app is closed)
    if (Platform.OS === 'android' && GdkNotification?.setBackgroundAuth) {
      try {
        GdkNotification.setBackgroundAuth(String(token), String(ApiService.baseURL));
      } catch (_) {}
    }

    await this.loadShownNotificationKeys();

    // Ensure native notification permissions are granted
    await PushNotificationService.init();

    // Connect persistent WebSocket
    this.connect();

    // Listen to AppState (foreground/background transitions)
    if (!this.appStateSubscription) {
      this.appStateSubscription = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active') {
          console.log('📱 App resumed to active — checking global notification socket');
          if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
            this.connect();
          }
          this.checkMissedNotifications();
        }
      });
    }

    // Periodic foreground sync every 30s alongside real-time WebSocket
    this.stopPolling();
    this.pollInterval = setInterval(() => {
      this.checkMissedNotifications();
    }, 30000);

    // Initial missed notifications check
    this.checkMissedNotifications();
  }

  async loadShownNotificationKeys() {
    if (this.loadedShownKeys) return;
    try {
      const raw = await AsyncStorage.getItem(SHOWN_NOTIF_KEYS_STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach((k) => this.shownNotificationIds.add(String(k)));
        }
      }
    } catch (_) {
    } finally {
      this.loadedShownKeys = true;
    }
  }

  async persistShownNotificationKeys() {
    try {
      const recentKeys = Array.from(this.shownNotificationIds).slice(-250);
      this.shownNotificationIds = new Set(recentKeys);
      await AsyncStorage.setItem(SHOWN_NOTIF_KEYS_STORAGE, JSON.stringify(recentKeys));
    } catch (_) {}
  }

  stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  /**
   * Track which chat screen the user is currently viewing
   */
  setActiveChatRoomId(roomId) {
    this.activeChatRoomId = roomId ? String(roomId) : null;
  }

  getActiveChatRoomId() {
    return this.activeChatRoomId;
  }

  /**
   * Connect to chat / notification WebSocket
   */
  connect() {
    if (this.isConnecting || !this.token || !this.userId) return;

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.isConnecting = true;

    try {
      let wsBase = ApiService.baseURL ? ApiService.baseURL.replace(/^http/, 'ws') : 'wss://api.fund.gowthamcd.in/api';
      wsBase = wsBase.replace(/\/api\/admin\/?$/, '').replace(/\/api\/?$/, '');
      const wsUrl = `${wsBase}/api/chat?token=${encodeURIComponent(this.token)}&userId=${encodeURIComponent(this.userId)}&userType=${encodeURIComponent(this.userRole || 'User')}`;

      console.log('🔔 [GlobalNotificationService] Connecting to global notification socket...');
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.isConnecting = false;
        console.log('✅ [GlobalNotificationService] Connected to global notification socket');
        this.startHeartbeat();
        this.checkMissedNotifications(true);
      };

      this.ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          this.handleIncomingPayload(payload);
        } catch (e) {
          console.warn('⚠️ [GlobalNotificationService] Parse error on WS payload:', e?.message);
        }
      };

      this.ws.onerror = (err) => {
        this.isConnecting = false;
        console.log('⚠️ [GlobalNotificationService] WS error:', err?.message || 'Socket error');
      };

      this.ws.onclose = () => {
        this.isConnecting = false;
        this.stopHeartbeat();
        this.ws = null;
        console.log('🔌 [GlobalNotificationService] Socket disconnected, scheduling reconnect...');
        this.scheduleReconnect();
      };
    } catch (err) {
      this.isConnecting = false;
      this.scheduleReconnect();
    }
  }

  /**
   * Handle incoming WebSocket events from backend
   */
  handleIncomingPayload(payload) {
    if (!payload || !payload.type) return;

    const { type, data } = payload;

    switch (type) {
      case 'new_message_notification':
      case 'new_message': {
        if (!data) return;
        // Broadcast to mounted chat lists immediately so the updated room moves to the top
        DeviceEventEmitter.emit('CHAT_LIST_MESSAGE_UPDATE', data);

        if (type === 'new_message') return;

        const msgRoomId = String(data.roomId || data.room_id || '');
        const senderId = Number(data.senderId || data.sender_id || 0);

        // Do not notify if message is sent by the current user
        if (senderId === this.userId) return;

        // Explicitly suppressed duplicate tray copy (e.g. bot echo alongside dedicated alert)
        if (data.suppressTrayNotification) return;

        // Do not notify if user is currently looking at this specific chat room
        if (this.activeChatRoomId && this.activeChatRoomId === msgRoomId) {
          return;
        }

        const senderName = stripEmojis(data.sender_name || data.senderName || 'DK Chit Funds Support') || 'DK Chit Funds Support';
        const text = (data.message || data.text || 'Sent an attachment').trim();
        const chatNotifKey = `chat_${msgRoomId}_${data.id || Date.now()}`;
        if (this.wasRecentlyShown(chatNotifKey, senderName, text)) return;

        // Fire native heads-up notification immediately (persist key asynchronously)
        PushNotificationService.showLocalNotification({
          title: senderName,
          message: text,
          channelId: 'gdk_announcements_v3',
          data: {
            screen: 'Chat',
            roomId: msgRoomId,
            senderId: String(senderId),
            senderName,
            type: 'CHAT_MESSAGE',
            notificationKey: chatNotifKey,
            timestamp: String(Date.now()),
          },
        });
        this.markContentAndKeyShown(chatNotifKey, senderName, text);
        break;
      }

      case 'broadcast_announcement': {
        if (!data) return;
        const title = stripEmojis(data.title || 'DK Chit Funds Notice') || 'DK Chit Funds Notice';
        const message = stripEmojis(data.message || '');
        const nType = String(data.notificationType || '').toLowerCase();
        const isPayment = nType === 'danger' || nType === 'warning' || nType === 'success' || /payment|overdue|due/i.test(title);
        const channelId = isPayment ? 'gdk_payments_v3' : 'gdk_announcements_v3';
        const notifKey = data.notificationKey || data.id || `ws_bcast_${this.buildContentSignature(title, message)}`;

        const notifItem = {
          id: notifKey,
          notification_key: notifKey,
          type: nType || 'info',
          title,
          message,
          groupId: data.targetGroupId ? Number(data.targetGroupId) : null,
          is_read: false,
          created_at: new Date().toISOString(),
          date: new Date().toISOString(),
        };

        // Fire UI event & native heads-up notification immediately on WS arrival
        DeviceEventEmitter.emit('REALTIME_NOTIFICATION_RECEIVED', notifItem);

        if (!this.wasRecentlyShown(notifKey, title, message)) {
          PushNotificationService.showLocalNotification({
            title,
            message,
            channelId,
            data: {
              screen: data.screen || 'Notifications',
              type: data.notificationType || 'ANNOUNCEMENT',
              groupId: data.targetGroupId ? String(data.targetGroupId) : '',
              notificationKey: String(notifKey),
              timestamp: String(Date.now()),
            },
          });
          this.markContentAndKeyShown(notifKey, title, message);
        }

        this.appendToLocalNotificationsCache(notifItem);
        break;
      }

      case 'auction_created_alert':
      case 'auction_started': {
        if (!data) return;
        const title = stripEmojis(data.title || `Live Auction Started: ${data.groupName || 'Chit Group'}`);
        const message = stripEmojis(data.message || `Live bidding has started for ${data.groupName || 'Chit Group'}. Open the auction room to participate.`);
        const notifKey = data.notificationKey || `auction_${data.groupId || 'live'}`;

        const notifItem = {
          id: notifKey,
          notification_key: notifKey,
          type: 'info',
          title,
          message,
          date: new Date().toISOString(),
          created_at: new Date().toISOString(),
          groupId: data.groupId,
        };

        DeviceEventEmitter.emit('REALTIME_NOTIFICATION_RECEIVED', notifItem);

        if (!this.wasRecentlyShown(notifKey, title, message)) {
          PushNotificationService.showLocalNotification({
            title,
            message,
            channelId: 'gdk_auctions_v3',
            data: {
              screen: 'AuctionScreen',
              groupId: String(data.groupId || ''),
              type: 'auction_start',
              notificationKey: String(notifKey),
              timestamp: String(Date.now()),
            },
          });
          this.markContentAndKeyShown(notifKey, title, message);
        }

        this.appendToLocalNotificationsCache(notifItem);
        break;
      }

      default:
        break;
    }
  }

  /**
   * Check for any unread notifications from the server API that have not popped locally yet
   */
  async checkMissedNotifications(force = false) {
    const nowMs = Date.now();
    if (this.checkInFlight) return;
    if (!force && (nowMs - this.lastCheckAt) < 2500) return;
    this.checkInFlight = true;
    this.lastCheckAt = nowMs;

    try {
      const isAuth = await ApiService.isAuthenticated();
      if (!isAuth) return;

      await this.loadShownNotificationKeys();

      const res = await ApiService.makeRequest('/user/notifications');
      if (!res.ok) return;

      const json = await res.json();
      const list = Array.isArray(json?.data)
        ? json.data
        : (json?.data?.notifications || json?.notifications || []);

      if (!Array.isArray(list) || list.length === 0) return;

      const now = Date.now();
      let shownChanged = false;
      let poppedCount = 0;

      const newlySeenKeys = [];
      for (const item of list) {
        if (item.is_read || item.is_cleared) continue;

        const key = String(item.notification_key || item.id || '');
        const titleStr = stripEmojis(item.title || 'DK Chit Funds Notice') || 'DK Chit Funds Notice';
        const msgStr = stripEmojis(item.message || '');
        if (!key || this.wasRecentlyShown(key, titleStr, msgStr)) continue;

        const itemTime = item.created_at ? new Date(item.created_at).getTime() : now;
        const diffSeconds = (now - itemTime) / 1000;
        if (diffSeconds < 0 || diffSeconds > 86400) {
          this.shownNotificationIds.add(key);
          newlySeenKeys.push(key);
          shownChanged = true;
          continue;
        }

        this.shownNotificationIds.add(key);
        this.recentContentSignatures.set(this.buildContentSignature(titleStr, msgStr), now);
        newlySeenKeys.push(key);
        shownChanged = true;

        if (poppedCount < 4) {
          const typeLower = String(item.type || '').toLowerCase();
          const isAuction = /auction/i.test(titleStr);
          const isPayment = typeLower === 'danger' || typeLower === 'warning' || /payment|overdue|due/i.test(titleStr);
          const channelId = isAuction
            ? 'gdk_auctions_v3'
            : isPayment
              ? 'gdk_payments_v3'
              : 'gdk_announcements_v3';

          const targetScreen =
            typeLower === 'otp_request'
              ? 'OTPRequests'
              : isAuction || item?.payload?.groupId
                ? 'Portfolio'
                : (item.screen || 'Notifications');

          await PushNotificationService.showLocalNotification({
            title: titleStr,
            message: msgStr,
            channelId,
            data: {
              screen: targetScreen,
              type: item.type || 'GENERAL',
              groupId: item?.payload?.groupId ? String(item.payload.groupId) : '',
              notificationKey: key,
              timestamp: String(Date.now()),
            },
          });

          const realtimeObj = {
            id: key,
            notification_key: key,
            type: item.type || 'info',
            title: titleStr,
            message: msgStr,
            is_read: false,
            date: item.created_at || new Date().toISOString(),
            created_at: item.created_at || new Date().toISOString(),
          };
          this.appendToLocalNotificationsCache(realtimeObj);
          DeviceEventEmitter.emit('REALTIME_NOTIFICATION_RECEIVED', realtimeObj);
          poppedCount++;
        }
      }

      if (newlySeenKeys.length > 0 && Platform.OS === 'android' && GdkNotification?.markNotificationKeysSeen) {
        try {
          GdkNotification.markNotificationKeysSeen(newlySeenKeys);
        } catch (_) {}
      }

      if (shownChanged) {
        await this.persistShownNotificationKeys();
      }
    } catch (e) {
      // Background check error ignored
    } finally {
      this.checkInFlight = false;
    }
  }

  /**
   * Heartbeat keep-alive every 25 seconds
   */
  startHeartbeat() {
    this.stopHeartbeat();
    this.pingInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);
  }

  stopHeartbeat() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  scheduleReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 1500);
  }

  /**
   * Purge on user logout
   */
  disconnect() {
    this.stopHeartbeat();
    this.stopPolling();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch (e) {}
      this.ws = null;
    }
    if (Platform.OS === 'android' && GdkNotification?.clearBackgroundAuth) {
      try {
        GdkNotification.clearBackgroundAuth();
      } catch (_) {}
    }
    this.shownNotificationIds.clear();
    this.recentContentSignatures.clear();
    this.loadedShownKeys = false;
    AsyncStorage.removeItem(SHOWN_NOTIF_KEYS_STORAGE).catch(() => {});
    this.userId = null;
    this.token = null;
    this.activeChatRoomId = null;
  }
}

export default new GlobalNotificationService();
