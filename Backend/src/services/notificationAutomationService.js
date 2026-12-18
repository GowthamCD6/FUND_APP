const db = require('../config/db');
const fcmPushService = require('./fcmPushService');
const realtimeBroadcastService = require('./realtimeBroadcastService');

const ACTIVE_GROUP_STATUSES = new Set([
  'ongoing',
  'active',
  'on going',
  'on_going',
  'not started',
  'not-started',
]);

let dispatchTableReady = false;
let botSchemaReady = false;
let dailyScanInFlight = false;

const normalizeGroupStatus = (status) =>
  String(status || '')
    .toLowerCase()
    .replace(/[-_]/g, ' ')
    .trim();

const formatCurrency = (val) =>
  `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;

const formatMonthLabel = (year, monthZeroIndexed) =>
  new Date(year, monthZeroIndexed, 1).toLocaleString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

const toLocalDateStr = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Ensures the notification_dispatch_logs tracking table exists.
 */
const ensureDispatchTable = async () => {
  if (dispatchTableReady) return;
  await db.promise().query(`
    CREATE TABLE IF NOT EXISTS notification_dispatch_logs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      group_id BIGINT UNSIGNED NULL,
      event_type VARCHAR(60) NOT NULL,
      dispatch_key VARCHAR(191) NOT NULL,
      dispatch_date DATE NOT NULL,
      title VARCHAR(255) NOT NULL,
      message TEXT NOT NULL,
      push_sent TINYINT(1) DEFAULT 0,
      chat_sent TINYINT(1) DEFAULT 0,
      chat_room_id BIGINT UNSIGNED NULL,
      chat_message_id BIGINT UNSIGNED NULL,
      metadata JSON NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_user_dispatch_day (user_id, dispatch_key, dispatch_date),
      INDEX idx_ndl_event_date (event_type, dispatch_date),
      INDEX idx_ndl_user_date (user_id, dispatch_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
  dispatchTableReady = true;
};

/**
 * Atomically claims a dispatch slot for (userId, dispatchKey, dispatchDate).
 * Returns log row ID if claimed, or null if already dispatched today.
 */
const claimDispatchSlot = async ({
  userId,
  groupId = null,
  eventType,
  dispatchKey,
  dispatchDate,
  title,
  message,
  metadata = null,
}) => {
  await ensureDispatchTable();
  const [res] = await db.promise().query(
    `INSERT IGNORE INTO notification_dispatch_logs
       (user_id, group_id, event_type, dispatch_key, dispatch_date, title, message, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(userId),
      groupId ? Number(groupId) : null,
      eventType,
      String(dispatchKey).slice(0, 191),
      dispatchDate,
      String(title).slice(0, 255),
      message,
      metadata ? JSON.stringify(metadata) : null,
    ]
  );
  return res.affectedRows > 0 ? res.insertId : null;
};

const finalizeDispatchSlot = async (logId, { pushSent = false, chatSent = false, chatRoomId = null, chatMessageId = null }) => {
  if (!logId) return;
  try {
    await db.promise().query(
      `UPDATE notification_dispatch_logs
       SET push_sent = ?, chat_sent = ?, chat_room_id = ?, chat_message_id = ?
       WHERE id = ?`,
      [pushSent ? 1 : 0, chatSent ? 1 : 0, chatRoomId, chatMessageId, logId]
    );
  } catch (err) {
    console.warn('⚠️ [NotificationAutomation] Failed to update dispatch log:', err?.message);
  }
};

/**
 * Resolves an active Admin sender ID (preferredAdminId -> group's created_by -> first active Admin).
 */
const resolveAdminSender = async (preferredAdminId = null, groupId = null) => {
  if (preferredAdminId) {
    const [[row]] = await db.promise().query(
      "SELECT id, name FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1",
      [Number(preferredAdminId)]
    );
    if (row) return { id: Number(row.id), name: row.name || 'DK Chit Funds Admin' };
  }

  if (groupId) {
    const [[grp]] = await db.promise().query(
      `SELECT u.id, u.name
       FROM \`groups\` g
       JOIN users u ON u.id = g.created_by
       WHERE g.id = ? AND u.deleted_at IS NULL
       LIMIT 1`,
      [Number(groupId)]
    );
    if (grp) return { id: Number(grp.id), name: grp.name || 'DK Chit Funds Admin' };
  }

  const [[fallbackAdmin]] = await db.promise().query(
    "SELECT id, name FROM users WHERE role = 'Admin' AND is_active = 1 AND deleted_at IS NULL ORDER BY id ASC LIMIT 1"
  );
  return fallbackAdmin
    ? { id: Number(fallbackAdmin.id), name: fallbackAdmin.name || 'DK Chit Funds Admin' }
    : { id: 1, name: 'DK Chit Funds Admin' };
};

