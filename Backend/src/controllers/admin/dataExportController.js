const db = require('../../config/db');
const { groupDecryptAES } = require('../../utils/decryptAES');
const { logAuditEvent } = require('../../utils/auditLogger');

const toSafeNumber = (val, fallback = 0) => {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
};

const safeDecryptGroupCode = (code) => {
  if (!code) return '';
  try {
    return groupDecryptAES(String(code));
  } catch {
    return String(code);
  }
};

const formatPeriodLabel = (periodStr) => {
  if (!periodStr) return '';
  const parts = String(periodStr).split('-');
  if (parts.length < 2) return String(periodStr);
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  if (!Number.isInteger(year) || !Number.isInteger(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return String(periodStr);
  }
  return new Date(year, monthIdx, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
};

/**
 * GET /api/admin/export/group-complete?groupId=<id>
 * Returns a complete 360-degree data dossier for a single chit group:
 * metadata, settings, summary KPIs, enrolled members, monthly cycles,
 * auction winners history, and individual payment transactions.
 */
exports.getCompleteGroupExport = async (req, res) => {
  const groupId = Number(req.query.groupId);
  if (!Number.isInteger(groupId) || groupId <= 0) {
    return res.status(400).json({ success: false, message: 'Valid groupId is required' });
  }

  try {
    // 1. Core Group Metadata
    const [[groupRow]] = await db.promise().query(
      `
      SELECT
        g.id,
        g.group_code,
        g.group_name,
        g.total_members,
        g.current_members,
        g.duration,
        g.group_amount,
        DATE_FORMAT(g.start_date, '%Y-%m-%d') AS start_date,
        DATE_FORMAT(g.end_date, '%Y-%m-%d') AS end_date,
        g.status,
        DATE_FORMAT(g.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
        DATE_FORMAT(g.updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
      FROM \`groups\` g
      WHERE g.id = ? AND g.deleted_at IS NULL
      LIMIT 1
      `,
      [groupId]
    );

    if (!groupRow) {
      return res.status(404).json({ success: false, message: 'Chit group not found' });
    }

    const duration = Math.max(1, toSafeNumber(groupRow.duration, 20));
    const groupAmount = toSafeNumber(groupRow.group_amount, 0);
    const totalMembersCap = toSafeNumber(groupRow.total_members, duration);
    const baseMonthlyInstallment = Math.round(groupAmount / duration);

    // 2. Group Settings (optional table)
    let settingsRow = null;
    try {
      const [[row]] = await db.promise().query(
        `
        SELECT late_fee_enabled, late_fee_amount, grace_days, max_members, auction_enabled
        FROM group_settings
        WHERE group_id = ? AND deleted_at IS NULL
        LIMIT 1
        `,
        [groupId]
      );
      settingsRow = row || null;
    } catch (err) {
      console.warn('group_settings query skipped:', err.message);
    }

    // 3. Enrolled Members + Profiles + Nominees
    const [memberRows] = await db.promise().query(
      `
      SELECT
        u.id AS user_id,
        u.name,
        u.nick_name,
        u.phone,
        u.mail,
        u.is_active,
        u.block_reason,
        DATE_FORMAT(ug.created_at, '%Y-%m-%d %H:%i:%s') AS joined_group_at,
        ug.has_taken_auction_amount,
        ug.auction_amount_taken,
        DATE_FORMAT(ug.auction_taken_date, '%Y-%m-%d') AS auction_taken_date,
        up.email AS profile_email,
        DATE_FORMAT(up.date_of_birth, '%Y-%m-%d') AS date_of_birth,
        up.street_address,
        up.city,
        up.state,
        un.nominee_name,
        un.nominee_phone,
        un.relationship AS nominee_relationship
      FROM user_grouping ug
      INNER JOIN users u ON ug.user_id = u.id
      LEFT JOIN user_profiles up ON up.user_id = u.id AND up.deleted_at IS NULL
      LEFT JOIN user_nominees un ON un.user_id = u.id AND un.deleted_at IS NULL
      WHERE ug.group_id = ? AND u.deleted_at IS NULL
      ORDER BY u.name ASC
      `,
      [groupId]
    );

    // 4. Monthly Details
    const [monthlyDetailRows] = await db.promise().query(
      `
      SELECT
        id,
        DATE_FORMAT(collection_period, '%Y-%m-%d') AS collection_period,
        monthly_amount,
        discount_amount,
        commission_amount,
        customer_notes,
        internal_notes,
        status,
        DATE_FORMAT(payment_due_date, '%Y-%m-%d') AS payment_due_date,
        is_locked
      FROM group_monthly_details
      WHERE group_id = ? AND deleted_at IS NULL
      ORDER BY collection_period ASC
      `,
      [groupId]
    );

    // 5. Auction Winners
    const [winnerRows] = await db.promise().query(
      `
      SELECT
        id,
        DATE_FORMAT(collection_period, '%Y-%m-%d') AS collection_period,
        winner_user_id,
        winner_name,
        winner_member_phone,
        amount_taken,
        DATE_FORMAT(auction_date, '%Y-%m-%d') AS auction_date
      FROM group_auction_winners
      WHERE group_id = ? AND deleted_at IS NULL
      ORDER BY collection_period ASC, auction_date ASC
      `,
      [groupId]
    );

    // 6. Optional Live/Ended Auction Sessions
    let auctionSessionRows = [];
    try {
      const [rows] = await db.promise().query(
        `
        SELECT id, auction_type, initial_amount, status,
               DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
               DATE_FORMAT(updated_at, '%Y-%m-%d %H:%i:%s') AS updated_at
        FROM group_auctions
        WHERE group_id = ? AND deleted_at IS NULL
        ORDER BY updated_at ASC
        `,
        [groupId]
      );
      auctionSessionRows = rows || [];
    } catch (err) {
      console.warn('group_auctions query skipped:', err.message);
    }

    // 7. Payment Collections
    const [collectionRows] = await db.promise().query(
      `
      SELECT
        mc.id AS collection_id,
        mc.user_id,
        u.name AS member_name,
        u.phone AS member_phone,
        DATE_FORMAT(mc.collection_period, '%Y-%m-%d') AS collection_period,
        mc.amount,
        mc.penalty_amount,
        mc.status,
        mc.payment_method,
        mc.transaction_reference,
        mc.receipt_number,
        mc.source_platform,
        DATE_FORMAT(mc.due_date, '%Y-%m-%d') AS due_date,
        DATE_FORMAT(mc.paid_date, '%Y-%m-%d %H:%i:%s') AS paid_date,
        mc.customer_notes,
        mc.internal_notes
      FROM monthly_collections mc
      INNER JOIN users u ON mc.user_id = u.id
      WHERE mc.group_id = ? AND mc.deleted_at IS NULL AND u.deleted_at IS NULL
      ORDER BY mc.collection_period ASC, u.name ASC
      `,
      [groupId]
    );

    // Build maps for fast assembly
    const detailByPeriod = new Map();
    monthlyDetailRows.forEach((d) => detailByPeriod.set(d.collection_period, d));

    const winnerByPeriod = new Map();
    winnerRows.forEach((w) => winnerByPeriod.set(w.collection_period, w));

    const collectionsByPeriod = new Map();
    const collectionsByUser = new Map();

    let totalCollected = 0;
    let totalPending = 0;
    let totalOverdue = 0;
    let totalPenalties = 0;

    const payments = collectionRows.map((row) => {
      const amount = toSafeNumber(row.amount, 0);
      const penaltyAmount = toSafeNumber(row.penalty_amount, 0);
      const status = String(row.status || 'pending').toLowerCase();

      if (status === 'paid') totalCollected += amount;
      else if (status === 'overdue') totalOverdue += amount;
      else totalPending += amount;
      totalPenalties += penaltyAmount;

      const entry = {
        collectionId: row.collection_id,
        collectionPeriod: row.collection_period,
        monthName: formatPeriodLabel(row.collection_period),
        userId: row.user_id,
        memberName: row.member_name || 'Member',
        memberPhone: row.member_phone || '',
        amount,
        penaltyAmount,
        status,
        paymentMethod: row.payment_method || '',
        transactionReference: row.transaction_reference || '',
        receiptNumber: row.receipt_number || '',
        sourcePlatform: row.source_platform || '',
        dueDate: row.due_date || '',
        paidDate: row.paid_date || '',
        customerNotes: row.customer_notes || '',
        internalNotes: row.internal_notes || '',
      };

      if (!collectionsByPeriod.has(row.collection_period)) {
        collectionsByPeriod.set(row.collection_period, []);
      }
      collectionsByPeriod.get(row.collection_period).push(entry);

      if (!collectionsByUser.has(row.user_id)) {
        collectionsByUser.set(row.user_id, []);
      }
      collectionsByUser.get(row.user_id).push(entry);

      return entry;
    });

    // Collect all known periods (schedule + recorded)
    const allPeriodsSet = new Set();
    if (groupRow.start_date) {
      const startParts = groupRow.start_date.split('-').map(Number);
      if (startParts.length >= 2) {
        const startYear = startParts[0];
        const startMonthZero = startParts[1] - 1;
        const now = new Date();
        for (let i = 0; i < duration; i++) {
          const dt = new Date(startYear, startMonthZero + i, 1);
          // Include elapsed cycles up to current month, plus any future cycle that already has records
          if (
            dt.getFullYear() < now.getFullYear() ||
            (dt.getFullYear() === now.getFullYear() && dt.getMonth() <= now.getMonth())
          ) {
            const p = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`;
            allPeriodsSet.add(p);
          }
        }
      }
    }
    monthlyDetailRows.forEach((d) => allPeriodsSet.add(d.collection_period));
    winnerRows.forEach((w) => allPeriodsSet.add(w.collection_period));
    collectionRows.forEach((c) => allPeriodsSet.add(c.collection_period));

    const sortedPeriods = Array.from(allPeriodsSet).sort();

    let totalDiscountsDistributed = 0;
    let totalCommissionEarned = 0;
    let totalAuctionPayouts = 0;

    const monthlyCycles = sortedPeriods.map((period, idx) => {
      const detail = detailByPeriod.get(period);
      const winner = winnerByPeriod.get(period);
      const periodPayments = collectionsByPeriod.get(period) || [];

      const monthlyAmount = detail ? toSafeNumber(detail.monthly_amount, baseMonthlyInstallment) : baseMonthlyInstallment;
      const discountAmount = detail ? toSafeNumber(detail.discount_amount, 0) : 0;
      const commissionAmount = detail ? toSafeNumber(detail.commission_amount, 0) : 0;
      const dividendPool = Math.max(0, discountAmount - commissionAmount);
      const dividendPerMember = totalMembersCap > 0 ? Math.round(dividendPool / totalMembersCap) : 0;
      const netPayablePerMember = Math.max(0, monthlyAmount - dividendPerMember);

      totalDiscountsDistributed += discountAmount;
      totalCommissionEarned += commissionAmount;
      if (winner) totalAuctionPayouts += toSafeNumber(winner.amount_taken, 0);

      let paidCount = 0;
      let pendingCount = 0;
      let overdueCount = 0;
      let collectedAmount = 0;
      let pendingAmount = 0;

      periodPayments.forEach((p) => {
        if (p.status === 'paid') {
          paidCount += 1;
          collectedAmount += p.amount;
        } else if (p.status === 'overdue') {
          overdueCount += 1;
          pendingAmount += p.amount;
        } else {
          pendingCount += 1;
          pendingAmount += p.amount;
        }
      });

      return {
        cycleNumber: idx + 1,
        collectionPeriod: period,
        monthName: formatPeriodLabel(period),
        monthlyAmount,
        discountAmount,
        commissionAmount,
        dividendPool,
        dividendPerMember,
        netPayablePerMember,
        paymentDueDate: detail?.payment_due_date || '',
        detailStatus: detail?.status || (periodPayments.length > 0 ? 'active' : 'scheduled'),
        isLocked: Boolean(detail?.is_locked),
        customerNotes: detail?.customer_notes || '',
        internalNotes: detail?.internal_notes || '',
        auctionWinnerName: winner?.winner_name || '',
        auctionWinnerPhone: winner?.winner_member_phone || '',
        auctionAmountTaken: winner ? toSafeNumber(winner.amount_taken, 0) : 0,
        auctionDate: winner?.auction_date || '',
        paidCount,
        pendingCount,
        overdueCount,
        collectedAmount,
        pendingAmount,
      };
    });

    const auctions = winnerRows.map((w, idx) => {
      const wTime = new Date(w.auction_date || w.collection_period).getTime();
      const matchedSession = auctionSessionRows.find((a) => {
        const aTime = new Date(a.updated_at || a.created_at).getTime();
        return Math.abs(aTime - wTime) < 1000 * 60 * 60 * 48;
      });
      return {
        cycleNumber: idx + 1,
        collectionPeriod: w.collection_period,
        monthName: formatPeriodLabel(w.collection_period),
        winnerUserId: w.winner_user_id || '',
        winnerName: w.winner_name || '',
        winnerPhone: w.winner_member_phone || '',
        amountTaken: toSafeNumber(w.amount_taken, 0),
        auctionDate: w.auction_date || '',
        auctionType: matchedSession?.auction_type || 'manual/recorded',
      };
    });

    const members = memberRows.map((m) => {
      const userId = m.user_id;
      const userPayments = collectionsByUser.get(userId) || [];

      const userWins = winnerRows.filter(
        (w) =>
          (w.winner_user_id && Number(w.winner_user_id) === Number(userId)) ||
          (w.winner_member_phone && m.phone && String(w.winner_member_phone).trim() === String(m.phone).trim())
      );

      const hasWonAuction = Boolean(m.has_taken_auction_amount == 1 || userWins.length > 0);
      const totalPrizeTaken =
        userWins.length > 0
          ? userWins.reduce((sum, w) => sum + toSafeNumber(w.amount_taken, 0), 0)
          : toSafeNumber(m.auction_amount_taken, 0);

      let paidMonthsCount = 0;
      let pendingMonthsCount = 0;
      let overdueMonthsCount = 0;
      let totalPaid = 0;
      let totalOutstanding = 0;

      userPayments.forEach((p) => {
        if (p.status === 'paid') {
          paidMonthsCount += 1;
          totalPaid += p.amount;
        } else if (p.status === 'overdue') {
          overdueMonthsCount += 1;
          totalOutstanding += p.amount;
        } else {
          pendingMonthsCount += 1;
          totalOutstanding += p.amount;
        }
      });

      const addressParts = [m.street_address, m.city, m.state].filter(Boolean);

      return {
        userId,
        name: m.name || m.nick_name || 'Member',
        nickname: m.nick_name || '',
        phone: m.phone || '',
        email: m.profile_email || m.mail || '',
        dateOfBirth: m.date_of_birth || '',
        address: addressParts.join(', '),
        nomineeName: m.nominee_name || '',
        nomineePhone: m.nominee_phone || '',
        nomineeRelationship: m.nominee_relationship || '',
        accountStatus: m.is_active === 0 ? 'Blocked' : 'Active',
        joinedGroupAt: m.joined_group_at || '',
        hasWonAuction,
        wonAuctionCount: userWins.length || (hasWonAuction ? 1 : 0),
        auctionWonPeriods: userWins.map((w) => formatPeriodLabel(w.collection_period)).join('; '),
        totalPrizeTaken,
        lastAuctionDate: userWins[userWins.length - 1]?.auction_date || m.auction_taken_date || '',
        paidMonthsCount,
        pendingMonthsCount,
        overdueMonthsCount,
        totalPaid,
        totalOutstanding,
      };
    });

    const totalExpected = totalCollected + totalPending + totalOverdue;
    const collectionEfficiencyPercent =
      totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 1000) / 10 : 0;

    await logAuditEvent(req, {
      actionType: 'EXPORT_GROUP_DATA',
      tableName: 'groups',
      recordId: groupId,
      newValues: {
        groupName: groupRow.group_name,
        membersCount: members.length,
        cyclesCount: monthlyCycles.length,
        paymentsCount: payments.length,
      },
    }).catch(() => {});

    return res.status(200).json({
      success: true,
      data: {
        exportedAt: new Date().toISOString(),
        group: {
          id: groupRow.id,
          groupName: groupRow.group_name,
          groupCode: safeDecryptGroupCode(groupRow.group_code),
          status: groupRow.status || 'Not Started',
          groupAmount,
          duration,
          totalMembers: totalMembersCap,
          currentMembers: members.length,
          baseMonthlyInstallment,
          startDate: groupRow.start_date || '',
          endDate: groupRow.end_date || '',
          createdAt: groupRow.created_at || '',
          updatedAt: groupRow.updated_at || '',
        },
        settings: {
          lateFeeEnabled: Boolean(settingsRow?.late_fee_enabled),
          lateFeeAmount: toSafeNumber(settingsRow?.late_fee_amount, 0),
          graceDays: toSafeNumber(settingsRow?.grace_days, 0),
          maxMembers: toSafeNumber(settingsRow?.max_members, totalMembersCap),
          auctionEnabled: settingsRow ? Boolean(settingsRow.auction_enabled) : true,
        },
        summary: {
          enrolledMembers: members.length,
          completedAuctions: auctions.length,
          recordedCycles: monthlyCycles.length,
          recordedPaymentRows: payments.length,
          totalExpected,
          totalCollected,
          totalPending,
          totalOverdue,
          totalPenalties,
          collectionEfficiencyPercent,
          totalDiscountsDistributed,
          totalCommissionEarned,
          totalAuctionPayouts,
        },
        members,
        monthlyCycles,
        auctions,
        payments,
      },
    });
  } catch (error) {
    console.error('Error building complete group export:', error);
    return res.status(500).json({ success: false, message: 'Failed to compile complete group export data' });
  }
};
