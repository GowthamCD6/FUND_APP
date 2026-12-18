import { API_URL, tokenStore } from '../api/apiClient.js';

class WebNotificationService {
  constructor() {
    this.ws = null;
    this.token = null;
    this.userId = null;
    this.userRole = 'User';
    this.reconnectTimer = null;
    this.pingInterval = null;
    this.audio = null;
    this.audioUnlocked = false;
    this.unlockListenerBound = false;
    this.recentNotifications = new Map();
  }

  ensureAudioUnlock() {
    if (typeof window === 'undefined' || this.unlockListenerBound) return;
    this.unlockListenerBound = true;

    const unlock = () => {
      if (this.audioUnlocked) return;
      try {
        if (!this.audio) {
          this.audio = new Audio('/sounds/dk_notification.mp3');
          this.audio.preload = 'auto';
        }
        this.audio.volume = 0;
        const p = this.audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            this.audio.pause();
            this.audio.currentTime = 0;
            this.audio.volume = 0.85;
            this.audioUnlocked = true;
          }).catch(() => {});
        }
      } catch (_) {}
    };

    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
  }

  playNotificationSound() {
    if (typeof window === 'undefined') return;
    try {
      if (!this.audio) {
        this.audio = new Audio('/sounds/dk_notification.mp3');
      }
      this.audio.volume = 0.85;
      this.audio.currentTime = 0;
      const playPromise = this.audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {});
      }
    } catch (_) {}
  }

  showBrowserNotification(title, body, notificationKey = null) {
    const cleanTitle = String(title || 'DK Chit Funds').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').trim() || 'DK Chit Funds';
    const cleanBody = String(body || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').trim();
    const dedupKey = notificationKey || `${cleanTitle.toLowerCase()}|${cleanBody.toLowerCase()}`;
    const now = Date.now();
    const prev = this.recentNotifications.get(dedupKey);
    if (prev && (now - prev) < 120000) return false;
    this.recentNotifications.set(dedupKey, now);

    if (typeof window === 'undefined' || typeof Notification === 'undefined') return true;
    if (Notification.permission === 'granted') {
      try {
        new Notification(cleanTitle, {
          body: cleanBody,
          icon: '/favicon.png?v=3',
          ...(notificationKey ? { tag: String(notificationKey) } : {}),
        });
      } catch (_) {}
    } else if (Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    return true;
  }

  connect(token, userId, userRole = 'User') {
    if (!token || !userId || typeof WebSocket === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) && this.userId === Number(userId)) {
      return;
    }

    this.disconnect();
    this.token = token;
    this.userId = Number(userId);
    this.userRole = userRole || 'User';
    this.ensureAudioUnlock();

    const wsBase = API_URL.replace(/^http/, 'ws').replace(/\/api\/?$/, '');
    const wsUrl = `${wsBase}/api/chat?token=${encodeURIComponent(token)}&userId=${encodeURIComponent(this.userId)}&userType=${encodeURIComponent(this.userRole)}`;

    try {
      this.ws = new WebSocket(wsUrl);
      this.ws.onopen = () => {
        this.pingInterval = setInterval(() => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25000);
      };

      this.ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (!payload?.type) return;

          if (payload.type === 'broadcast_announcement' || payload.type === 'auction_created_alert') {
            const title = payload.data?.title || 'DK Chit Funds Update';
            const message = payload.data?.message || '';
            const displayed = this.showBrowserNotification(title, message, payload.data?.notificationKey || null);
            if (displayed) {
              this.playNotificationSound();
            }
            window.dispatchEvent(new CustomEvent('dk-realtime-notification', { detail: payload.data }));
          } else if (payload.type === 'new_message_notification' || payload.type === 'new_message') {
            const d = payload.data || {};
            window.dispatchEvent(new CustomEvent('dk-chat-list-update', { detail: d }));
            if (payload.type === 'new_message') return;
            if (Number(d.senderId || d.sender_id) === Number(this.userId)) return;
            const sender = d.sender_name || d.senderName || 'DK Chit Bot';
            const body = d.message || d.text || 'New notification message';
            const displayed = this.showBrowserNotification(sender, body, d.id ? `chat_${d.roomId || ''}_${d.id}` : null);
            if (displayed) {
              this.playNotificationSound();
            }
            window.dispatchEvent(new CustomEvent('dk-realtime-notification', { detail: d }));
          }
        } catch (_) {}
      };

      this.ws.onclose = () => {
        if (this.pingInterval) {
          clearInterval(this.pingInterval);
          this.pingInterval = null;
        }
        if (tokenStore.getAccessToken() && this.userId && !this.reconnectTimer) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connect(tokenStore.getAccessToken(), this.userId, this.userRole);
          }, 5000);
        }
      };
    } catch (_) {}
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }
    this.userId = null;
    this.token = null;
  }
}

export default new WebNotificationService();