/**
 * Gets or creates the 1-to-1 private Admin Support chat room between adminId and userId.
 */
const getOrCreatePrivateRoom = async (userId, adminId) => {
  const u1 = Math.min(Number(userId), Number(adminId));
  const u2 = Math.max(Number(userId), Number(adminId));

  const [existing] = await db.promise().query(
    'SELECT room_id FROM private_conversations WHERE user1 = ? AND user2 = ? LIMIT 1',
    [u1, u2]
  );
  if (existing.length > 0) return existing[0].room_id;

  const connection = await db.promise().getConnection();
  try {
    await connection.beginTransaction();
    const [recheck] = await connection.query(
      'SELECT room_id FROM private_conversations WHERE user1 = ? AND user2 = ? FOR UPDATE',
      [u1, u2]
    );
    if (recheck.length > 0) {
      await connection.rollback();
      connection.release();
      return recheck[0].room_id;
    }

    const [roomRes] = await connection.query(
      "INSERT INTO chat_rooms (type, group_id, user_id) VALUES ('private', NULL, ?)",
      [Number(userId)]
    );
    const roomId = roomRes.insertId;

    await connection.query(
      'INSERT INTO private_conversations (user1, user2, room_id) VALUES (?, ?, ?)',
      [u1, u2, roomId]
    );
    await connection.query(
      "INSERT IGNORE INTO chat_room_members (room_id, user_id, role) VALUES (?, ?, 'Member'), (?, ?, 'Member')",
      [roomId, u1, roomId, u2]
    );

    await connection.commit();
    connection.release();
    return roomId;
  } catch (err) {
    await connection.rollback();
    connection.release();
    throw err;
  }
};

const ensureBotSchema = async () => {
  if (botSchemaReady) return;
  try {
    await db.promise().query(
      "ALTER TABLE chat_rooms MODIFY COLUMN type VARCHAR(40) NOT NULL DEFAULT 'private'"
    );
  } catch (_) {}
  botSchemaReady = true;
};

/**
 * Gets or creates the dedicated DK Chit Bot automated chat room for a user.
 * Keeps Admin Support strictly for human support while automated alerts arrive via DK Chit Bot.
 */
const getOrCreateBotRoom = async (userId) => {
  await ensureBotSchema();
  const uid = Number(userId);
  const [rows] = await db.promise().query(
    "SELECT id FROM chat_rooms WHERE type = 'bot' AND user_id = ? LIMIT 1",
    [uid]
  );
  if (rows.length > 0) return rows[0].id;

  const [ins] = await db.promise().query(
    "INSERT INTO chat_rooms (type, group_id, user_id, name, description) VALUES ('bot', NULL, ?, 'DK Chit Bot', 'Automated payment, overdue, and auction alert channel')",
    [uid]
  );
  const roomId = ins.insertId;
  await db.promise().query(
    "INSERT IGNORE INTO chat_room_members (room_id, user_id, role) VALUES (?, ?, 'Member')",
    [roomId, uid]
  ).catch(() => {});
  return roomId;
};

/**
 * Gets or creates the group's broadcast chat room.
 */
const getOrCreateGroupBroadcastRoom = async (groupId) => {
  const [rows] = await db.promise().query(
    "SELECT id FROM chat_rooms WHERE group_id = ? AND type = 'group_broadcast' LIMIT 1",
    [Number(groupId)]
  );
  if (rows.length > 0) return rows[0].id;

  const [ins] = await db.promise().query(
    "INSERT INTO chat_rooms (type, group_id) VALUES ('group_broadcast', ?)",
    [Number(groupId)]
  );
  return ins.insertId;
};

/**
 * Posts a system/admin message into a chat room and broadcasts it over WebSocket.
 */
