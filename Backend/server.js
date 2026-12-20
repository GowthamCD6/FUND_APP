const app = require('./src/app');
const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0';
const http = require('http');
const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const auctionBidHashSecret = process.env.AUCTION_BID_HASH_SECRET || process.env.JWT_SECRET;
const server = http.createServer(app);

const db = require('./src/config/db');
const checkAndInitializeDatabase = require('./src/utils/dbHealthCheck');
const setupGracefulShutdown = require('./src/utils/gracefulShutdown');
const fcmPushService = require('./src/services/fcmPushService');
const realtimeBroadcastService = require('./src/services/realtimeBroadcastService');

// Initialize WebSocket servers
const wss = new WebSocket.Server({ noServer: true, maxPayload: 16 * 1024, perMessageDeflate: false });
const chatWss = new WebSocket.Server({ noServer: true });

const defaultAuctionOrigins = [
  'https://fund.gowthamcd.in',
  'https://www.fund.gowthamcd.in',
];

const allowedAuctionOrigins = new Set([
  ...defaultAuctionOrigins,
  ...(process.env.AUCTION_WS_ALLOWED_ORIGINS || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean),
]);

// Handle WebSocket upgrade routing manually to prevent multi-listener conflicts
server.on('upgrade', (request, socket, head) => {
  try {
    const urlObj = new URL(request.url, 'http://localhost');
    const pathname = urlObj.pathname;

    if (pathname === '/api/auction') {
      const origin = request.headers.origin;
      const forwardedProto = String(request.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
      const cfVisitor = String(request.headers['cf-visitor'] || '').toLowerCase();
      const secureTransport =
        Boolean(request.socket.encrypted) ||
        forwardedProto === 'https' ||
        cfVisitor.includes('"https"');

      if (process.env.NODE_ENV === 'production' && !secureTransport) {
        console.warn('Auction WS upgrade rejected: insecure transport');
        socket.destroy();
        return;
      }

      if (origin && !allowedAuctionOrigins.has(origin)) {
        // Always allow local dev origins in non-production
        const isLocalDev =
          process.env.NODE_ENV !== 'production' &&
          /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
        if (!isLocalDev) {
          console.warn(`Auction WS upgrade rejected: disallowed origin "${origin}"`);
          socket.destroy();
          return;
        }
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (pathname === '/api/chat') {
      chatWss.handleUpgrade(request, socket, head, (ws) => {
        chatWss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  } catch (err) {
    console.error('Error during WebSocket upgrade routing:', err);
    socket.destroy();
  }
});

// Store active auction sessions & setup sessions (including admin-private privilege configuration)
const auctionSessions = new Map();
const setupSessions = new Map(); // String(groupId) -> { auctionId, groupId, groupName, auctionType, participantIds, joinedIds, declinedIds, cycleMonth, collectionPeriod, isRerun, drawStrategy, privilegedWinnerId }
const clientSessions = new Map();

// WebSocket connection handler
wss.on('connection', (ws, req) => {
  let clientId = null;
  let clientUserType = 'user';
  let isAuthenticated = false;
  let authenticating = false;
  let messageWindowStartedAt = Date.now();
  let messageCount = 0;

  const initSession = async (token) => {
    try {
      if (!process.env.JWT_SECRET || typeof token !== 'string' || token.length > 4096) {
        throw new Error('Invalid credentials');
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      const finalUserId = Number(decoded && (decoded.userId || decoded.id));
      const sessionId = typeof decoded?.sessionId === 'string' ? decoded.sessionId.trim() : '';
      if (!Number.isSafeInteger(finalUserId) || finalUserId <= 0 || !sessionId || sessionId.length < 16) {
        throw new Error('Invalid credentials');
      }

      const [users] = await db.promise().query(
        `SELECT u.id, u.name, u.role
         FROM user_sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.session_id = ?
           AND s.user_id = ?
           AND s.is_revoked = 0
           AND s.expires_at > NOW()
           AND u.is_active = 1
           AND u.deleted_at IS NULL
         LIMIT 1`,
        [sessionId, finalUserId]
      );
      if (users.length === 0) {
        throw new Error('Invalid credentials');
      }

      const [groupRows] = await db.promise().query(
        'SELECT group_id FROM user_grouping WHERE user_id = ?',
        [finalUserId]
      );
      if (ws.readyState !== WebSocket.OPEN) {
        return false;
      }

      const verifiedRole = String(users[0].role || '').toLowerCase() === 'admin' ? 'admin' : 'user';
      const finalUserIdString = String(users[0].id);
      clientId = crypto.randomBytes(16).toString('hex');
      clientUserType = verifiedRole;
      isAuthenticated = true;
      clientSessions.set(clientId, {
        ws,
        userId: finalUserIdString,
        userName: users[0].name || `User ${finalUserIdString}`,
        userType: verifiedRole,
        groupIds: new Set(groupRows.map(row => String(row.group_id))),
        timestamp: Date.now(),
      });
      realtimeBroadcastService.registerAuctionClient(clientId, clientSessions.get(clientId));

      console.log(`Auction WebSocket authenticated for user ${finalUserIdString}`);

      // Send connection confirmation
      ws.send(JSON.stringify({
        type: 'connected',
        data: { userType: verifiedRole }
      }));

      // Auto-expire any stale auctions older than 2 hours in setup, active or paused status
      db.promise().query(
        `UPDATE group_auctions 
         SET status = 'ended' 
         WHERE status IN ('setup', 'active', 'paused') 
           AND created_at < NOW() - INTERVAL 2 HOUR`
      ).catch(err => console.error('Error auto-expiring stale auctions on connect:', err));

      // Check for active or setup auctions for this user in the database on connection (only within last 2 hours)
      const fetchOnConnectQuery = async () => {
        try {
          const [rows] = await db.promise().query(
            `SELECT ga.id as auction_id, ga.group_id, ga.auction_type, ga.initial_amount, ga.duration, ga.status,
                    ga.cycle_month, ga.is_rerun, g.group_name, gap.joined_status
             FROM group_auctions ga
             JOIN \`groups\` g ON ga.group_id = g.id
             JOIN group_auction_participants gap ON ga.id = gap.auction_id
             WHERE gap.user_id = ? 
               AND ga.status IN ('setup', 'active')
               AND ga.created_at >= NOW() - INTERVAL 2 HOUR`,
            [finalUserId]
          );
          return rows;
        } catch (_) {
          const [rows] = await db.promise().query(
            `SELECT ga.id as auction_id, ga.group_id, ga.auction_type, ga.initial_amount, ga.duration, ga.status, g.group_name, gap.joined_status
             FROM group_auctions ga
             JOIN \`groups\` g ON ga.group_id = g.id
             JOIN group_auction_participants gap ON ga.id = gap.auction_id
             WHERE gap.user_id = ? 
               AND ga.status IN ('setup', 'active')
               AND ga.created_at >= NOW() - INTERVAL 2 HOUR`,
            [finalUserId]
          );
          return rows;
        }
      };

      fetchOnConnectQuery().then(async (rows) => {
        for (const row of rows) {
          if (row.status === 'setup' && row.joined_status === 'pending') {
            try {
              const [parts] = await db.promise().query(
                'SELECT user_id FROM group_auction_participants WHERE auction_id = ?',
                [row.auction_id]
              );
              const participantIds = parts.map(p => p.user_id);
              if (ws.readyState === WebSocket.OPEN) {
                // Sanitized invitation alert: NEVER expose privilegedWinnerId or drawStrategy
                ws.send(JSON.stringify({
                  type: 'auction_created_alert',
                  data: {
                    groupId: row.group_id,
                    groupName: row.group_name,
                    auctionType: row.auction_type,
                    cycleMonth: row.cycle_month || null,
                    isRerun: Boolean(row.is_rerun),
                    participantIds
                  }
                }));
              }
            } catch (err) {
              console.error('Error fetching participant IDs for connect alert:', err);
            }
          } else if (row.status === 'active') {
            const auctionId = `auction-${row.group_id}`;
            const activeAuction = auctionSessions.get(auctionId);
            if (activeAuction && ws.readyState === WebSocket.OPEN) {
              const elapsed = Math.floor((Date.now() - activeAuction.startTime) / 1000);
              const remainingTime = Math.max(0, activeAuction.duration - elapsed);
              ws.send(JSON.stringify({
                type: 'auction_started',
                data: {
                  groupId: activeAuction.groupId,
                  initialAmount: activeAuction.initialAmount,
                  duration: activeAuction.duration,
                  startTime: activeAuction.startTime,
                  remainingTime,
                  bids: activeAuction.bids.map(({ userId, userName, amount, timestamp, hash }) => ({
                    userId,
                    userName,
                    amount,
                    timestamp,
                    hash,
                  })),
                }
              }));
            }
          }
        }
      }).catch(err => console.error('Error fetching active/setup auctions on connection:', err));

      // If admin connects, sync current participant join statuses from setupSessions
      if (verifiedRole === 'admin') {
        setupSessions.forEach((sess) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
              type: 'auction_participants_sync',
              data: {
                groupId: sess.groupId,
                joinedUserIds: Array.from(sess.joinedIds || []),
                declinedUserIds: Array.from(sess.declinedIds || []),
              }
            }));
          }
        });
      }

      return true;
    } catch (err) {
      console.warn('Auction WebSocket authentication rejected');
      ws.close(err && err.name === 'Error' && err.code ? 1013 : 1008, 'Authentication failed');
      return false;
    }
  };

  try {
    // Accept credentials only in the first frame; never from URL query parameters.
    const authTimeout = setTimeout(() => {
      if (!isAuthenticated) ws.close(1008, 'Authentication timeout');
    }, 6000);
    ws.once('close', () => clearTimeout(authTimeout));

    // Handle incoming messages
    ws.on('message', async (message) => {
      const currentTime = Date.now();
      if (currentTime - messageWindowStartedAt >= 10000) {
        messageWindowStartedAt = currentTime;
        messageCount = 0;
      }
      if (++messageCount > 60) {
        ws.close(1008, 'Rate limit exceeded');
        return;
      }

      let parsed;
      try {
        parsed = JSON.parse(message);
      } catch (_) {
        ws.close(1007, 'Invalid message');
        return;
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        ws.close(1007, 'Invalid message');
        return;
      }
      const { type, data } = parsed;

      if (type === 'auth') {
        if (isAuthenticated || authenticating) {
          ws.close(1008, 'Already authenticated');
          return;
        }
        authenticating = true;
        await initSession(data && data.token);
        return;
      }

      if (!isAuthenticated) {
        ws.close(1008, 'Unauthenticated');
        return;
      }

      if (typeof type !== 'string' || !data || typeof data !== 'object' || Array.isArray(data)) {
        ws.close(1007, 'Invalid message');
        return;
      }

      try {
        await handleAuctionMessage(type, data, clientId, clientUserType);
      } catch (error) {
        console.error('Auction WebSocket action failed:', error.code || 'processing error');
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'error', data: { message: 'Auction request could not be completed.' } }));
        }
      }
    });

    // Handle disconnection
    ws.on('close', () => {
      if (clientId) {
        clientSessions.delete(clientId);
        realtimeBroadcastService.removeAuctionClient(clientId);
        console.log(`🔌 WebSocket disconnected: ${clientId}`);
      }
    });

    // Handle errors
    ws.on('error', (error) => {
      console.error('❌ WebSocket error:', error);
    });

  } catch (error) {
    console.error('WebSocket connection error:', error.message);
    ws.close(1008, 'Authentication failed');
  }
});

