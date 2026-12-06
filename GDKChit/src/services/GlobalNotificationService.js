import { AppState, Platform, DeviceEventEmitter, NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PushNotificationService from './PushNotificationService';
import ApiService from './ApiService';

const { GdkNotification } = NativeModules;
const SHOWN_NOTIF_KEYS_STORAGE = '@gdk_shown_notif_keys';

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
    this.loadedShownKeys = false;
    this.lastPollTimestamp = Date.now();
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

        const msgRoomId = String(data.roomId || data.room_id || '');
        const senderId = Number(data.senderId || data.sender_id || 0);

        // Do not notify if message is sent by the current user
        if (senderId === this.userId) return;

        // Do not notify if user is currently looking at this specific chat room
        if (this.activeChatRoomId && this.activeChatRoomId === msgRoomId) {
          return;
        }

        const senderName = data.sender_name || data.senderName || 'New Message';
        const text = (data.message || data.text || 'Sent an attachment').trim();

        // Trigger native Android mobile notification banner with custom sound
        PushNotificationService.showLocalNotification({
          title: senderName === 'DK Chit Bot' ? `🤖 ${senderName}` : `💬 ${senderName}`,
          message: text,
          channelId: 'gdk_announcements_v3',
          data: {
            screen: 'Chat',
            roomId: msgRoomId,
            senderId: String(senderId),
            senderName,
            type: 'CHAT_MESSAGE',
            timestamp: String(Date.now()),
          },
        });
        break;
      }

      case 'broadcast_announcement': {
        if (!data) return;
        const title = data.title || 'Announcement';
        const message = data.message || '';
        const nType = String(data.notificationType || '').toLowerCase();
        const isPayment = nType === 'danger' || nType === 'warning' || nType === 'success' || /payment|overdue|due/i.test(title);
        const channelId = isPayment ? 'gdk_payments_v3' : 'gdk_announcements_v3';

        PushNotificationService.showLocalNotification({
          title,
          message,
          channelId,
          data: {
            screen: data.screen || 'Notifications',
            type: data.notificationType || 'ANNOUNCEMENT',
            groupId: data.targetGroupId ? String(data.targetGroupId) : '',
            timestamp: String(Date.now()),
          },
        });

        DeviceEventEmitter.emit('REALTIME_NOTIFICATION_RECEIVED', {
          id: `broadcast-${Date.now()}`,
          type: nType || 'info',
          title,
          message,
          date: new Date().toISOString(),
        });
        break;
      }

      case 'auction_created_alert':
      case 'auction_started': {
        if (!data) return;
        PushNotificationService.notifyAuctionStarted(
          data.groupId,
          data.groupName || 'Chit Group',
          data.initialAmount || 0
        );

        DeviceEventEmitter.emit('REALTIME_NOTIFICATION_RECEIVED', {
          id: `auction-${data.groupId}-${Date.now()}`,
          type: 'info',
          title: `🏆 Live Auction Started: ${data.groupName || 'Chit Group'}`,
          message: `Live bidding has begun for ${data.groupName || 'Chit Group'}! Tap to join the auction room.`,
          date: new Date().toISOString(),
          groupId: data.groupId,
        });
        break;
      }

      default:
        break;
    }
  }

  /**
   * Check for any unread notifications from the server API that have not popped locally yet
   */
  async checkMissedNotifications() {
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

      for (const item of list) {
        if (item.is_read || item.is_cleared) continue;

        const key = String(item.notification_key || item.id || '');
        if (!key || this.shownNotificationIds.has(key)) continue;

        const itemTime = item.created_at ? new Date(item.created_at).getTime() : now;
        const diffSeconds = (now - itemTime) / 1000;
        if (diffSeconds < 0 || diffSeconds > 86400) {
          this.shownNotificationIds.add(key);
          shownChanged = true;
          continue;
        }

        this.shownNotificationIds.add(key);
        shownChanged = true;

        if (poppedCount < 4) {
          const titleStr = String(item.title || 'DK Chit Funds');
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
            message: item.message || '',
            channelId,
            data: {
              screen: targetScreen,
              type: item.type || 'GENERAL',
              groupId: item?.payload?.groupId ? String(item.payload.groupId) : '',
              timestamp: String(Date.now()),
            },
          });

          DeviceEventEmitter.emit('REALTIME_NOTIFICATION_RECEIVED', {
            id: key,
            type: item.type || 'info',
            title: titleStr,
            message: item.message || '',
            date: item.created_at || new Date().toISOString(),
          });
          poppedCount++;
        }
      }

      if (shownChanged) {
        await this.persistShownNotificationKeys();
      }
    } catch (e) {
      // Background check error ignored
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
    }, 4000);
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
    this.loadedShownKeys = false;
    AsyncStorage.removeItem(SHOWN_NOTIF_KEYS_STORAGE).catch(() => {});
    this.userId = null;
    this.token = null;
    this.activeChatRoomId = null;
  }
}

export default new GlobalNotificationService();
