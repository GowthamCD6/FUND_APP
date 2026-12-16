import { API_URL } from '../api/apiClient.js';

/**
 * AuctionWebSocketService for Web (Admin & User)
 * Mirrors the mobile app's AuctionWebSocketService to connect
 * to the same backend WebSocket at /api/auction
 */
class AuctionWebSocketService {
  constructor() {
    this.ws = null;
    this.url = API_URL.replace(/^http/, 'ws').replace(/\/api\/?$/, '') + '/api/auction';
    this.listeners = {};
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 8;
    this.reconnectDelay = 2500;
    this.pingInterval = null;
    this.isManuallyClosed = false;
    this._token = null;
    this._userId = null;
    this._userType = null;
    this._authenticated = false;
  }

  /**
   * Connect to WebSocket server
   */
  connect(token, userId, userType = 'admin') {
    this._token = token;
    this._userId = userId;
    this._userType = String(userType || 'user').toLowerCase();
    this.isManuallyClosed = false;

    return new Promise((resolve, reject) => {
      try {
        if (this.ws && this.ws.readyState === WebSocket.OPEN && this._authenticated) {
          resolve();
          return;
        }

        if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)) {
          const existingSocket = this.ws;
          const checkAuthenticated = setInterval(() => {
            if (this.ws !== existingSocket || existingSocket.readyState > WebSocket.OPEN) {
              clearInterval(checkAuthenticated);
              reject(new Error('WebSocket connection closed before authentication'));
            } else if (this._authenticated) {
              clearInterval(checkAuthenticated);
              resolve();
            }
          }, 100);
          return;
        }

        this._authenticated = false;
        this.ws = new WebSocket(this.url);
        let settled = false;

        this.ws.onopen = () => {
          console.log(`✅ [Web] WebSocket connected for auction (${this._userType})`);
          this.ws.send(JSON.stringify({ type: 'auth', data: { token } }));
        };

        this.ws.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data);
            if (message.type === 'pong') return;
            if (message.type === 'connected') {
              this._authenticated = true;
              this.reconnectAttempts = 0;
              this.startHeartbeat();
              if (!settled) {
                settled = true;
                resolve();
              }
            }
            this.emitEvent(message.type, message.data);
          } catch (error) {
            console.error('Error parsing WebSocket message:', error);
          }
        };

        this.ws.onerror = (error) => {
          console.error('❌ [Web] WebSocket error:', error);
          this.emitEvent('error', { message: 'WebSocket connection error' });
          if (!settled) {
            settled = true;
            reject(error);
          }
        };

        this.ws.onclose = (event) => {
          console.log('🔌 [Web] WebSocket disconnected:', event.code, event.reason);
          if (!settled) {
            settled = true;
            reject(new Error(event.reason || 'WebSocket connection closed before authentication'));
          }
          this._authenticated = false;
          this.stopHeartbeat();
          this.emitEvent('disconnected', { code: event.code });
          if (!this.isManuallyClosed && event.code !== 1008) {
            this.attemptReconnect();
          }
        };
      } catch (error) {
        reject(error);
      }
    });
  }

  startHeartbeat() {
    this.stopHeartbeat();
    this.pingInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 15000);
  }

  stopHeartbeat() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  /**
   * Attempt to reconnect with stored credentials
   */
  attemptReconnect() {
    if (this.isManuallyClosed) return;
    if (this.reconnectAttempts < this.maxReconnectAttempts && this._token) {
      this.reconnectAttempts++;
      console.log(`🔄 [Web] Reconnecting attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts}...`);
      setTimeout(() => {
        if (!this.isManuallyClosed) {
          this.connect(this._token, this._userId, this._userType).catch(console.error);
        }
      }, this.reconnectDelay);
    }
  }

  /**
   * Send setup_auction event — notifies mobile & web users with an approval alert
   */
  setupAuction(groupId, type, participantIds = [], options = {}) {
    this.send('setup_auction', {
      groupId,
      type, // 'betting' or 'random'
      participantIds,
      cycleMonth: options.cycleMonth || null,
      collectionPeriod: options.collectionPeriod || null,
      isRerun: Boolean(options.isRerun),
      drawStrategy: options.drawStrategy || 'random',
      privilegedWinnerId: options.privilegedWinnerId || null,
    });
  }

  /**
   * Start a live betting auction with timer
   */
  startAuction(groupId, initialAmount, duration = 300, participantIds = []) {
    this.send('start_auction', {
      groupId,
      initialAmount,
      duration,
      participantIds,
      startTime: Date.now(),
    });
  }

  /**
   * Place a bid (supports both user and admin calls)
   */
  placeBid(groupId, amount, userIdOrKey = null, userName = null) {
    const idempotencyKey = typeof userIdOrKey === 'string' && !userName
      ? userIdOrKey
      : `${this._userId || 'u'}-${groupId}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const payload = {
      groupId,
      amount: Number(amount),
      idempotencyKey,
    };
    this.send('place_bid', payload);
  }

  /**
   * Set automated proxy bidding
   */
  setAutoBid(groupId, floorAmount, enabled = true) {
    this.send('set_auto_bid', {
      groupId,
      floorAmount: Number(floorAmount),
      enabled: Boolean(enabled),
    });
  }

  /**
   * Check user eligibility for auction
   */
  checkEligibility(groupId) {
    this.send('check_eligibility', { groupId });
  }

  /**
   * Join/Approve an auction or lucky draw
   */
  joinAuction(groupId, userId) {
    const uid = userId || this._userId;
    this.send('join_auction', { groupId, userId: uid });
    this.send('user_joined_auction', { groupId, userId: uid });
  }

  /**
   * Decline an auction invitation
   */
  declineAuction(groupId, userId) {
    const uid = userId || this._userId;
    this.send('user_declined_auction', { groupId, userId: uid });
  }

  /**
   * Pause the active auction
   */
  pauseAuction(groupId) {
    this.send('pause_auction', { groupId });
  }

  /**
   * Resume a paused auction
   */
  resumeAuction(groupId) {
    this.send('resume_auction', { groupId });
  }

  /**
   * End the auction (finds winner automatically)
   */
  endAuction(groupId) {
    this.send('end_auction', { groupId });
  }

  /**
   * Reset the auction completely
   */
  resetAuction(groupId) {
    this.send('reset_auction', { groupId });
  }

  /**
   * Roll dice — broadcasts to all connected users for synchronized animation
   */
  rollDice(groupId, duration, finalValue, winner, initialAmount = 0) {
    this.send('roll_dice', {
      groupId,
      duration,
      finalValue,
      winner,
      initialAmount: Number(initialAmount) || 0,
    });
  }

  /**
   * Send a message over WebSocket
   */
  send(type, data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type, data }));
    } else {
      console.warn('[Web] WebSocket not connected. Message not sent:', type);
    }
  }

  /**
   * Register an event listener
   * @returns {Function} Unsubscribe function
   */
  on(event, callback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);

    return () => {
      this.listeners[event] = (this.listeners[event] || []).filter(cb => cb !== callback);
    };
  }

  /**
   * Emit an event to all registered listeners
   */
  emitEvent(event, data) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      });
    }
  }

  /**
   * Disconnect and clean up
   */
  disconnect() {
    this.isManuallyClosed = true;
    this._authenticated = false;
    this.stopHeartbeat();
    this.reconnectAttempts = this.maxReconnectAttempts;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.listeners = {};
  }

  /**
   * Check if connected
   */
  isConnected() {
    return this.ws && this.ws.readyState === WebSocket.OPEN;
  }
}

const auctionWebSocketService = new AuctionWebSocketService();
export default auctionWebSocketService;