// Chat WebSocket Connection Handler
const chatClients = new Map(); // Store chat clients

chatWss.on('connection', async (ws, req) => {
  const earlyQueue = [];
  let closedEarly = false;
  const onEarlyMessage = (msg) => { if (earlyQueue.length < 25) earlyQueue.push(msg); };
  const onEarlyClose = () => { closedEarly = true; };
  ws.on('message', onEarlyMessage);
  ws.on('close', onEarlyClose);

  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const token = url.searchParams.get('token');

    if (!token || !process.env.JWT_SECRET) {
      ws.close(1008, 'Missing authentication');
      return;
    }

    // Verify JWT token & server-side session
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    const tokenUserId = Number(decoded && (decoded.userId || decoded.id));
    const sessionId = typeof decoded?.sessionId === 'string' ? decoded.sessionId.trim() : '';
    if (!Number.isSafeInteger(tokenUserId) || tokenUserId <= 0 || !sessionId || sessionId.length < 16) {
      ws.close(1008, 'Invalid session');
      return;
    }

    const [sessionUsers] = await db.promise().query(
      `SELECT u.id, u.name, u.role
       FROM user_sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.session_id = ?
         AND s.user_id = ?
         AND s.is_revoked = 0
         AND s.expires_at > NOW()
         AND u.is_active = 1
         AND u.deleted_at IS NULL
       LIMIT 1`,
      [sessionId, tokenUserId]
    );

    if (!sessionUsers || sessionUsers.length === 0 || closedEarly || ws.readyState !== WebSocket.OPEN) {
      try { ws.close(1008, 'Session expired or revoked'); } catch (_) {}
      return;
    }

    const activeUser = sessionUsers[0];
    const userId = String(activeUser.id);
    const userType = String(activeUser.role || '').trim().toLowerCase() === 'admin' ? 'Admin' : 'User';

    ws.off('message', onEarlyMessage);
    ws.off('close', onEarlyClose);
    
    // Store chat client session
    const clientId = `${userId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    chatClients.set(clientId, {
      ws,
      userId: Number(userId),
      userType,
      sessionId,
      rooms: new Set() // Store active rooms they are looking at
    });
    realtimeBroadcastService.registerChatClient(clientId, chatClients.get(clientId));

    // Mark user as Online in DB on WebSocket connection
    try {
      db.promise().query('UPDATE users SET is_online = 1 WHERE id = ?', [Number(userId)]);
      // Broadcast online status to chat clients
      chatClients.forEach(client => {
        if (client.ws.readyState === WebSocket.OPEN && client.userId !== Number(userId)) {
          client.ws.send(JSON.stringify({
            type: 'user_presence',
            data: { userId: Number(userId), isOnline: true }
          }));
        }
      });

      // Mark unread sent messages to this user as DELIVERED now that user is connected
      (async () => {
        try {
          const [deliveredRows] = await db.promise().query(
            `SELECT cm.id, cm.sender_id, cm.room_id 
             FROM chat_messages cm 
             WHERE (cm.room_id IN (SELECT room_id FROM chat_room_members WHERE user_id = ?) 
                    OR cm.room_id IN (SELECT room_id FROM private_conversations WHERE user1 = ? OR user2 = ?))
               AND cm.sender_id != ? 
               AND cm.status = 'SENT'`,
            [Number(userId), Number(userId), Number(userId), Number(userId)]
          );
          if (deliveredRows.length > 0) {
            const dIds = deliveredRows.map(r => r.id);
            await db.promise().query(
              `UPDATE chat_messages SET status = 'DELIVERED', delivered_at = COALESCE(delivered_at, CURRENT_TIMESTAMP) WHERE id IN (?)`,
              [dIds]
            );
            deliveredRows.forEach(row => {
              realtimeBroadcastService.broadcastMessageStatus(row.id, 'DELIVERED', row.room_id, row.sender_id);
            });
          }
        } catch (delivErr) {
          console.warn('Error marking messages DELIVERED on WS connect:', delivErr.message);
        }
      })();
    } catch (presErr) { console.error('Error setting user online:', presErr); }

    const handleChatMessage = async (message) => {
      try {
        const payload = JSON.parse(message);
        
        if (payload.type === 'ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong' }));
          }
          return;
        }
        else if (payload.type === 'join_room') {
          const client = chatClients.get(clientId);
          if (client && payload.roomId !== undefined && payload.roomId !== null) {
            client.rooms.add(payload.roomId);
            client.rooms.add(String(payload.roomId));
            client.rooms.add(Number(payload.roomId));
            console.log(`Client ${clientId} joined room ${payload.roomId}`);
          }
        } 
        else if (payload.type === 'leave_room') {
          const client = chatClients.get(clientId);
          if (client && payload.roomId !== undefined && payload.roomId !== null) {
            client.rooms.delete(payload.roomId);
            client.rooms.delete(String(payload.roomId));
            client.rooms.delete(Number(payload.roomId));
          }
        }
        else if (payload.type === 'typing_start' || payload.type === 'typing_stop' || payload.type === 'recording_start' || payload.type === 'recording_stop') {
          const { roomId } = payload.data || payload;
          if (!roomId) return;

          chatClients.forEach(client => {
            if (client.ws.readyState === WebSocket.OPEN && Number(client.userId) !== Number(userId)) {
              const isLooking = client.rooms.has(roomId) || client.rooms.has(String(roomId)) || client.rooms.has(Number(roomId));
              if (isLooking) {
                client.ws.send(JSON.stringify({
                  type: payload.type,
                  data: { roomId, userId: Number(userId), userName: decoded.name || 'User' }
                }));
              }
            }
          });
        }
        else if (payload.type === 'message_delivered') {
          const { messageId, roomId } = payload.data || payload;
          if (messageId) {
            try {
              await db.promise().query(
                "UPDATE chat_messages SET status = 'DELIVERED', delivered_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'SENT'",
                [messageId]
              );
            } catch (e) { }
            // Notify sender if connected
            chatClients.forEach(client => {
              if (client.ws.readyState === WebSocket.OPEN) {
                const isLooking = client.rooms.has(roomId) || client.rooms.has(String(roomId)) || client.rooms.has(Number(roomId));
                if (isLooking) {
                  client.ws.send(JSON.stringify({
                    type: 'message_status_update',
                    data: { messageId, status: 'DELIVERED' }
                  }));
                }
              }
            });
          }
        }
        else if (payload.type === 'mark_read') {
          // Client opened a room — mark messages from others as READ and notify senders
          const { roomId } = payload;
          if (!roomId) return;

          try {
            // Find which message IDs were unread (so we know whose messages to notify)
            const [unreadRows] = await db.promise().query(
              `SELECT id, sender_id FROM chat_messages WHERE (room_id = ? OR source_room_id = ?) AND sender_id != ? AND (read_at IS NULL OR status != 'READ')`,
              [roomId, roomId, Number(userId)]
            );

            if (unreadRows.length > 0) {
              // Mark them all read
              try {
                await db.promise().query(
                  `UPDATE chat_messages SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP), status = 'READ' WHERE (room_id = ? OR source_room_id = ?) AND sender_id != ? AND (read_at IS NULL OR status != 'READ')`,
                  [roomId, roomId, Number(userId)]
                );
              } catch (e) {
                await db.promise().query(
                  `UPDATE chat_messages SET read_at = CURRENT_TIMESTAMP WHERE (room_id = ? OR source_room_id = ?) AND sender_id != ? AND read_at IS NULL`,
                  [roomId, roomId, Number(userId)]
                );
              }

              // Gather unique sender IDs whose messages were just read
              const senderIds = [...new Set(unreadRows.map(r => Number(r.sender_id)))];
              const msgIds = unreadRows.map(r => r.id);

              // Broadcast read receipt to senders and room participants
              realtimeBroadcastService.broadcastReadReceipt(roomId, msgIds, Number(userId), senderIds);
            }
          } catch (e) {
            console.warn('[mark_read] WS error:', e.message);
          }
        }
        else if (payload.type === 'send_message') {
          // Send via WebSocket (fallback for POST API)
          const { roomId, text, replyTo } = payload.data;
          
          // Verify room and routing logic similar to chatController
          const [roomArr] = await db.promise().query('SELECT * FROM chat_rooms WHERE id = ? AND deleted_at IS NULL', [roomId]);
          if (roomArr.length === 0) return;
          const room = roomArr[0];

          let targetRoomId = roomId;
          let sourceRoomId = null;

          if (userType === 'User' && room.type === 'group_broadcast') {
            // Find the admin who created/manages this group
            let adminId = null;

            if (room.group_id) {
              const [groupRows] = await db.promise().query(
                'SELECT created_by FROM `groups` WHERE id = ? AND deleted_at IS NULL',
                [room.group_id]
              );
              if (groupRows.length > 0 && groupRows[0].created_by) {
                adminId = groupRows[0].created_by;
              }
            }

            // Fallback: first active admin if group has no creator
            if (!adminId) {
              const [adminUsers] = await db.promise().query(
                "SELECT id FROM users WHERE role = 'Admin' AND is_active = 1 AND deleted_at IS NULL ORDER BY id ASC LIMIT 1"
              );
              adminId = adminUsers.length > 0 ? adminUsers[0].id : 1;
            }

            const u1 = Math.min(userId, adminId);
            const u2 = Math.max(userId, adminId);
            
            const [existingConv] = await db.promise().query('SELECT room_id FROM private_conversations WHERE user1 = ? AND user2 = ?', [u1, u2]);
            
            if (existingConv.length > 0) {
              targetRoomId = existingConv[0].room_id;
            } else {
              const [insertRes] = await db.promise().query("INSERT INTO chat_rooms (type, group_id, user_id) VALUES ('private', NULL, ?)", [u2]);
              targetRoomId = insertRes.insertId;
              await db.promise().query('INSERT INTO private_conversations (user1, user2, room_id) VALUES (?, ?, ?)', [u1, u2, targetRoomId]);
              await db.promise().query("INSERT IGNORE INTO chat_room_members (room_id, user_id, role) VALUES (?, ?, 'Member'), (?, ?, 'Member')", [targetRoomId, u1, targetRoomId, u2]);
            }
            sourceRoomId = roomId;
          }

          let replyToMessageText = null;
          if (replyTo) {
            const [replyRows] = await db.promise().query('SELECT message FROM chat_messages WHERE id = ?', [replyTo]);
            if (replyRows.length > 0) {
              replyToMessageText = replyRows[0].message;
            }
          }

          // Fetch members to notify for group, community, or broadcast room
          let memberUserIds = [];
          if (room.type === 'group' || room.type === 'community') {
            const [memberRows] = await db.promise().query(
              'SELECT user_id FROM chat_room_members WHERE room_id = ?',
              [targetRoomId]
            );
            memberUserIds = memberRows.map(row => Number(row.user_id));
          } else if (room.type === 'group_broadcast') {
            const [memberRows] = await db.promise().query(
              'SELECT user_id FROM user_grouping WHERE group_id = ?',
              [room.group_id]
            );
            memberUserIds = memberRows.map(row => Number(row.user_id));
          } else if (room.type === 'private' || sourceRoomId) {
            const [privRows] = await db.promise().query(
              'SELECT user1, user2 FROM private_conversations WHERE room_id = ?',
              [targetRoomId]
            );
            if (privRows.length > 0) {
              memberUserIds = [Number(privRows[0].user1), Number(privRows[0].user2)];
            } else {
              const [memberRows] = await db.promise().query(
                'SELECT user_id FROM chat_room_members WHERE room_id = ?',
                [targetRoomId]
              );
              memberUserIds = memberRows.map(row => Number(row.user_id));
              if (room.user_id) memberUserIds.push(Number(room.user_id));
            }
          }

          // Determine initial status based on recipient WebSocket connectivity
          const initialStatus = realtimeBroadcastService.getRecipientDeliveryStatus(targetRoomId, memberUserIds, userId);
          const deliveredAt = initialStatus !== 'SENT' ? new Date() : null;
          const readAt = initialStatus === 'READ' ? new Date() : null;

          // Save message with initial delivery status
          let insertMsg;
          try {
            const [res] = await db.promise().query(
              "INSERT INTO chat_messages (room_id, sender_id, sender_type, message, source_room_id, message_type, reply_to, status, delivered_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
              [targetRoomId, userId, userType, text, sourceRoomId, 'text', replyTo || null, initialStatus, deliveredAt, readAt]
            );
            insertMsg = res;
          } catch (e) {
            const [res] = await db.promise().query(
              "INSERT INTO chat_messages (room_id, sender_id, sender_type, message, source_room_id, message_type, reply_to) VALUES (?, ?, ?, ?, ?, ?, ?)",
              [targetRoomId, userId, userType, text, sourceRoomId, 'text', replyTo || null]
            );
            insertMsg = res;
          }

          const msgData = {
            id: insertMsg.insertId,
            roomId: targetRoomId,
            sourceRoomId: sourceRoomId,
            senderId: Number(userId),
            senderType: userType,
            message: text,
            status: initialStatus,
            created_at: new Date(),
            sender_name: decoded.name || 'User',
            reply_to: replyTo || null,
            replied_to_message: replyToMessageText
          };

          // Broadcast to connected clients who are in this room, or notify members/admins
          const activeInRoomUsers = new Set();
          chatClients.forEach(client => {
            if (client.ws.readyState === WebSocket.OPEN) {
              const isSender = Number(client.userId) === Number(userId);
              const isAdmin = String(client.userType).toLowerCase() === 'admin';

              if (sourceRoomId) {
                // If it's a private reply from group broadcast, ONLY sender and admins should receive it.
                if (isSender || isAdmin) {
                  const isLookingAtRoom = client.rooms.has(targetRoomId) || client.rooms.has(String(targetRoomId)) || client.rooms.has(Number(targetRoomId)) || (isSender && (client.rooms.has(roomId) || client.rooms.has(String(roomId)) || client.rooms.has(Number(roomId))));
                  if (isLookingAtRoom) {
                    activeInRoomUsers.add(Number(client.userId));
                    client.ws.send(JSON.stringify({
                      type: 'new_message',
                      data: msgData
                    }));
                  } else {
                    client.ws.send(JSON.stringify({
                      type: 'new_message_notification',
                      data: msgData
                    }));
                  }
                }
              } else {
                // Standard room broadcast (not a private reply from group broadcast)
                const isLookingAtRoom = client.rooms.has(targetRoomId) || client.rooms.has(String(targetRoomId)) || client.rooms.has(Number(targetRoomId)) || client.rooms.has(roomId) || client.rooms.has(String(roomId)) || client.rooms.has(Number(roomId));
                const isMember = memberUserIds.includes(Number(client.userId));

                if (isLookingAtRoom) {
                  activeInRoomUsers.add(Number(client.userId));
                  client.ws.send(JSON.stringify({
                    type: 'new_message',
                    data: msgData
                  }));
                } else if (!isSender && (isMember || isAdmin)) {
                  // Notify other members or admin so chat list updates
                  client.ws.send(JSON.stringify({
                    type: 'new_message_notification',
                    data: msgData
                  }));
                }
              }
            }
          });

          // Dispatch FCM Push Notification to recipients who are offline or in the background
          const pushRecipients = memberUserIds.filter(id => id && id !== Number(userId) && !activeInRoomUsers.has(id));
          if (pushRecipients.length > 0) {
            fcmPushService.sendChatMessageAlert({
              senderId: Number(userId),
              senderName: decoded.name || (userType === 'Admin' ? 'Admin' : 'Member'),
              messageText: text,
              roomId: targetRoomId,
              recipientUserIds: pushRecipients,
            }).catch(e => console.error('Error dispatching chat push notification over WS:', e?.message));
          }
        }
      } catch (err) {
        console.error('Error handling chat WS message', err);
      }
    };
    ws.on('message', handleChatMessage);
    for (const queued of earlyQueue) {
      handleChatMessage(queued);
    }

    ws.on('close', async () => {
      chatClients.delete(clientId);
      realtimeBroadcastService.removeChatClient(clientId);
      console.log(`🔌 Chat WebSocket disconnected: ${clientId}`);
      try {
        await db.promise().query('UPDATE users SET is_online = 0, last_seen = CURRENT_TIMESTAMP WHERE id = ?', [Number(userId)]);
        chatClients.forEach(client => {
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify({
              type: 'user_presence',
              data: { userId: Number(userId), isOnline: false, lastSeen: new Date() }
            }));
          }
        });
      } catch (e) { }
    });

  } catch (error) {
    try { ws.close(1008, 'Authentication failed'); } catch (e) { }
  }
});

// Handle auction messages
async function handleAuctionMessage(type, data, clientId, userType) {
  if (type === 'ping') {
    const client = clientSessions.get(clientId);
    if (client && client.ws && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify({ type: 'pong' }));
    }
    return;
  }

  console.log(`Auction WebSocket action ${type} from ${userType}`);

  switch (type) {
    case 'start_auction':
      if (userType === 'admin') {
        await startAuction(data, clientId);
      }
      break;
    
    case 'place_bid':
      await placeBid(data, clientId);
      break;
    
    case 'pause_auction':
      if (userType === 'admin') {
        pauseAuction(data.groupId, clientId);
      }
      break;
    
    case 'resume_auction':
      if (userType === 'admin') {
        resumeAuction(data.groupId, clientId);
      }
      break;
    
    case 'end_auction':
      if (userType === 'admin') {
        await endAuction(data.groupId, clientId);
      }
      break;
    
    case 'reset_auction':
      if (userType === 'admin') {
        await resetAuction(data.groupId, clientId);
      }
      break;

    case 'set_auto_bid': {
      const { groupId, floorAmount, enabled } = data;
      const auctionId = `auction-${groupId}`;
      const auction = auctionSessions.get(auctionId);
      const client = clientSessions.get(clientId);
      if (auction && client) {
        if (!auction.autoBidders) {
          auction.autoBidders = new Map();
        }
        if (enabled) {
          auction.autoBidders.set(client.userId, {
            userId: client.userId,
            userName: client.userName,
            clientId,
            floorAmount: Number(floorAmount),
          });
          console.log(`🤖 Auto-bid enabled for ${client.userName} (floor: ₹${floorAmount})`);
        } else {
          auction.autoBidders.delete(client.userId);
          console.log(`🤖 Auto-bid disabled for ${client.userName}`);
        }
        if (client.ws?.readyState === WebSocket.OPEN) {
          client.ws.send(JSON.stringify({
            type: 'auto_bid_status',
            data: { enabled: Boolean(enabled), floorAmount: Number(floorAmount) }
          }));
        }
      }
      break;
    }

    case 'check_eligibility': {
      const { groupId } = data;
      const client = clientSessions.get(clientId);
      if (client) {
        (async () => {
          try {
            const [membershipRows] = await db.promise().query(
              `SELECT id FROM user_grouping WHERE group_id = ? AND user_id = ? LIMIT 1`,
              [groupId, client.userId]
            );

            // Check if current auction session is a re-run for a specific collection period
            const sess = setupSessions.get(String(groupId));
            let isRerunPeriod = Boolean(sess?.isRerun && sess?.collectionPeriod);
            let rerunPeriod = sess?.collectionPeriod || null;

            if (!isRerunPeriod) {
              try {
                const [rerunRows] = await db.promise().query(
                  `SELECT is_rerun, collection_period FROM group_auctions
                   WHERE group_id = ? AND status IN ('setup', 'active', 'paused')
                   ORDER BY id DESC LIMIT 1`,
                  [groupId]
                );
                if (rerunRows.length > 0 && rerunRows[0].is_rerun && rerunRows[0].collection_period) {
                  isRerunPeriod = true;
                  rerunPeriod = new Date(rerunRows[0].collection_period).toISOString().split('T')[0];
                }
              } catch (_) {}
            }

            const [existingWins] = isRerunPeriod && rerunPeriod
              ? await db.promise().query(
                  `SELECT id FROM group_auction_winners
                   WHERE group_id = ? AND winner_user_id = ? AND collection_period != ? AND deleted_at IS NULL LIMIT 1`,
                  [groupId, client.userId, rerunPeriod]
                )
              : await db.promise().query(
                  `SELECT id FROM group_auction_winners
                   WHERE group_id = ? AND winner_user_id = ? AND deleted_at IS NULL LIMIT 1`,
                  [groupId, client.userId]
                );

            const [overdueRows] = await db.promise().query(
              `SELECT id FROM monthly_collections WHERE group_id = ? AND user_id = ? AND status = 'overdue' AND deleted_at IS NULL LIMIT 1`,
              [groupId, client.userId]
            );

            const isMember = membershipRows.length > 0;
            const alreadyWon = existingWins.length > 0;
            const isOverdue = overdueRows.length > 0;
            const isEligible = isMember && !alreadyWon && !isOverdue;

            let reason = 'You are eligible to participate in this auction.';
            if (!isMember) reason = 'Ineligible: You are not an enrolled member of this chit group.';
            else if (alreadyWon) reason = 'Ineligible: You have already won an auction in this group.';
            else if (isOverdue) reason = 'Ineligible: You have overdue pending monthly installments.';

            if (client.ws?.readyState === WebSocket.OPEN) {
              client.ws.send(JSON.stringify({
                type: 'eligibility_status',
                data: {
                  groupId,
                  isEligible,
                  reason,
                  isMember,
                  alreadyWon,
                  isOverdue,
                }
              }));
            }
          } catch (err) {
            console.error('Error checking eligibility in WS:', err);
          }
        })();
      }
      break;
    }
    
    case 'setup_auction':
      if (userType === 'admin') {
        const {
          groupId,
          type: auctionType,
          participantIds = [],
          cycleMonth = null,
          collectionPeriod = null,
          isRerun = false,
          drawStrategy = 'random',
          privilegedWinnerId = null,
        } = data;
        try {
          // A. Mark any previous setup/active auctions for this group as ended
          await db.promise().query(
            "UPDATE group_auctions SET status = 'ended' WHERE group_id = ? AND status IN ('setup', 'active', 'paused')",
            [groupId]
          );

          // B. Create a new auction entry with status 'setup' (keeping privileged_winner_id admin-only)
          let auctionId;
          const cleanStrategy = drawStrategy === 'privilege' || drawStrategy === 'manual' ? 'privilege' : 'random';
          const privWinnerNum = cleanStrategy === 'privilege' && privilegedWinnerId ? Number(privilegedWinnerId) : null;
          const cleanPeriod = collectionPeriod ? String(collectionPeriod).split('T')[0] : null;
          try {
            const [result] = await db.promise().query(
              `INSERT INTO group_auctions
               (group_id, auction_type, initial_amount, duration, status, cycle_month, collection_period, is_rerun, draw_strategy, privileged_winner_id)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [groupId, auctionType, 0.00, 300, 'setup', cycleMonth ? Number(cycleMonth) : null, cleanPeriod, isRerun ? 1 : 0, cleanStrategy, privWinnerNum]
            );
            auctionId = result.insertId;
          } catch (_) {
            const [result] = await db.promise().query(
              "INSERT INTO group_auctions (group_id, auction_type, initial_amount, duration, status) VALUES (?, ?, ?, ?, ?)",
              [groupId, auctionType, 0.00, 300, 'setup']
            );
            auctionId = result.insertId;
          }

          // C. Add the participants to the auction
          if (participantIds && participantIds.length > 0) {
            const insertPromises = participantIds.map(pid => {
              return db.promise().query(
                "INSERT INTO group_auction_participants (auction_id, user_id, joined_status) VALUES (?, ?, 'pending')",
                [auctionId, pid]
              );
            });
            await Promise.all(insertPromises);
          }

          // D. Fetch group name for the broadcast notification
          const [rows] = await db.promise().query(
            'SELECT group_name FROM `groups` WHERE id = ?',
            [groupId]
          );
          const groupName = rows[0]?.group_name || 'Group';

          // Store setup session metadata in memory (privilegedWinnerId strictly kept server/admin-side)
          setupSessions.set(String(groupId), {
            auctionId,
            groupId: Number(groupId),
            groupName,
            auctionType,
            participantIds: participantIds.map(pid => String(pid)),
            joinedIds: new Set(),
            declinedIds: new Set(),
            cycleMonth: cycleMonth ? Number(cycleMonth) : null,
            collectionPeriod: cleanPeriod,
            isRerun: Boolean(isRerun),
            drawStrategy: cleanStrategy,
            privilegedWinnerId: privWinnerNum ? String(privWinnerNum) : null,
          });

          // E. Broadcast setup alert to selected participants (NEVER include privilegedWinnerId or drawStrategy!)
          const safeAlertData = {
            groupId,
            groupName,
            auctionType, // 'betting' or 'random'
            cycleMonth: cycleMonth ? Number(cycleMonth) : null,
            isRerun: Boolean(isRerun),
            participantIds
          };

          const participantIdSet = new Set((participantIds || []).map(pid => String(pid)));
          clientSessions.forEach((session) => {
            const match = participantIdSet.has(String(session.userId));
            if (match && session.ws.readyState === WebSocket.OPEN) {
              session.ws.send(JSON.stringify({
                type: 'auction_created_alert',
                data: safeAlertData
              }));
            }
          });

          // Also broadcast via realtimeBroadcastService (reaches users connected on Chat WS)
          try {
            realtimeBroadcastService.broadcastAuctionAlert(safeAlertData, participantIds);
          } catch (_) {}

          // Dispatch FCM Push Notification so mobile app users receive invitation even when backgrounded
          fcmPushService.sendAuctionInvitationAlert(groupId, auctionType, participantIds, {
            cycleMonth: cycleMonth ? Number(cycleMonth) : null,
            isRerun: Boolean(isRerun),
          }).catch(err => console.error('Error sending FCM auction invitation alert:', err?.message));

          // Acknowledge back to Admin sessions
          clientSessions.forEach((session) => {
            if (String(session.userType).toLowerCase() === 'admin' && session.ws.readyState === WebSocket.OPEN) {
              session.ws.send(JSON.stringify({
                type: 'auction_setup_confirmed',
                data: {
                  groupId,
                  auctionId,
                  joinedUserIds: [],
                  declinedUserIds: [],
                }
              }));
            }
          });
        } catch (err) {
          console.error('Error setting up auction in DB:', err);
        }
      }
      break;
    
    case 'roll_dice':
      if (userType === 'admin') {
        const { groupId, duration, finalValue, winner, initialAmount } = data;
        const rollInitialAmount = Number(initialAmount) || 0;
        const rollDurationMs = Number(duration) || 30000;

        // Enforce server-stored privileged winner if configured (still NEVER disclosed to users during roll)
        const sess = setupSessions.get(String(groupId));
        let resolvedWinner = winner;
        let resolvedFinalValue = finalValue;

        if (sess && sess.drawStrategy === 'privilege' && sess.privilegedWinnerId && !resolvedWinner) {
          const privIdx = sess.participantIds.findIndex(id => String(id) === String(sess.privilegedWinnerId));
          const maxDice = Math.min(Math.max(sess.participantIds.length, 1), 6);
          if (privIdx >= 0) {
            resolvedFinalValue = (privIdx % maxDice) + 1;
            const [uRows] = await db.promise().query('SELECT id, name, phone FROM users WHERE id = ? LIMIT 1', [sess.privilegedWinnerId]);
            if (uRows.length > 0) {
              resolvedWinner = {
                id: String(uRows[0].id),
                userId: uRows[0].id,
                name: uRows[0].name,
                phone: uRows[0].phone,
                avatar: (uRows[0].name || 'U').substring(0, 2).toUpperCase(),
              };
            }
          }
        }

        try {
          db.promise().query(
            "UPDATE group_auctions SET status = 'active', initial_amount = ?, duration = ? WHERE group_id = ? AND status = 'setup'",
            [rollInitialAmount, Math.floor(rollDurationMs / 1000), groupId]
          );
        } catch (err) {
          console.error('Error updating auction status to active (roll_dice) in DB:', err);
        }

        // Broadcast normal dice rolling event — NEVER include any privilege indicator
        clientSessions.forEach((session) => {
          if (session.ws.readyState === WebSocket.OPEN) {
            session.ws.send(JSON.stringify({
              type: 'dice_rolling',
              data: {
                groupId,
                duration: rollDurationMs,
                finalValue: resolvedFinalValue,
                winner: resolvedWinner,
                initialAmount: rollInitialAmount,
              }
            }));
          }
        });

        // Mark group_auctions as ended after the dice animation finishes;
        // Admin explicitly confirms Month X via /admin/groups/saveAuctionWinner (or re-runs cleanly)
        setTimeout(() => {
          db.promise().query(
            "UPDATE group_auctions SET status = 'ended' WHERE group_id = ? AND status IN ('setup', 'active')",
            [groupId]
          ).catch(err => console.error('Error ending random auction in DB:', err));
          console.log(`🎲 Random draw animation completed after ${rollDurationMs / 1000}s for group ${groupId}`);
        }, rollDurationMs);
      }
      break;
    
    case 'join_auction':
    case 'user_joined_auction': {
      const client = clientSessions.get(clientId);
      const groupId = data?.groupId;
      const userId = String(client?.userId || data?.userId || '');
      if (groupId && userId) {
        try {
          const [auctions] = await db.promise().query(
            "SELECT id FROM group_auctions WHERE group_id = ? AND status IN ('setup', 'active') ORDER BY id DESC LIMIT 1",
            [groupId]
          );

          if (auctions.length > 0) {
            const auctionId = auctions[0].id;
            await db.promise().query(
              "UPDATE group_auction_participants SET joined_status = 'joined', joined_at = NOW() WHERE auction_id = ? AND user_id = ?",
              [auctionId, userId]
            );
          }

          const sess = setupSessions.get(String(groupId));
          if (sess) {
            sess.joinedIds.add(String(userId));
            sess.declinedIds.delete(String(userId));
          }

          const joinedUserIds = sess ? Array.from(sess.joinedIds) : [String(userId)];

          // Broadcast to admins that this user has approved/joined
          clientSessions.forEach((session) => {
            if (String(session.userType).toLowerCase() === 'admin' && session.ws.readyState === WebSocket.OPEN) {
              session.ws.send(JSON.stringify({
                type: 'user_joined_auction',
                data: {
                  groupId,
                  userId: String(userId),
                  joinedUserIds,
                }
              }));
            }
          });

          // Acknowledge back to the joining user
          if (client?.ws?.readyState === WebSocket.OPEN) {
            client.ws.send(JSON.stringify({
              type: 'user_join_ack',
              data: { groupId, userId: String(userId), joined: true }
            }));
          }
        } catch (err) {
          console.error('Error updating user join status in DB:', err);
        }
      }
      break;
    }

    case 'user_declined_auction': {
      const client = clientSessions.get(clientId);
      const groupId = data?.groupId;
      const userId = String(client?.userId || data?.userId || '');
      if (groupId && userId) {
        try {
          const [auctions] = await db.promise().query(
            "SELECT id FROM group_auctions WHERE group_id = ? AND status IN ('setup', 'active') ORDER BY id DESC LIMIT 1",
            [groupId]
          );
          if (auctions.length > 0) {
            try {
              await db.promise().query(
                "UPDATE group_auction_participants SET joined_status = 'declined', joined_at = NOW() WHERE auction_id = ? AND user_id = ?",
                [auctions[0].id, userId]
              );
            } catch (_) {}
          }
          const sess = setupSessions.get(String(groupId));
          if (sess) {
            sess.declinedIds.add(String(userId));
            sess.joinedIds.delete(String(userId));
          }
          const declinedUserIds = sess ? Array.from(sess.declinedIds) : [String(userId)];
          clientSessions.forEach((session) => {
            if (String(session.userType).toLowerCase() === 'admin' && session.ws.readyState === WebSocket.OPEN) {
              session.ws.send(JSON.stringify({
                type: 'user_declined_auction',
                data: { groupId, userId: String(userId), declinedUserIds }
              }));
            }
          });
        } catch (err) {
          console.error('Error updating user declined status:', err);
        }
      }
      break;
    }

    default:
      console.warn('Unknown message type:', type);
  }
}

