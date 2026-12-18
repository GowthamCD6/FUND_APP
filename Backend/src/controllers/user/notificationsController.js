const db = require('../../config/db');

let isTableInitialized = false;

const ensureNotificationTable = async () => {
  if (isTableInitialized) return;
  try {
    await db.promise().query(`
      CREATE TABLE IF NOT EXISTS user_notifications (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        notification_key VARCHAR(191) NOT NULL,
        type VARCHAR(50) DEFAULT 'info',
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        payload JSON NULL,
        is_read BOOLEAN DEFAULT FALSE,
        is_cleared BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_user_notif_key (user_id, notification_key),
        INDEX idx_user_cleared (user_id, is_cleared),
        INDEX idx_user_read (user_id, is_read)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    isTableInitialized = true;
  } catch (err) {
    console.warn('⚠️ [notificationsController] Error creating user_notifications table:', err?.message);
  }
};

const normalizeGroupStatus = (status) => {
  return String(status || '')
    .toLowerCase()
    .replace(/[-_]/g, ' ')
    .trim();
};

exports.getNotifications = async (req, res) => {
  const userId = req.user.userId || req.user.id;

  try {
    await ensureNotificationTable();

    const generatedNotifications = [];
    const coveredAutomatedPeriods = new Set();
    const cleanNotificationText = (val) => String(val || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').trim();

    // 1. Fetch push log, active user groups, and active OTP requests IN PARALLEL (1 DB round trip)
    const [[pushLogRows], [rows], [otpRows]] = await Promise.all([
      db.promise().query(
        `SELECT id, type, title, message, payload, created_at
         FROM push_notifications_log
         WHERE (user_id = ? OR user_id IS NULL)
         ORDER BY created_at DESC
         LIMIT 20`,
        [userId]
      ).catch(() => [[]]),
      db.promise().query(
        `SELECT 
          g.id,
          g.group_name,
          g.start_date,
          g.duration,
          g.status
        FROM user_grouping ug
        INNER JOIN \`groups\` g ON ug.group_id = g.id
        INNER JOIN users u ON ug.user_id = u.id
        WHERE ug.user_id = ? AND g.deleted_at IS NULL AND u.deleted_at IS NULL`,
        [userId]
      ),
      db.promise().query(
        `SELECT id, group_id, group_name, status, expires_at, created_at
         FROM otp_requests
         WHERE user_id = ? AND status IN ('pending', 'viewed') AND expires_at > NOW()
         ORDER BY created_at DESC`,
        [userId]
      ),
    ]);

    for (const pLog of pushLogRows) {
      const pType = String(pLog.type || '').toUpperCase();
      let parsedPayload = {};
      try {
        parsedPayload = typeof pLog.payload === 'string' ? JSON.parse(pLog.payload || '{}') : (pLog.payload || {});
      } catch (_) {
        parsedPayload = {};
      }

      if ((pType === 'DAILY_OVERDUE' || pType === 'PAYMENT_DUE' || pType === 'PAYMENT_OVERDUE') && parsedPayload?.groupId) {
        const gid = String(parsedPayload.groupId);
        if (parsedPayload.periodKey) {
          coveredAutomatedPeriods.add(`${gid}:${String(parsedPayload.periodKey)}`);
        }
        if (parsedPayload.targetMonth) {
          coveredAutomatedPeriods.add(`${gid}:m:${String(parsedPayload.targetMonth)}`);
        }
      }

      const cleanTitle = cleanNotificationText(pLog.title);
      const lowerTitle = cleanTitle.toLowerCase();
      let mappedType = 'info';
      if (pType === 'DANGER' || pType === 'DAILY_OVERDUE' || pType === 'PAYMENT_OVERDUE') {
        mappedType = 'danger';
      } else if (pType === 'WARNING' || pType === 'PAYMENT_DUE') {
        mappedType = 'warning';
      } else if (pType === 'PAYMENT_UPDATE' && (lowerTitle.includes('received') || lowerTitle.includes('confirmation') || lowerTitle.includes('paid'))) {
        mappedType = 'success';
      } else if (pType === 'PAYMENT_UPDATE' && lowerTitle.includes('overdue')) {
        mappedType = 'danger';
      }

      const canonicalKey = parsedPayload?.notificationKey
        ? String(parsedPayload.notificationKey)
        : `push-log-${pLog.id}`;

      generatedNotifications.push({
        notification_key: canonicalKey,
        type: mappedType,
        title: cleanTitle || 'DK Chit Funds Notice',
        message: cleanNotificationText(pLog.message),
        payload: parsedPayload,
        created_at: pLog.created_at,
      });
    }

    // 2. Batch-fetch monthly_collections for all active groups in ONE query (eliminates N+1 loop)
    const activeStatusSet = new Set(['ongoing', 'active', 'on going', 'not started', 'not-started']);
    const activeGroups = [];
    for (const group of rows) {
      const statusKey = normalizeGroupStatus(group.status);
      if (!activeStatusSet.has(statusKey) || !group.start_date) continue;
      const st = new Date(group.start_date);
      if (isNaN(st.getTime())) continue;
      activeGroups.push({ group, st });
    }

    const paymentMapByGroup = new Map();
    if (activeGroups.length > 0) {
      const activeGroupIds = activeGroups.map(({ group }) => group.id);
      const [allPayments] = await db.promise().query(
        `SELECT group_id, collection_period, status, due_date
         FROM monthly_collections
         WHERE user_id = ? AND group_id IN (?) AND deleted_at IS NULL`,
        [userId, activeGroupIds]
      );
      for (const p of allPayments) {
        if (!p.collection_period) continue;
        const gKey = String(p.group_id);
        if (!paymentMapByGroup.has(gKey)) paymentMapByGroup.set(gKey, new Map());
        paymentMapByGroup.get(gKey).set(String(p.collection_period).substring(0, 7), p);
      }
    }

    const todayMidnight = new Date();
    todayMidnight.setHours(0, 0, 0, 0);

    for (const { group, st } of activeGroups) {
      const maxDuration = Number(group.duration) || 1;
      const diff = (todayMidnight.getFullYear() - st.getFullYear()) * 12 + (todayMidnight.getMonth() - st.getMonth()) + 1;
      const currentMonthNum = Math.min(maxDuration, Math.max(1, diff));

      const paymentMap = paymentMapByGroup.get(String(group.id)) || new Map();

      // 2a. Check past elapsed months (1 to currentMonthNum - 1) -> If unpaid, they are OVERDUE!
      for (let m = 1; m < currentMonthNum; m++) {
        const cycleDate = new Date(st.getFullYear(), st.getMonth() + (m - 1), 1);
        const cycleYear = cycleDate.getFullYear();
        const cycleMonth = cycleDate.getMonth();
        const periodKey = `${cycleYear}-${String(cycleMonth + 1).padStart(2, '0')}`;
        
        const payment = paymentMap.get(periodKey);
        const isPaid = payment && String(payment.status || '').toLowerCase() === 'paid';

        if (!isPaid && !coveredAutomatedPeriods.has(`${group.id}:${periodKey}`) && !coveredAutomatedPeriods.has(`${group.id}:m:${m}`)) {
          generatedNotifications.push({
            notification_key: `notif-${group.id}-${cycleYear}-${cycleMonth}-overdue`,
            type: 'danger',
            title: 'Overdue Installment Notice',
            message: `Your payment for Month ${m} of "${group.group_name}" is overdue. Please settle this at the earliest.`,
            payload: { groupId: group.id, groupName: group.group_name, month: m },
            created_at: new Date(),
          });
        }
      }

      // 2b. Check current active running month (currentMonthNum) -> If unpaid, it is PENDING
      const curCycleDate = new Date(st.getFullYear(), st.getMonth() + (currentMonthNum - 1), 1);
      const curYear = curCycleDate.getFullYear();
      const curMonth = curCycleDate.getMonth();
      const curPeriodKey = `${curYear}-${String(curMonth + 1).padStart(2, '0')}`;

      const curPayment = paymentMap.get(curPeriodKey);
      const curIsPaid = curPayment && String(curPayment.status || '').toLowerCase() === 'paid';

      if (!curIsPaid && !coveredAutomatedPeriods.has(`${group.id}:${curPeriodKey}`) && !coveredAutomatedPeriods.has(`${group.id}:m:${currentMonthNum}`)) {
        const defaultDue = new Date(curYear, curMonth, st.getDate() > 1 ? st.getDate() - 1 : 15);
        defaultDue.setHours(0, 0, 0, 0);
        const effectiveDueDate = curPayment && curPayment.due_date ? new Date(curPayment.due_date) : defaultDue;
        effectiveDueDate.setHours(0, 0, 0, 0);

        const timeDiff = effectiveDueDate.getTime() - todayMidnight.getTime();
        const daysAway = Math.ceil(timeDiff / (1000 * 3600 * 24));

        if (daysAway === 0) {
          generatedNotifications.push({
            notification_key: `notif-${group.id}-${curYear}-${curMonth}-0`,
            type: 'warning',
            title: 'Installment Due Today',
            message: `Your Month ${currentMonthNum} payment for "${group.group_name}" is due today (${effectiveDueDate.toLocaleDateString()}).`,
            payload: { groupId: group.id, groupName: group.group_name, month: currentMonthNum },
            created_at: new Date(),
          });
        } else if (daysAway > 0 && daysAway <= 3) {
          generatedNotifications.push({
            notification_key: `notif-${group.id}-${curYear}-${curMonth}-3`,
            type: 'warning',
            title: 'Upcoming Installment Reminder',
            message: `Your Month ${currentMonthNum} payment for "${group.group_name}" is due in ${daysAway} day${daysAway === 1 ? '' : 's'}.`,
            payload: { groupId: group.id, groupName: group.group_name, month: currentMonthNum },
            created_at: new Date(),
          });
        } else {
          generatedNotifications.push({
            notification_key: `notif-${group.id}-${curYear}-${curMonth}-pending`,
            type: 'warning',
            title: 'Pending Installment Reminder',
            message: `Your Month ${currentMonthNum} payment for "${group.group_name}" is pending. Please complete payment before the cycle closes.`,
            payload: { groupId: group.id, groupName: group.group_name, month: currentMonthNum },
            created_at: new Date(),
          });
        }
      }
    }

    // 3. Append active OTP Request Notifications
    for (const otp of otpRows) {
      generatedNotifications.push({
        notification_key: `otp-request-${otp.id}`,
        type: 'otp_request',
        title: 'OTP Verification Request',
        message: `Admin is requesting OTP verification for "${otp.group_name}". Tap to view your OTP code.`,
        payload: { otpRequestId: otp.id, groupId: otp.group_id, groupName: otp.group_name },
        created_at: otp.created_at,
      });
    }

    // 4. Bulk-upsert generated notifications in ONE statement (replaces sequential per-row awaits)
    if (generatedNotifications.length > 0) {
      const dedupedByKey = new Map();
      for (const notif of generatedNotifications) {
        if (!notif.notification_key || dedupedByKey.has(notif.notification_key)) continue;
        dedupedByKey.set(notif.notification_key, [
          userId,
          notif.notification_key,
          notif.type,
          notif.title,
          notif.message,
          JSON.stringify(notif.payload || {}),
          notif.created_at || new Date(),
        ]);
      }
      const bulkValues = Array.from(dedupedByKey.values());
      if (bulkValues.length > 0) {
        await db.promise().query(
          `INSERT INTO user_notifications (user_id, notification_key, type, title, message, payload, created_at)
           VALUES ?
           ON DUPLICATE KEY UPDATE
             type = VALUES(type),
             title = VALUES(title),
             message = VALUES(message),
             payload = VALUES(payload)`,
          [bulkValues]
        ).catch((e) => console.warn('Error bulk-upserting user notifications:', e?.message));
      }
    }

    // 5. Query active notifications from database where is_cleared is FALSE
    const [dbNotifications] = await db.promise().query(
      `SELECT 
         id,
         notification_key,
         type,
         title,
         message,
         payload,
         is_read,
         created_at AS date
       FROM user_notifications
       WHERE user_id = ? AND is_cleared = 0
       ORDER BY created_at DESC
       LIMIT 100`,
      [userId]
    );

    const formatted = dbNotifications.map((row) => {
      let extra = {};
      if (row.payload) {
        try {
          extra = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
        } catch (_) {}
      }

      return {
        ...extra,
        id: String(row.id),
        notification_key: row.notification_key,
        type: row.type,
        title: row.title,
        message: row.message,
        is_read: Boolean(row.is_read),
        date: row.date,
      };
    });

    return res.json({ success: true, data: formatted });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