const postChatMessage = async ({ roomId, senderId, senderName, recipientUserIds, messageText, suppressTrayNotification = false }) => {
  const initialStatus = realtimeBroadcastService.getRecipientDeliveryStatus(
    roomId,
    recipientUserIds,
    senderId
  );
  const deliveredAt = initialStatus !== 'SENT' ? new Date() : null;
  const readAt = initialStatus === 'READ' ? new Date() : null;

  const [insertRes] = await db.promise().query(
    `INSERT INTO chat_messages
       (room_id, sender_id, sender_type, message, source_room_id, message_type, reply_to, status, delivered_at, read_at)
     VALUES (?, ?, 'Admin', ?, NULL, 'text', NULL, ?, ?, ?)`,
    [roomId, senderId, messageText, initialStatus, deliveredAt, readAt]
  );

  const payload = {
    id: insertRes.insertId,
    roomId: Number(roomId),
    sourceRoomId: null,
    senderId: Number(senderId),
    senderType: 'Admin',
    message: messageText,
    status: initialStatus,
    created_at: new Date(),
    sender_name: senderName || 'DK Chit Funds Admin',
    reply_to: null,
    isBot: senderName === 'DK Chit Bot',
    suppressTrayNotification: Boolean(suppressTrayNotification),
  };

  try {
    realtimeBroadcastService.broadcastChatMessage(payload, recipientUserIds, senderId);
  } catch (wsErr) {
    console.warn('⚠️ [NotificationAutomation] WS chat broadcast error:', wsErr?.message);
  }

  return { roomId: Number(roomId), messageId: insertRes.insertId };
};

/**
 * Emits a live in-app/tray notification event over WebSocket to specific users.
 */
const emitRealtimeUserNotification = (userIds, { title, message, type, groupId = null, screen = 'Notifications', notificationKey = null }) => {
  const payload = {
    type: 'broadcast_announcement',
    data: {
      title,
      message,
      targetGroupId: groupId ? Number(groupId) : null,
      notificationType: type,
      screen,
      notificationKey: notificationKey ? String(notificationKey) : undefined,
      timestamp: Date.now(),
    },
  };
  for (const uid of userIds) {
    try {
      realtimeBroadcastService.sendToChatUser(uid, payload);
    } catch (_) {}
  }
};

/**
 * 1. Daily Overdue & Payment Due Scanner (runs on startup + hourly cron, once-per-day per unpaid cycle via DB dedup)
 *    Sends BOTH Push/In-App Notification AND Private Admin Support Chat message.
 */