// Auction functions
async function startAuction(data, adminClientId) {
  const groupId = Number(data.groupId);
  const initialAmount = Number(data.initialAmount);
  const duration = Number(data.duration);
  const adminClient = clientSessions.get(adminClientId);
  if (
    !Number.isSafeInteger(groupId) || groupId <= 0 ||
    !Number.isSafeInteger(initialAmount) || initialAmount <= 0 ||
    !Number.isSafeInteger(duration) || duration < 30 || duration > 3600
  ) {
    adminClient?.ws?.send(JSON.stringify({ type: 'error', data: { message: 'Invalid auction settings' } }));
    return;
  }

  let auctionRow;
  try {
    const [rows] = await db.promise().query(
      `SELECT id FROM group_auctions
       WHERE group_id = ? AND status = 'setup'
       ORDER BY id DESC LIMIT 1`,
      [groupId]
    );
    if (rows.length === 0) {
      adminClient?.ws?.send(JSON.stringify({ type: 'error', data: { message: 'No auction setup is available for this group' } }));
      return;
    }

    auctionRow = rows[0];
    const [result] = await db.promise().query(
      "UPDATE group_auctions SET status = 'active', initial_amount = ?, duration = ? WHERE id = ? AND status = 'setup'",
      [initialAmount, duration, auctionRow.id]
    );
    if (result.affectedRows !== 1) {
      adminClient?.ws?.send(JSON.stringify({ type: 'error', data: { message: 'Auction is no longer available to start' } }));
      return;
    }
  } catch (error) {
    console.error('Auction start failed:', error.code || 'database error');
    adminClient?.ws?.send(JSON.stringify({ type: 'error', data: { message: 'Auction could not be started. Please try again.' } }));
    return;
  }

  const auctionId = `auction-${groupId}`;
  const auction = {
    groupId,
    initialAmount,
    duration,
    dbAuctionId: auctionRow.id,
    startTime: Date.now(),
    status: 'active',
    bids: [],
    adminClientId,
    participants: new Set(),
  };

  auctionSessions.set(auctionId, auction);

  // Broadcast to all clients
  broadcastToGroup(groupId, {
    type: 'auction_started',
    data: {
      groupId,
      initialAmount,
      duration,
      startTime: auction.startTime,
    }
  });

  // High-Priority FCM Push Notification to all group subscribers (wakes up killed app)
  fcmPushService.sendAuctionStartAlert(groupId, initialAmount).catch(err => {
    console.error('Error sending auction start push notification:', err);
  });

  // Start timer broadcast every second
  const timerInterval = setInterval(() => {
    const auction = auctionSessions.get(auctionId);
    if (!auction) {
      clearInterval(timerInterval);
      return;
    }

    const elapsed = Math.floor((Date.now() - auction.startTime) / 1000);
    const remainingTime = Math.max(0, auction.duration - elapsed);

    broadcastToGroup(groupId, {
      type: 'time_update',
      data: { groupId, remainingTime, elapsed }
    });

    if (remainingTime === 0) {
      clearInterval(timerInterval);
      endAuction(groupId, adminClientId);
    }
  }, 1000);

  auction.timerInterval = timerInterval;
  console.log(`🎯 Auction started: ${auctionId}`);
}