/**
 * Mark a single notification or all notifications as read in the DB
 */
exports.markAsRead = async (req, res) => {
  const userId = req.user.userId || req.user.id;
  const { id, all } = req.body;

  try {
    await ensureNotificationTable();

    if (all) {
      await db.promise().query(
        `UPDATE user_notifications SET is_read = 1 WHERE user_id = ?`,
        [userId]
      );
      return res.json({ success: true, message: 'All notifications marked as read in DB' });
    }

    if (id) {
      await db.promise().query(
        `UPDATE user_notifications 
         SET is_read = 1 
         WHERE user_id = ? AND (id = ? OR notification_key = ?)`,
        [userId, id, id]
      );
      return res.json({ success: true, message: 'Notification marked as read in DB' });
    }

    return res.status(400).json({ success: false, message: 'Missing notification id or all parameter' });
  } catch (error) {
    console.error('Error in markAsRead:', error);
    return res.status(500).json({ success: false, message: 'Database error' });
  }
};

/**
 * Clear a single notification or all notifications in the DB (soft delete by setting is_cleared = 1)
 */
exports.clearNotifications = async (req, res) => {
  const userId = req.user.userId || req.user.id;
  const { id, all } = req.body || {};

  try {
    await ensureNotificationTable();

    if (all) {
      await db.promise().query(
        `UPDATE user_notifications SET is_cleared = 1 WHERE user_id = ?`,
        [userId]
      );
      return res.json({ success: true, message: 'All notifications cleared in DB' });
    }

    if (id) {
      await db.promise().query(
        `UPDATE user_notifications 
         SET is_cleared = 1 
         WHERE user_id = ? AND (id = ? OR notification_key = ?)`,
        [userId, id, id]
      );
      return res.json({ success: true, message: 'Notification cleared in DB' });
    }

    return res.status(400).json({ success: false, message: 'Missing notification id or all parameter' });
  } catch (error) {
    console.error('Error in clearNotifications:', error);
    return res.status(500).json({ success: false, message: 'Database error' });
  }
};