exports.runDailyDueAndOverdueNotifications = async () => {
  if (dailyScanInFlight) return { success: true, skipped: true };
  dailyScanInFlight = true;

  try {
    await ensureDispatchTable();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = toLocalDateStr(today);

    const [groups] = await db.promise().query(
      `SELECT id, group_name, group_amount, duration, start_date, status, created_by
       FROM \`groups\`
       WHERE deleted_at IS NULL`
    );

    let sentOverdue = 0;
    let sentDue = 0;

    for (const group of groups) {
      if (!ACTIVE_GROUP_STATUSES.has(normalizeGroupStatus(group.status))) continue;
      if (!group.start_date) continue;

      const start = new Date(group.start_date);
      if (Number.isNaN(start.getTime())) continue;

      const duration = Math.max(1, Number(group.duration) || 20);
      const diffMonths =
        (today.getFullYear() - start.getFullYear()) * 12 +
        (today.getMonth() - start.getMonth()) +
        1;
      const currentCycleNum = Math.min(duration, Math.max(1, diffMonths));
      const baseInstallment = Math.round((Number(group.group_amount) || 0) / duration);

      // Load active group members
      const [members] = await db.promise().query(
        `SELECT DISTINCT u.id AS user_id, u.name AS user_name
         FROM user_grouping ug
         JOIN users u ON u.id = ug.user_id
         WHERE ug.group_id = ? AND u.deleted_at IS NULL AND u.is_active = 1`,
        [group.id]
      );
      if (members.length === 0) continue;

      // Load monthly details (custom installment & due dates) for all cycles of this group
      const [detailRows] = await db.promise().query(
        `SELECT collection_period, monthly_amount, discount_amount, commission_amount, payment_due_date
         FROM group_monthly_details
         WHERE group_id = ? AND deleted_at IS NULL`,
        [group.id]
      );
      const detailMap = new Map();
      detailRows.forEach((d) => {
        if (d.collection_period) {
          detailMap.set(String(d.collection_period).slice(0, 7), d);
        }
      });

      // Load recorded member payments for this group
      const [collectionRows] = await db.promise().query(
        `SELECT user_id, collection_period, amount, status, due_date
         FROM monthly_collections
         WHERE group_id = ? AND deleted_at IS NULL`,
        [group.id]
      );
      const paymentMap = new Map();
      collectionRows.forEach((c) => {
        if (c.collection_period) {
          paymentMap.set(`${c.user_id}:${String(c.collection_period).slice(0, 7)}`, c);
        }
      });

      const adminSender = await resolveAdminSender(group.created_by, group.id);

      for (const member of members) {
        for (let m = 1; m <= currentCycleNum; m++) {
          const cycleDate = new Date(start.getFullYear(), start.getMonth() + (m - 1), 1);
          const cyYear = cycleDate.getFullYear();
          const cyMonth = cycleDate.getMonth();
          const periodKey = `${cyYear}-${String(cyMonth + 1).padStart(2, '0')}`;
          const monthLabel = formatMonthLabel(cyYear, cyMonth);

          const payment = paymentMap.get(`${member.user_id}:${periodKey}`);
          const isPaid = payment && String(payment.status || '').toLowerCase() === 'paid';
          if (isPaid) continue;

          const detail = detailMap.get(periodKey);
          const detailMonthlyAmount = detail ? (Number(detail.monthly_amount) || 0) : 0;
          const amountDue = Number(payment?.amount) > 0
            ? Number(payment.amount)
            : detailMonthlyAmount > 0
              ? detailMonthlyAmount
              : baseInstallment;

          const defaultDay = start.getDate() > 1 ? Math.min(28, start.getDate() - 1) : 15;
          const rawDueDate = payment?.due_date || detail?.payment_due_date || new Date(cyYear, cyMonth, defaultDay);
          const dueDateObj = new Date(rawDueDate);
          if (Number.isNaN(dueDateObj.getTime())) continue;
          dueDateObj.setHours(0, 0, 0, 0);

          const daysLeft = Math.round((dueDateObj.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
          const isPastElapsedMonth = m < currentCycleNum;
          const isOverdue = isPastElapsedMonth || daysLeft < 0 || String(payment?.status || '').toLowerCase() === 'overdue';
          const isUpcomingDue = !isOverdue && (daysLeft === 3 || daysLeft === 1 || daysLeft === 0);

          if (!isOverdue && !isUpcomingDue) continue;

          const overdueDays = Math.max(1, Math.abs(daysLeft));
          const eventType = isOverdue ? 'DAILY_OVERDUE' : 'PAYMENT_DUE';
          const dispatchKey = `${isOverdue ? 'overdue' : `due_${daysLeft}`}:${group.id}:${periodKey}`;

          const title = isOverdue
            ? `Overdue Installment Notice: ${group.group_name}`
            : daysLeft === 0
              ? `Installment Due Today: ${group.group_name}`
              : `Upcoming Installment Reminder: ${group.group_name}`;

          const body = isOverdue
            ? `Dear ${member.user_name || 'Member'}, your ${monthLabel} (Month ${m}) installment of ${formatCurrency(amountDue)} for "${group.group_name}" is overdue by ${overdueDays} day(s). Please settle the dues promptly to retain auction eligibility.`
            : daysLeft === 0
              ? `Dear ${member.user_name || 'Member'}, your ${monthLabel} installment of ${formatCurrency(amountDue)} for "${group.group_name}" is due today (${dueDateObj.toLocaleDateString('en-IN')}).`
              : `Dear ${member.user_name || 'Member'}, your ${monthLabel} installment of ${formatCurrency(amountDue)} for "${group.group_name}" is due in ${daysLeft} day${daysLeft === 1 ? '' : 's'} (${dueDateObj.toLocaleDateString('en-IN')}).`;

          const logId = await claimDispatchSlot({
            userId: member.user_id,
            groupId: group.id,
            eventType,
            dispatchKey,
            dispatchDate: todayStr,
            title,
            message: body,
            metadata: { periodKey, cycleMonth: m, amountDue, overdueDays: isOverdue ? overdueDays : 0 },
          });

          if (!logId) continue; // Already sent today for this user + group + period

          let pushSent = false;
          let chatSent = false;
          let chatRoomId = null;
          let chatMessageId = null;

          // 1. Push notification + push_notifications_log + WS notification
          const fullNotificationKey = `${dispatchKey}:${todayStr}`;
          try {
            const notifOptions = {
              title,
              body,
              data: {
                type: eventType,
                notificationKey: fullNotificationKey,
                groupId: String(group.id),
                openGroupId: String(group.id),
                groupName: group.group_name,
                targetMonth: String(m),
                periodKey,
                amount: String(amountDue),
                dueDate: toLocalDateStr(dueDateObj),
                daysLeft: String(daysLeft),
                channelId: 'gdk_payments_v3',
                screen: 'Portfolio',
                timestamp: String(Date.now()),
              },
              channelId: 'gdk_payments_v3',
              ttlSeconds: 86400,
              collapseKey: `${eventType.toLowerCase()}_${member.user_id}_${group.id}`,
              skipRealtimeWs: true,
            };
            await fcmPushService.sendToUsers([member.user_id], notifOptions, eventType);
            emitRealtimeUserNotification([member.user_id], {
              title,
              message: body,
              type: isOverdue ? 'danger' : 'warning',
              groupId: group.id,
              screen: 'Portfolio',
              notificationKey: fullNotificationKey,
            });
            pushSent = true;
          } catch (pushErr) {
            console.warn('⚠️ [NotificationAutomation] Overdue/Due push failed:', pushErr?.message);
          }

          // 2. DK Chit Bot automated chat message (suppress duplicate tray popup since push already fires above)
          try {
            const roomId = await getOrCreateBotRoom(member.user_id);
            const chatMsg = `${title}\n${body}`;
            const sentChat = await postChatMessage({
              roomId,
              senderId: adminSender.id,
              senderName: 'DK Chit Bot',
              recipientUserIds: [member.user_id],
              messageText: chatMsg,
              suppressTrayNotification: true,
            });
            chatSent = true;
            chatRoomId = sentChat.roomId;
            chatMessageId = sentChat.messageId;
          } catch (chatErr) {
            console.warn('⚠️ [NotificationAutomation] Overdue/Due chat failed:', chatErr?.message);
          }

          await finalizeDispatchSlot(logId, { pushSent, chatSent, chatRoomId, chatMessageId });
          if (isOverdue) sentOverdue++;
          else sentDue++;
        }
      }
    }

    if (sentOverdue > 0 || sentDue > 0) {
      console.log(`✅ [NotificationAutomation] Daily scan complete: ${sentOverdue} overdue + ${sentDue} due reminder(s) sent via Push & Chat.`);
    }
    return { success: true, sentOverdue, sentDue };
  } catch (err) {
    console.error('❌ [NotificationAutomation] Error in runDailyDueAndOverdueNotifications:', err);
    return { success: false, error: err.message };
  } finally {
    dailyScanInFlight = false;
  }
};

/**
 * 2. Notify a member on Payment Status / Receipt update via BOTH Push Notification AND Private Chat.
 */
exports.notifyPaymentStatusUpdate = async ({
  userId,
  groupId,
  groupName,
  month,
  year,
  amount,
  status,
  receiptNumber = null,
  paymentMethod = null,
  dueDate = null,
  adminId = null,
}) => {
  try {
    await ensureDispatchTable();
    const cleanStatus = String(status || '').toLowerCase();
    const monthLabel = formatMonthLabel(year, month);
    const amountText = formatCurrency(amount);
    const grpTitle = groupName || `Group #${groupId}`;

    let title = `Installment Status Updated: ${grpTitle}`;
    let body = `Your ${monthLabel} installment (${amountText}) for "${grpTitle}" has been updated to ${cleanStatus.toUpperCase()}.`;

    if (cleanStatus === 'paid') {
      title = `Payment Confirmation: ${grpTitle}`;
      const methodLabel = paymentMethod ? ` via ${String(paymentMethod).toUpperCase()}` : '';
      const receiptLabel = receiptNumber ? ` Receipt No: ${receiptNumber}.` : '';
      body = `Your ${monthLabel} installment of ${amountText} for "${grpTitle}" has been recorded as paid${methodLabel}.${receiptLabel}`;
    } else if (cleanStatus === 'overdue') {
      title = `Overdue Payment Notice: ${grpTitle}`;
      body = `Your ${monthLabel} installment of ${amountText} for "${grpTitle}" is marked overdue${dueDate ? ` (Due Date: ${dueDate})` : ''}. Please complete payment promptly.`;
    } else if (cleanStatus === 'pending') {
      title = `Pending Installment Notice: ${grpTitle}`;
      body = `Your ${monthLabel} installment of ${amountText} for "${grpTitle}" is currently pending${dueDate ? ` (Due Date: ${dueDate})` : ''}.`;
    }

    const todayStr = toLocalDateStr();
    const dispatchKey = `pay_update:${groupId}:${year}-${month}:${cleanStatus}:${Date.now()}`;
    const logId = await claimDispatchSlot({
      userId,
      groupId,
      eventType: 'PAYMENT_UPDATE',
      dispatchKey,
      dispatchDate: todayStr,
      title,
      message: body,
      metadata: { month, year, amount, status: cleanStatus, receiptNumber },
    });

    const adminSender = await resolveAdminSender(adminId, groupId);
    let pushSent = false;
    let chatSent = false;
    let chatRoomId = null;
    let chatMessageId = null;

    try {
      await fcmPushService.sendToUsers(
        [Number(userId)],
        {
          title,
          body,
          data: {
            type: 'PAYMENT_UPDATE',
            notificationKey: dispatchKey,
            groupId: String(groupId),
            openGroupId: String(groupId),
            groupName: grpTitle,
            targetMonth: String(Number(month) + 1),
            amount: String(amount),
            status: cleanStatus,
            receiptNumber: receiptNumber ? String(receiptNumber) : '',
            channelId: 'gdk_payments_v3',
            screen: 'Portfolio',
            timestamp: String(Date.now()),
          },
          channelId: 'gdk_payments_v3',
          ttlSeconds: 86400,
          collapseKey: `pay_update_${userId}_${groupId}`,
          skipRealtimeWs: true,
        },
        'PAYMENT_UPDATE'
      );
      emitRealtimeUserNotification([Number(userId)], {
        title,
        message: body,
        type: cleanStatus === 'overdue' ? 'danger' : cleanStatus === 'paid' ? 'success' : 'warning',
        groupId,
        screen: 'Portfolio',
        notificationKey: dispatchKey,
      });
      pushSent = true;
    } catch (e) {
      console.warn('⚠️ [NotificationAutomation] Payment update push error:', e?.message);
    }

    try {
      const roomId = await getOrCreateBotRoom(userId);
      const chatRes = await postChatMessage({
        roomId,
        senderId: adminSender.id,
        senderName: 'DK Chit Bot',
        recipientUserIds: [Number(userId)],
        messageText: `${title}\n${body}`,
        suppressTrayNotification: true,
      });
      chatSent = true;
      chatRoomId = chatRes.roomId;
      chatMessageId = chatRes.messageId;
    } catch (e) {
      console.warn('⚠️ [NotificationAutomation] Payment update chat error:', e?.message);
    }

    await finalizeDispatchSlot(logId, { pushSent, chatSent, chatRoomId, chatMessageId });
  } catch (err) {
    console.warn('⚠️ [NotificationAutomation] notifyPaymentStatusUpdate error:', err?.message);
  }
};

/**
 * 3. Notify all group members when Monthly Payment Details are set/updated via Push Notification AND Group Chat.
 */
exports.notifyGroupMonthlyDetailsUpdate = async ({
  groupId,
  month,
  year,
  currentMonthAmount,
  elathThalupadi = 0,
  commission = 0,
  deadlineDate = null,
  notes = null,
  adminId = null,
}) => {
  try {
    await ensureDispatchTable();
    const [[groupRow]] = await db.promise().query(
      'SELECT group_name, created_by FROM `groups` WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [Number(groupId)]
    );
    const groupName = groupRow?.group_name || `Group #${groupId}`;

    const [members] = await db.promise().query(
      `SELECT DISTINCT ug.user_id
       FROM user_grouping ug
       JOIN users u ON u.id = ug.user_id
       WHERE ug.group_id = ? AND u.deleted_at IS NULL AND u.is_active = 1`,
      [Number(groupId)]
    );
    const memberIds = members.map((m) => Number(m.user_id)).filter(Boolean);
    if (memberIds.length === 0) return;

    const payableAmount = Number(currentMonthAmount) || 0;
    const monthLabel = formatMonthLabel(year, month);
    const dueLabel = deadlineDate ? ` Due Date: ${new Date(deadlineDate).toLocaleDateString('en-IN')}.` : '';
    const notesLabel = notes ? ` Note: ${notes}` : '';

    const title = `${monthLabel} Payment Schedule: ${groupName}`;
    const body = `Installment schedule updated for "${groupName}" (${monthLabel}): Payable ${formatCurrency(payableAmount)} (Discount ${formatCurrency(elathThalupadi)}, Commission ${formatCurrency(commission)}).${dueLabel}${notesLabel}`;

    const adminSender = await resolveAdminSender(adminId || groupRow?.created_by, groupId);
    const todayStr = toLocalDateStr();
    const dispatchKeyBase = `monthly_details:${groupId}:${year}-${month}:${Date.now()}`;

    // Log dispatch per member
    const claimedLogs = [];
    for (const uid of memberIds) {
      const logId = await claimDispatchSlot({
        userId: uid,
        groupId,
        eventType: 'MONTHLY_DETAILS',
        dispatchKey: `${dispatchKeyBase}:${uid}`,
        dispatchDate: todayStr,
        title,
        message: body,
        metadata: { month, year, payableAmount, deadlineDate },
      });
      if (logId) claimedLogs.push(logId);
    }

    let pushSent = false;
    let chatSent = false;
    let chatRoomId = null;
    let chatMessageId = null;

    try {
      await fcmPushService.sendToUsers(
        memberIds,
        {
          title,
          body,
          data: {
            type: 'MONTHLY_DETAILS',
            notificationKey: dispatchKeyBase,
            groupId: String(groupId),
            openGroupId: String(groupId),
            groupName,
            targetMonth: String(Number(month) + 1),
            amount: String(payableAmount),
            channelId: 'gdk_payments_v3',
            screen: 'Portfolio',
            timestamp: String(Date.now()),
          },
          channelId: 'gdk_payments_v3',
          ttlSeconds: 86400,
          collapseKey: `monthly_details_${groupId}`,
          skipRealtimeWs: true,
        },
        'MONTHLY_DETAILS'
      );
      emitRealtimeUserNotification(memberIds, {
        title,
        message: body,
        type: 'info',
        groupId,
        screen: 'Portfolio',
        notificationKey: dispatchKeyBase,
      });
      pushSent = true;
    } catch (e) {
      console.warn('⚠️ [NotificationAutomation] Monthly details push error:', e?.message);
    }

    try {
      const roomId = await getOrCreateGroupBroadcastRoom(groupId);
      const chatRes = await postChatMessage({
        roomId,
        senderId: adminSender.id,
        senderName: adminSender.name,
        recipientUserIds: memberIds,
        messageText: `${title}\n${body}`,
        suppressTrayNotification: true,
      });
      for (const uid of memberIds) {
        const botRoomId = await getOrCreateBotRoom(uid);
        await postChatMessage({
          roomId: botRoomId,
          senderId: adminSender.id,
          senderName: 'DK Chit Bot',
          recipientUserIds: [uid],
          messageText: `${title}\n${body}`,
          suppressTrayNotification: true,
        });
      }
      chatSent = true;
      chatRoomId = chatRes.roomId;
      chatMessageId = chatRes.messageId;
    } catch (e) {
      console.warn('⚠️ [NotificationAutomation] Monthly details chat error:', e?.message);
    }

    for (const logId of claimedLogs) {
      await finalizeDispatchSlot(logId, { pushSent, chatSent, chatRoomId, chatMessageId });
    }
  } catch (err) {
    console.warn('⚠️ [NotificationAutomation] notifyGroupMonthlyDetailsUpdate error:', err?.message);
  }
};

/**
 * 4. Notify all group members + winner when an Auction Winner is finalized/saved via Push Notification AND Group/Private Chat.
 */
exports.notifyAuctionWinnerUpdate = async ({
  groupId,
  month,
  year,
  winnerUserId = null,
  winnerName,
  amountTaken,
  datePicked = null,
  adminId = null,
  auctionType = null,
}) => {
  try {
    await ensureDispatchTable();
    const [[groupRow]] = await db.promise().query(
      'SELECT group_name, group_amount, duration, max_members, created_by FROM `groups` WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [Number(groupId)]
    );
    const groupName = groupRow?.group_name || `Group #${groupId}`;

    const [members] = await db.promise().query(
      `SELECT DISTINCT ug.user_id
       FROM user_grouping ug
       JOIN users u ON u.id = ug.user_id
       WHERE ug.group_id = ? AND u.deleted_at IS NULL AND u.is_active = 1`,
      [Number(groupId)]
    );
    const memberIds = members.map((m) => Number(m.user_id)).filter(Boolean);
    if (memberIds.length === 0) return;

    const monthLabel =
      Number.isInteger(Number(month)) && Number.isInteger(Number(year))
        ? formatMonthLabel(Number(year), Number(month))
        : 'Current Cycle';
    const prizeText = formatCurrency(amountTaken);
    const totalAmount = Number(groupRow?.group_amount) || 0;
    const membersCount = Math.max(1, Number(groupRow?.max_members) || Number(groupRow?.duration) || memberIds.length || 20);
    const discountAmount = Math.max(0, totalAmount - Number(amountTaken || 0));
    const commission = discountAmount * 0.05;
    const dividendPerMember = discountAmount > 0 ? Math.round(Math.max(0, discountAmount - commission) / membersCount) : 0;

    const typeText = auctionType === 'random' ? 'Lucky Draw' : 'Auction';
    const dividendSuffix = dividendPerMember > 0 ? ` Estimated dividend: ${formatCurrency(dividendPerMember)}/member.` : '';

    const title = `${typeText} Result: ${groupName}`;
    const body = `${winnerName} has been declared the winner for ${groupName} (${monthLabel}) with a prize amount of ${prizeText}.${dividendSuffix}`;

    const adminSender = await resolveAdminSender(adminId || groupRow?.created_by, groupId);
    const todayStr = toLocalDateStr();
    const dispatchKeyBase = `auction_winner:${groupId}:${year || 0}-${month ?? 0}:${Date.now()}`;

    const claimedLogs = [];
    for (const uid of memberIds) {
      const logId = await claimDispatchSlot({
        userId: uid,
        groupId,
        eventType: 'AUCTION_WINNER',
        dispatchKey: `${dispatchKeyBase}:${uid}`,
        dispatchDate: todayStr,
        title,
        message: body,
        metadata: { month, year, winnerUserId, winnerName, amountTaken, datePicked, dividendPerMember },
      });
      if (logId) claimedLogs.push(logId);
    }

    let pushSent = false;
    let chatSent = false;
    let chatRoomId = null;
    let chatMessageId = null;

    try {
      await fcmPushService.sendToUsers(
        memberIds,
        {
          title,
          body,
          data: {
            type: 'AUCTION_RESULT',
            notificationKey: dispatchKeyBase,
            groupId: String(groupId),
            openGroupId: String(groupId),
            groupName,
            winnerName: String(winnerName),
            amountTaken: String(amountTaken || 0),
            dividend: String(dividendPerMember),
            channelId: 'gdk_auctions_v3',
            screen: 'PrizedSuretyTracker',
            timestamp: String(Date.now()),
          },
          channelId: 'gdk_auctions_v3',
          ttlSeconds: 86400,
          collapseKey: `auction_winner_${groupId}`,
          skipRealtimeWs: true,
        },
        'AUCTION_RESULT'
      );
      emitRealtimeUserNotification(memberIds, {
        title,
        message: body,
        type: 'info',
        groupId,
        screen: 'PrizedSuretyTracker',
        notificationKey: dispatchKeyBase,
      });
      pushSent = true;
    } catch (e) {
      console.warn('⚠️ [NotificationAutomation] Auction winner push error:', e?.message);
    }

    try {
      const roomId = await getOrCreateGroupBroadcastRoom(groupId);
      const chatRes = await postChatMessage({
        roomId,
        senderId: adminSender.id,
        senderName: adminSender.name,
        recipientUserIds: memberIds,
        messageText: `${title}\n${body}`,
        suppressTrayNotification: true,
      });
      chatSent = true;
      chatRoomId = chatRes.roomId;
      chatMessageId = chatRes.messageId;

      for (const uid of memberIds) {
        const botRoomId = await getOrCreateBotRoom(uid);
        const isWinner = winnerUserId && Number(winnerUserId) === Number(uid);
        const botText = isWinner
          ? `Congratulations, ${winnerName}.\nYou have been declared the ${typeText.toLowerCase()} winner for "${groupName}" (${monthLabel}) with a prize amount of ${prizeText}.${dividendSuffix} Please review your Portfolio or contact Admin Support for disbursement details.`
          : `${title}\n${body}`;
        await postChatMessage({
          roomId: botRoomId,
          senderId: adminSender.id,
          senderName: 'DK Chit Bot',
          recipientUserIds: [uid],
          messageText: botText,
          suppressTrayNotification: true,
        });
      }
    } catch (e) {
      console.warn('⚠️ [NotificationAutomation] Auction winner chat error:', e?.message);
    }

    for (const logId of claimedLogs) {
      await finalizeDispatchSlot(logId, { pushSent, chatSent, chatRoomId, chatMessageId });
    }
  } catch (err) {
    console.warn('⚠️ [NotificationAutomation] notifyAuctionWinnerUpdate error:', err?.message);
  }
};

exports.getOrCreateBotRoom = getOrCreateBotRoom;