function placeBid(data, clientId) {
  const auction = data && Number.isSafeInteger(Number(data.groupId))
    ? auctionSessions.get(`auction-${Number(data.groupId)}`)
    : null;
  const queued = (auction && auction.bidQueue) || Promise.resolve();
  const task = queued.then(() => processBid(data, clientId));
  if (auction) {
    auction.bidQueue = task.catch((err) => {
      console.error('Auction bid processing failed:', err.code || 'database error');
    });
  }
  return task;
}

async function processBid(data, clientId) {
  const client = clientSessions.get(clientId);
  if (!client || !client.ws) {
    return;
  }

  const { groupId, amount, idempotencyKey } = data || {};
  const numericGroupId = Number(groupId);
  if (!Number.isSafeInteger(numericGroupId) || numericGroupId <= 0) {
    client.ws.send(JSON.stringify({ type: 'error', data: { message: 'Invalid group' } }));
    return;
  }
  const auctionId = `auction-${groupId}`;
  const auction = auctionSessions.get(auctionId);

  if (!auction || auction.status !== 'active') {
    client.ws.send(JSON.stringify({
      type: 'error',
      data: { message: 'Auction not found or not active' }
    }));
    return;
  }

  // 1. Identity Verification: Always use server session identity, NEVER trust client identity
  const userId = client.userId;
  const userName = client.userName;
  let serverTimestamp = Date.now();

  // 2. Clock & Remaining Time Verification: Check server clock
  const elapsed = Math.floor((serverTimestamp - auction.startTime) / 1000);
  const remainingTime = Math.max(0, auction.duration - elapsed);
  if (remainingTime <= 0) {
    client.ws.send(JSON.stringify({
      type: 'error',
      data: { message: 'Auction time has expired' }
    }));
    return;
  }

  // 3. Idempotency Check: Prevent duplicate bids from network retries
  if (!auction.processedIdempotencyKeys) {
    auction.processedIdempotencyKeys = new Set();
  }
  if (
    typeof idempotencyKey !== 'string' ||
    !/^[A-Za-z0-9._:-]{1,128}$/.test(idempotencyKey)
  ) {
    client.ws.send(JSON.stringify({ type: 'error', data: { message: 'Invalid bid request' } }));
    return;
  }
  if (auction.processedIdempotencyKeys.has(idempotencyKey)) {
    client.ws.send(JSON.stringify({ type: 'bid_duplicate', data: { groupId: numericGroupId } }));
    return;
  }

  // 4. Group Enrollment Check: Is user an enrolled member of this group?
  try {
    const [membershipRows] = await db.promise().query(
      `SELECT id FROM user_grouping WHERE group_id = ? AND user_id = ? LIMIT 1`,
      [groupId, userId]
    );

    if (!membershipRows || membershipRows.length === 0) {
      client.ws.send(JSON.stringify({
        type: 'error',
        data: { message: 'MEMBERSHIP RESTRICTION: You are not an enrolled member of this chit group.' }
      }));
      return;
    }
  } catch (memErr) {
    console.error('Auction membership check failed:', memErr.code || 'database error');
    client.ws.send(JSON.stringify({ type: 'error', data: { message: 'Bid eligibility could not be verified. Please try again.' } }));
    return;
  }

  // 5. Ineligibility Check: Has user already won an auction in another cycle for this group?
  try {
    const sess = setupSessions.get(String(groupId));
    let isRerunPeriod = Boolean(sess?.isRerun && sess?.collectionPeriod);
    let rerunPeriod = sess?.collectionPeriod || null;

    if (!isRerunPeriod) {
      const [rerunRows] = await db.promise().query(
        `SELECT is_rerun, collection_period FROM group_auctions
         WHERE group_id = ? AND status IN ('setup', 'active', 'paused')
         ORDER BY id DESC LIMIT 1`,
        [groupId]
      );
      if (rerunRows.length > 0 && rerunRows[0].is_rerun && rerunRows[0].collection_period) {
        isRerunPeriod = true;
        rerunPeriod = new Date(rerunRows[0].collection_period).toISOString().split('T')[0];
      }
    }

    const [existingWins] = isRerunPeriod && rerunPeriod
      ? await db.promise().query(
          `SELECT id FROM group_auction_winners WHERE group_id = ? AND (winner_user_id = ? OR LOWER(winner_name) = LOWER(?)) AND collection_period != ? AND deleted_at IS NULL LIMIT 1`,
          [groupId, userId, userName, rerunPeriod]
        )
      : await db.promise().query(
          `SELECT id FROM group_auction_winners WHERE group_id = ? AND (winner_user_id = ? OR LOWER(winner_name) = LOWER(?)) AND deleted_at IS NULL LIMIT 1`,
          [groupId, userId, userName]
        );

    if (existingWins && existingWins.length > 0) {
      client.ws.send(JSON.stringify({
        type: 'error',
        data: { message: 'STRICT RULE: You have ALREADY won an auction in a previous cycle for this group and cannot participate again.' }
      }));
      return;
    }
  } catch (err) {
    console.error('Auction winner eligibility check failed:', err.code || 'database error');
    client.ws.send(JSON.stringify({ type: 'error', data: { message: 'Bid eligibility could not be verified. Please try again.' } }));
    return;
  }

  // 5. Defaulter Check: Is the user overdue on any monthly collections for this group?
  try {
    const [overdueRows] = await db.promise().query(
      `SELECT id FROM monthly_collections WHERE group_id = ? AND user_id = ? AND status = 'overdue' AND deleted_at IS NULL LIMIT 1`,
      [groupId, userId]
    );

    if (overdueRows && overdueRows.length > 0) {
      client.ws.send(JSON.stringify({
        type: 'error',
        data: { message: 'ELIGIBILITY RESTRICTION: You have overdue pending payments for this group and are ineligible to place bids.' }
      }));
      return;
    }
  } catch (defaulterErr) {
    console.error('Auction payment eligibility check failed:', defaulterErr.code || 'database error');
    client.ws.send(JSON.stringify({ type: 'error', data: { message: 'Bid eligibility could not be verified. Please try again.' } }));
    return;
  }

  // 6. Minimum Bid Decrement Validation
  let currentLowest = auction.initialAmount;
  if (auction.bids.length > 0) {
    currentLowest = Math.min(...auction.bids.map(b => b.amount));
  }

  const MIN_BID_STEP = 500; // minimum bid decrement step ₹500
  const bidAmount = Number(amount);

  if (!Number.isSafeInteger(bidAmount) || bidAmount <= 0) {
    client.ws.send(JSON.stringify({
      type: 'error',
      data: { message: 'Invalid bid amount' }
    }));
    return;
  }

  if (bidAmount > currentLowest - MIN_BID_STEP) {
    client.ws.send(JSON.stringify({
      type: 'error',
      data: { 
        message: `Your bid must be at least ₹${MIN_BID_STEP.toLocaleString('en-IN')} lower than the current lowest bid (Maximum allowable bid: ₹${(currentLowest - MIN_BID_STEP).toLocaleString('en-IN')})` 
      }
    }));
    return;
  }

  serverTimestamp = Date.now();
  const currentRemainingTime = Math.max(
    0,
    auction.duration - Math.floor((serverTimestamp - auction.startTime) / 1000)
  );
  if (auctionSessions.get(auctionId) !== auction || auction.status !== 'active' || currentRemainingTime <= 0) {
    client.ws.send(JSON.stringify({
      type: 'error',
      data: { message: 'Auction is no longer accepting bids' }
    }));
    return;
  }

  // 7. Hash and persist the accepted bid before mutating live state.
  const previousHash = auction.lastBidHash || '0'.repeat(64);
  const bidRecord = {
    userId,
    userName,
    amount: bidAmount,
    timestamp: serverTimestamp,
  };
  bidRecord.hash = crypto
    .createHmac('sha256', auctionBidHashSecret)
    .update(`${previousHash}:${JSON.stringify({
      groupId: numericGroupId,
      auctionId: auction.dbAuctionId,
      userId: String(userId),
      amount: bidAmount,
      timestamp: serverTimestamp,
      idempotencyKey,
    })}`)
    .digest('hex');

  try {
    await db.promise().query(
      `INSERT INTO group_auction_bids
       (auction_id, user_id, bid_amount, idempotency_key, server_timestamp, previous_hash, bid_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [auction.dbAuctionId, userId, bidAmount, idempotencyKey, serverTimestamp, previousHash, bidRecord.hash]
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      auction.processedIdempotencyKeys.add(idempotencyKey);
      client.ws.send(JSON.stringify({ type: 'bid_duplicate', data: { groupId: numericGroupId } }));
      return;
    }
    console.error('Auction bid persistence failed:', error.code || 'database error');
    client.ws.send(JSON.stringify({ type: 'error', data: { message: 'Bid could not be recorded. Please try again.' } }));
    return;
  }

  // 8. Anti-Sniping Protection: If a bid arrives in the final 30 seconds, extend clock by 30 seconds.
  let antiSnipingExtended = false;
  let updatedRemainingTime = currentRemainingTime;
  if (currentRemainingTime <= 30) {
    const extensionSeconds = 30;
    auction.duration += extensionSeconds;
    antiSnipingExtended = true;
    updatedRemainingTime = Math.max(0, auction.duration - Math.floor((serverTimestamp - auction.startTime) / 1000));
    console.log(`⏱️ [Anti-Sniping] Extended clock by ${extensionSeconds}s for group ${groupId}. New remaining: ${updatedRemainingTime}s`);
  }

  // 9. Record bid in live state.
  auction.lastBidHash = bidRecord.hash;
  auction.bids.push(bidRecord);
  auction.processedIdempotencyKeys.add(idempotencyKey);

  auction.participants.add(userId);

  console.log(`💰 Verified bid accepted: ${userName} (#${userId}) - ₹${bidAmount} (serverTime: ${new Date(serverTimestamp).toISOString()})`);

  // 10. Broadcast verified bid to authorized group clients.
  broadcastToGroup(groupId, {
    type: 'bid_placed',
    data: {
      groupId,
      userId,
      userName,
      amount: bidAmount,
      timestamp: serverTimestamp,
      hash: bidRecord.hash,
      totalBids: auction.bids.length,
      antiSnipingExtended,
      newRemainingTime: updatedRemainingTime,
      newDuration: auction.duration,
    }
  });

  // 11. Process Auto-Bidders (Proxy Bidding)
  if (auction.autoBidders && auction.autoBidders.size > 0) {
    setTimeout(() => {
      for (const [autoUserId, autoBid] of auction.autoBidders.entries()) {
        if (String(autoUserId) !== String(userId)) {
          const nextBidAmount = bidAmount - MIN_BID_STEP;
          if (nextBidAmount >= autoBid.floorAmount) {
            console.log(`🤖 [Auto-Bid] Executing automated bid for ${autoBid.userName} at ₹${nextBidAmount}`);
            placeBid({
              groupId,
              amount: nextBidAmount,
              idempotencyKey: `autobid-${autoUserId}-${nextBidAmount}-${Date.now()}`
            }, autoBid.clientId).catch(err => {
              console.error('Auto-bid processing failed:', err.code || 'processing error');
            });
            break;
          }
        }
      }
    }, 1200);
  }
}

function pauseAuction(groupId, adminClientId) {
  const auctionId = `auction-${groupId}`;
  const auction = auctionSessions.get(auctionId);

  if (auction && auction.timerInterval) {
    clearInterval(auction.timerInterval);
    auction.status = 'paused';
    
    db.promise().query(
      "UPDATE group_auctions SET status = 'paused' WHERE group_id = ? AND status = 'active'",
      [groupId]
    ).catch(err => console.error('Error pausing auction in DB:', err));

    broadcastToGroup(groupId, {
      type: 'auction_paused',
      data: { groupId }
    });
  }
}

function resumeAuction(groupId, adminClientId) {
  const auctionId = `auction-${groupId}`;
  const auction = auctionSessions.get(auctionId);

  if (auction && auction.status === 'paused') {
    auction.status = 'active';
    auction.startTime = Date.now() - (auction.duration - auction.remainingTime) * 1000;

    db.promise().query(
      "UPDATE group_auctions SET status = 'active' WHERE group_id = ? AND status = 'paused'",
      [groupId]
    ).catch(err => console.error('Error resuming auction in DB:', err));

    const timerInterval = setInterval(() => {
      const auction = auctionSessions.get(auctionId);
      if (!auction) {
        clearInterval(timerInterval);
        return;
      }

      const elapsed = Math.floor((Date.now() - auction.startTime) / 1000);
      const remainingTime = Math.max(0, auction.duration - elapsed);

      broadcastToGroup(groupId, {
        type: 'time_update',
        data: { remainingTime }
      });

      if (remainingTime === 0) {
        clearInterval(timerInterval);
        endAuction(groupId, adminClientId);
      }
    }, 1000);

    auction.timerInterval = timerInterval;

    broadcastToGroup(groupId, {
      type: 'auction_resumed',
      data: { groupId }
    });
  }
}

async function endAuction(groupId, adminClientId) {
  const auctionId = `auction-${groupId}`;
  const auction = auctionSessions.get(auctionId);

  if (!auction) return;
  if (!['active', 'paused'].includes(auction.status)) return;

  auction.status = 'ending';
  if (auction.bidQueue) {
    await auction.bidQueue;
  }
  if (auctionSessions.get(auctionId) !== auction || auction.status !== 'ending') {
    return;
  }

  if (auction.timerInterval) {
    clearInterval(auction.timerInterval);
  }

  auction.status = 'ended';

  try {
    await db.promise().query(
      "UPDATE group_auctions SET status = 'ended' WHERE id = ? AND status IN ('active', 'paused')",
      [auction.dbAuctionId]
    );
  } catch (err) {
    console.error('Error ending auction in DB:', err.code || 'database error');
  }

  // Find winner (lowest bid)
  let winner = null;
  if (auction.bids.length > 0) {
    const minBid = auction.bids.reduce((min, bid) => 
      bid.amount < min.amount ? bid : min
    );
    winner = minBid;
  }

  // Financial calculations for post-auction summary screen
  const initialAmount = Number(auction.initialAmount || 100000);
  const winningBid = winner ? Number(winner.amount) : initialAmount;
  const discountAmount = Math.max(0, initialAmount - winningBid);
  const commission = Math.round(initialAmount * 0.05); // 5% foreman commission
  const netDividendPool = Math.max(0, discountAmount - commission);
  
  const totalMembers = 20; // standard chit cycle pool
  const dividendPerMember = Math.round(netDividendPool / totalMembers);
  const baseMonthlyInstallment = Math.round(initialAmount / totalMembers);
  const nextInstallmentAmount = Math.max(0, baseMonthlyInstallment - dividendPerMember);

  const summary = {
    chitValue: initialAmount,
    winningBid: winningBid,
    discountAmount: discountAmount,
    commission: commission,
    netDividendPool: netDividendPool,
    totalMembers: totalMembers,
    dividendPerMember: dividendPerMember,
    baseMonthlyInstallment: baseMonthlyInstallment,
    nextInstallmentAmount: nextInstallmentAmount,
  };

  broadcastToGroup(groupId, {
    type: 'auction_ended',
    data: {
      groupId,
      winner: winner ? {
        userId: winner.userId,
        userName: winner.userName,
        amount: winner.amount,
        timestamp: winner.timestamp,
      } : null,
      summary,
      totalBids: auction.bids.length,
    }
  });

  // High-Priority FCM Push Notification with auction results & member dividend
  fcmPushService.sendAuctionResultAlert(groupId, winner, summary).catch(err => {
    console.error('Error sending auction result push notification:', err);
  });

  // Note: Final DB persistence is confirmed explicitly by Admin via /admin/groups/saveAuctionWinner
  // using the selected cycleMonth so re-runs and cycle mapping stay 100% accurate.

  auctionSessions.delete(auctionId);
  console.log(`🏁 Auction ended: ${auctionId}`);
}

async function resetAuction(groupId, adminClientId) {
  const auctionId = `auction-${groupId}`;
  const auction = auctionSessions.get(auctionId);

  if (auction && auction.bidQueue) {
    auction.status = 'resetting';
    await auction.bidQueue;
  }

  if (auction && auction.timerInterval) {
    clearInterval(auction.timerInterval);
  }

  db.promise().query(
    "UPDATE group_auctions SET status = 'ended' WHERE group_id = ? AND status IN ('setup', 'active', 'paused')",
    [groupId]
  ).catch(err => console.error('Error resetting auction in DB:', err));

  auctionSessions.delete(auctionId);
  setupSessions.delete(String(groupId));

  broadcastToGroup(groupId, {
    type: 'auction_reset',
    data: { groupId }
  });

  console.log(`🔄 Auction reset: ${auctionId}`);
}

// Broadcast to all clients in a group
function broadcastToGroup(groupId, message) {
  clientSessions.forEach((session) => {
    if (
      session.ws.readyState === WebSocket.OPEN &&
      (session.userType === 'admin' || session.groupIds.has(String(groupId)))
    ) {
      session.ws.send(JSON.stringify(message));
    }
  });
}

// Save auction winner to database
async function saveAuctionWinnerToDb(groupId, winner) {
  try {
    // 1. Fetch phone number from the database for the winner
    const [userRows] = await db.promise().query(
      'SELECT phone FROM users WHERE id = ?',
      [winner.userId]
    );
    const winnerPhone = userRows[0]?.phone || null;

    // 2. Determine the current collection period (e.g. YYYY-MM-01)
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const collectionPeriod = `${year}-${month}-01`;
    const auctionDate = now.toISOString().slice(0, 10); // YYYY-MM-DD

    // 3. Insert or update the winner details
    const query = `
      INSERT INTO group_auction_winners 
      (group_id, collection_period, winner_user_id, winner_name, winner_member_phone, amount_taken, auction_date, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
      ON DUPLICATE KEY UPDATE 
        winner_user_id = VALUES(winner_user_id),
        winner_name = VALUES(winner_name),
        winner_member_phone = VALUES(winner_member_phone),
        amount_taken = VALUES(amount_taken),
        auction_date = VALUES(auction_date),
        updated_at = NOW()
    `;
    
    await db.promise().query(query, [
      groupId,
      collectionPeriod,
      winner.userId,
      winner.userName,
      winnerPhone,
      winner.amount,
      auctionDate,
    ]);

    console.log(`💾 Auction winner saved to database: ${winner.userName}`);
  } catch (error) {
    console.error('Error saving auction winner:', error);
  }
}

app.get("/", (req, res) => {
  res.send("OK");
});

// ========== STARTUP & SHUTDOWN MANAGEMENT ==========

// Setup graceful shutdown handlers
setupGracefulShutdown(server);

// Check database health on startup
(async () => {
  try {
    if (process.env.NODE_ENV === 'production') {
      if (!auctionBidHashSecret || auctionBidHashSecret.length < 32) {
        throw new Error('Production requires AUCTION_BID_HASH_SECRET (or fallback JWT_SECRET) to be at least 32 characters.');
      }
      if (!process.env.AUCTION_BID_HASH_SECRET) {
        console.warn('⚠️ AUCTION_BID_HASH_SECRET not set; using JWT_SECRET fallback for auction bid hashing.');
      }
    }

    // Verify database exists and is healthy
    await checkAndInitializeDatabase();
    
    // Start the server
    server.listen(PORT, HOST, () => {
      console.log(`🚀 Server listening on ${HOST}:${PORT}`);
      console.log('🌐 Auction WebSocket must be exposed only through a TLS-terminating reverse proxy.');
      console.log('\n📝 Press Ctrl+C to shutdown gracefully\n');

      // Start automated background scan for daily overdue & due alerts (runs hourly, deduplicated per user/cycle/day in notification_dispatch_logs)
      setTimeout(() => {
        fcmPushService.sendDailyPaymentDueAlerts().catch(e => console.error('Initial payment due scan error:', e?.message));
      }, 10000);
      setInterval(() => {
        fcmPushService.sendDailyPaymentDueAlerts().catch(e => console.error('Periodic payment due scan error:', e?.message));
      }, 60 * 60 * 1000);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error.message);
    process.exit(1);
  }
})();