exports.saveFCMToken = async (req, res) => {
  const userId = req.user.userId || req.user.id;
  const { fcmToken, platform } = req.body;

  if (!fcmToken) {
    return res.status(400).json({ success: false, message: 'FCM token is required' });
  }

  try {
    // Ensure table exists
    await db.promise().query(`
      CREATE TABLE IF NOT EXISTS user_fcm_tokens (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        fcm_token VARCHAR(255) NOT NULL,
        platform VARCHAR(20) DEFAULT 'android',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_user_fcm (user_id, fcm_token)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await db.promise().query(
      `INSERT INTO user_fcm_tokens (user_id, fcm_token, platform) 
       VALUES (?, ?, ?) 
       ON DUPLICATE KEY UPDATE platform = VALUES(platform), updated_at = CURRENT_TIMESTAMP`,
      [userId, fcmToken, platform || 'android']
    );

    return res.json({ success: true, message: 'FCM token registered successfully' });
  } catch (err) {
    console.error('Error saving FCM token:', err);
    return res.status(500).json({ success: false, message: 'Failed to save FCM token' });
  }
};

exports.deleteFCMToken = async (req, res) => {
  const userId = req.user.userId || req.user.id;
  const { fcmToken } = req.body;

  if (!fcmToken) {
    return res.status(400).json({ success: false, message: 'FCM token is required' });
  }

  try {
    const [result] = await db.promise().query(
      'DELETE FROM user_fcm_tokens WHERE user_id = ? AND fcm_token = ?',
      [userId, fcmToken]
    );
    return res.json({ success: true, message: 'FCM token deleted successfully', deleted: result.affectedRows > 0 });
  } catch (err) {
    console.error('Error deleting FCM token:', err);
    return res.status(500).json({ success: false, message: 'Failed to delete FCM token' });
  }
};
