const db = require('../../config/db');

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function formatPeriodLabel(periodStr) {
  const [yStr, mStr] = String(periodStr).split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const monthName = MONTH_NAMES[month - 1] || `Month ${month}`;
  return { year, month, monthName };
}

function getCurrentMonthStartStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
}

/**
 * Shared ledger aggregator across non-deleted groups, enrolled members,
 * recorded payments, and monthly cycle configurations.
 * Ensures Overview KPIs, Respective Ledger, and Cumulative Pool always match exactly.
 */
async function buildLedgerData({ groupId = null } = {}) {
  const groupParams = [];
  let groupWhere = 'WHERE g.deleted_at IS NULL';
  if (groupId) {
    groupWhere += ' AND g.id = ?';
    groupParams.push(groupId);
  }

  const conn = await db.promise().getConnection();
  let groups, enrolledRows, mcRows, gmdRows, winnerRows;
  try {
    [groups] = await conn.query(`
      SELECT 
        g.id, g.group_name, g.group_code, g.group_amount, g.duration,
        g.total_members, g.current_members, g.status,
        DATE_FORMAT(g.start_date, '%Y-%m-%d') AS start_date,
        DATE_FORMAT(g.end_date, '%Y-%m-%d') AS end_date
      FROM \`groups\` g
      ${groupWhere}
      ORDER BY g.status ASC, g.group_name ASC
    `, groupParams);

    [enrolledRows] = await conn.query(`
      SELECT 
        ug.group_id, u.id AS user_id, u.name, u.phone
      FROM user_grouping ug
      JOIN users u ON u.id = ug.user_id
      JOIN \`groups\` g ON g.id = ug.group_id AND g.deleted_at IS NULL
      ${groupId ? 'WHERE ug.group_id = ?' : ''}
      ORDER BY u.name ASC
    `, groupParams);

    [mcRows] = await conn.query(`
      SELECT 
        mc.id, mc.group_id, mc.user_id,
        DATE_FORMAT(mc.collection_period, '%Y-%m-01') AS period,
        u.name AS user_name, u.phone AS user_phone,
        mc.amount, mc.status, mc.payment_method,
        DATE_FORMAT(mc.due_date, '%Y-%m-%d') AS due_date,
        DATE_FORMAT(mc.paid_date, '%Y-%m-%d %H:%i:%s') AS paid_date,
        mc.receipt_number
      FROM monthly_collections mc
      JOIN \`groups\` g ON g.id = mc.group_id AND g.deleted_at IS NULL
      JOIN users u ON u.id = mc.user_id
      WHERE mc.deleted_at IS NULL ${groupId ? 'AND mc.group_id = ?' : ''}
      ORDER BY mc.collection_period DESC, u.name ASC
    `, groupParams);

    [gmdRows] = await conn.query(`
      SELECT 
        gmd.group_id,
        DATE_FORMAT(gmd.collection_period, '%Y-%m-01') AS period,
        MAX(gmd.monthly_amount) AS monthly_amount,
        SUM(COALESCE(gmd.discount_amount, 0)) AS discount_amount,
        SUM(COALESCE(gmd.commission_amount, 0)) AS commission_amount
      FROM group_monthly_details gmd
      JOIN \`groups\` g ON g.id = gmd.group_id AND g.deleted_at IS NULL
      WHERE gmd.deleted_at IS NULL ${groupId ? 'AND gmd.group_id = ?' : ''}
      GROUP BY gmd.group_id, DATE_FORMAT(gmd.collection_period, '%Y-%m-01')
    `, groupParams);

    [winnerRows] = await conn.query(`
      SELECT 
        gaw.group_id,
        DATE_FORMAT(gaw.collection_period, '%Y-%m-01') AS period,
        gaw.winner_name, gaw.winner_member_phone, gaw.amount_taken,
        DATE_FORMAT(gaw.auction_date, '%Y-%m-%d') AS auction_date
      FROM group_auction_winners gaw
      JOIN \`groups\` g ON g.id = gaw.group_id AND g.deleted_at IS NULL
      WHERE gaw.deleted_at IS NULL ${groupId ? 'AND gaw.group_id = ?' : ''}
    `, groupParams);
  } finally {
    conn.release();
  }

  const membersByGroup = new Map();
  enrolledRows.forEach(r => {
    if (!membersByGroup.has(r.group_id)) membersByGroup.set(r.group_id, []);
    membersByGroup.get(r.group_id).push({
      userId: r.user_id,
      name: r.name,
      phone: r.phone || '—'
    });
  });

  const gmdByGroupPeriod = new Map();
  const periodsByGroup = new Map();
  const ensurePeriod = (gid, period) => {
    if (!periodsByGroup.has(gid)) periodsByGroup.set(gid, new Set());
    periodsByGroup.get(gid).add(period);
  };

  gmdRows.forEach(d => {
    const key = `${d.group_id}:${d.period}`;
    gmdByGroupPeriod.set(key, {
      monthlyAmount: parseFloat(d.monthly_amount || 0),
      discountAmount: parseFloat(d.discount_amount || 0),
      commissionAmount: parseFloat(d.commission_amount || 0)
    });
    ensurePeriod(d.group_id, d.period);
  });

  const mcByGroupPeriod = new Map();
  mcRows.forEach(mc => {
    const key = `${mc.group_id}:${mc.period}`;
    if (!mcByGroupPeriod.has(key)) mcByGroupPeriod.set(key, []);
    mcByGroupPeriod.get(key).push(mc);
    ensurePeriod(mc.group_id, mc.period);
  });

  const winnerByGroupPeriod = new Map();
  winnerRows.forEach(w => {
    winnerByGroupPeriod.set(`${w.group_id}:${w.period}`, {
      name: w.winner_name,
      phone: w.winner_member_phone,
      amountTaken: parseFloat(w.amount_taken || 0),
      auctionDate: w.auction_date
    });
  });

  const currentMonthStart = getCurrentMonthStartStr();

  const groupLedgers = groups.map(g => {
    const duration = Number(g.duration) || 20;
    const groupAmount = parseFloat(g.group_amount || 0);
    const totalMembers = Number(g.total_members) || duration;
    const enrolled = membersByGroup.get(g.id) || [];
    const currentMembers = enrolled.length > 0 ? enrolled.length : Number(g.current_members || 0);
    const baseInstallment = duration > 0 ? Math.round(groupAmount / duration) : 0;

    // Generate elapsed chit cycle periods from start_date up to current month, merged with recorded MC/GMD periods
    const candidatePeriods = new Set(periodsByGroup.get(g.id) || []);
    if (g.start_date) {
      const [sy, sm] = String(g.start_date).split('-').map(Number);
      if (sy && sm) {
        for (let idx = 0; idx < duration; idx++) {
          const cycleDate = new Date(sy, (sm - 1) + idx, 1);
          const pStr = `${cycleDate.getFullYear()}-${String(cycleDate.getMonth() + 1).padStart(2, '0')}-01`;
          if (pStr > currentMonthStart) break;
          candidatePeriods.add(pStr);
        }
      }
    }

    const periodList = Array.from(candidatePeriods)
      .filter(p => p <= currentMonthStart || mcByGroupPeriod.has(`${g.id}:${p}`))
      .sort((a, b) => (a < b ? 1 : -1));

    let groupCollected = 0;
    let groupPending = 0;
    let groupExpected = 0;
    let groupDividends = 0;
    let groupCommissions = 0;

    const months = [];

    for (const period of periodList) {
      const key = `${g.id}:${period}`;
      const gmd = gmdByGroupPeriod.get(key) || { monthlyAmount: 0, discountAmount: 0, commissionAmount: 0 };
      const periodMcRows = mcByGroupPeriod.get(key) || [];
      const mcByUser = new Map(periodMcRows.map(r => [Number(r.user_id), r]));

      const cycleBase = gmd.monthlyAmount > 0 ? gmd.monthlyAmount : baseInstallment;
      const dividendPool = Math.max(0, gmd.discountAmount - gmd.commissionAmount);
      const dividendPerMember = totalMembers > 0 ? Math.round(dividendPool / totalMembers) : 0;
      const defaultNetDue = gmd.monthlyAmount > 0
        ? gmd.monthlyAmount
        : Math.max(0, baseInstallment - dividendPerMember);

      const subscribers = [];
      const seenUserIds = new Set();

      // Build subscriber rows for every enrolled group member
      for (const m of enrolled) {
        seenUserIds.add(Number(m.userId));
        const rec = mcByUser.get(Number(m.userId));
        if (rec) {
          const amt = parseFloat(rec.amount || defaultNetDue);
          const isPaid = String(rec.status || '').toLowerCase() === 'paid';
          const status = isPaid ? 'paid' : (String(rec.status || '').toLowerCase() === 'overdue' || period < currentMonthStart ? 'overdue' : 'pending');
          subscribers.push({
            id: rec.id,
            userId: m.userId,
            name: m.name,
            phone: m.phone,
            dueAmount: amt,
            paidAmount: isPaid ? amt : 0,
            balanceAmount: isPaid ? 0 : amt,
            amount: amt,
            status,
            paymentMethod: rec.payment_method || (isPaid ? 'Cash/UPI' : '—'),
            dueDate: rec.due_date,
            paidDate: rec.paid_date || null,
            receiptNumber: rec.receipt_number || '—'
          });
        } else {
          const status = period < currentMonthStart ? 'overdue' : 'pending';
          subscribers.push({
            id: `pending-${g.id}-${period}-${m.userId}`,
            userId: m.userId,
            name: m.name,
            phone: m.phone,
            dueAmount: defaultNetDue,
            paidAmount: 0,
            balanceAmount: defaultNetDue,
            amount: defaultNetDue,
            status,
            paymentMethod: '—',
            dueDate: null,
            paidDate: null,
            receiptNumber: '—'
          });
        }
      }

      // Include any extra payment record whose user isn't currently in user_grouping
      for (const rec of periodMcRows) {
        if (seenUserIds.has(Number(rec.user_id))) continue;
        const amt = parseFloat(rec.amount || defaultNetDue);
        const isPaid = String(rec.status || '').toLowerCase() === 'paid';
        subscribers.push({
          id: rec.id,
          userId: rec.user_id,
          name: rec.user_name,
          phone: rec.user_phone || '—',
          dueAmount: amt,
          paidAmount: isPaid ? amt : 0,
          balanceAmount: isPaid ? 0 : amt,
          amount: amt,
          status: isPaid ? 'paid' : (String(rec.status || '').toLowerCase() === 'overdue' ? 'overdue' : 'pending'),
          paymentMethod: rec.payment_method || '—',
          dueDate: rec.due_date,
          paidDate: rec.paid_date || null,
          receiptNumber: rec.receipt_number || '—'
        });
      }

      const expectedInflow = subscribers.reduce((sum, s) => sum + s.dueAmount, 0);
      const collectedInflow = subscribers.reduce((sum, s) => sum + s.paidAmount, 0);
      const pendingInflow = subscribers.reduce((sum, s) => sum + s.balanceAmount, 0);
      const paidCount = subscribers.filter(s => s.status === 'paid').length;
      const pendingCount = subscribers.length - paidCount;

      // Drop genuinely empty cycles (e.g. 0 enrolled members and 0 payment records)
      if (subscribers.length === 0 || (expectedInflow === 0 && collectedInflow === 0)) {
        continue;
      }

      const efficiency = expectedInflow > 0 ? Math.round((collectedInflow / expectedInflow) * 1000) / 10 : 0;
      const { year: pYear, month: pMonth, monthName } = formatPeriodLabel(period);

      groupCollected += collectedInflow;
      groupPending += pendingInflow;
      groupExpected += expectedInflow;
      groupDividends += dividendPool;
      groupCommissions += gmd.commissionAmount;

      months.push({
        period,
        year: pYear,
        month: pMonth,
        monthName,
        baseInstallment: cycleBase,
        discountAmount: gmd.discountAmount,
        commissionAmount: gmd.commissionAmount,
        dividendPool,
        dividendPerMember,
        netPayablePerMember: defaultNetDue,
        expectedInflow,
        collectedInflow,
        pendingInflow,
        paidCount,
        pendingCount,
        totalSubscribers: subscribers.length,
        efficiency,
        status: pendingCount === 0 && paidCount > 0 ? 'FULLY_COLLECTED' : (paidCount > 0 ? 'PARTIAL' : 'PENDING'),
        winner: winnerByGroupPeriod.get(key) || null,
        subscribers
      });
    }

    return {
      group: {
        id: g.id,
        name: g.group_name,
        code: g.group_code,
        groupAmount,
        amount: groupAmount,
        duration,
        totalMembers,
        currentMembers,
        baseInstallment,
        status: g.status,
        startDate: g.start_date,
        endDate: g.end_date
      },
      summary: {
        totalCollected: groupCollected,
        totalPending: groupPending,
        totalExpected: groupExpected,
        collectionEfficiency: groupExpected > 0 ? Math.round((groupCollected / groupExpected) * 1000) / 10 : 0,
        totalDiscountsDistributed: groupDividends,
        totalCommissionEarned: groupCommissions
      },
      months
    };
  });

  return groupLedgers;
}

function filterMonthsByYearMonth(months, parsedYear, parsedMonth) {
  return months.filter(m => {
    if (parsedYear && m.year !== parsedYear) return false;
    if (parsedMonth && m.month !== parsedMonth) return false;
    return true;
  });
}

/**
 * 1. GET /api/admin/collections/analytics/overview
 * Returns executive high-level figures across all chit pools (optionally filtered by year & month)
 */
exports.getAnalyticsOverview = async (req, res) => {
  try {
    const { year, month } = req.query;
    const parsedYear = year && Number.isInteger(Number(year)) ? Number(year) : null;
    const parsedMonth = month && Number.isInteger(Number(month)) && Number(month) >= 1 && Number(month) <= 12 ? Number(month) : null;

    const [groupLedgers, [subRows]] = await Promise.all([
      buildLedgerData(),
      db.promise().query(`
        SELECT COUNT(DISTINCT ug.user_id) AS total_subscribers
        FROM user_grouping ug
        JOIN \`groups\` g ON g.id = ug.group_id AND g.deleted_at IS NULL
      `)
    ]);

    let totalPoolValue = 0;
    let activeGroups = 0;
    let completedGroups = 0;
    let totalCollected = 0;
    let totalPending = 0;
    let totalCommissionEarned = 0;
    let totalDividendsDistributed = 0;
    const yearSet = new Set();

    // Aggregate per period to get latest/selected month collectible figure
    const periodMap = new Map();

    groupLedgers.forEach(gl => {
      const g = gl.group;
      const st = String(g.status || '').toLowerCase();
      totalPoolValue += g.groupAmount;
      if (st === 'ongoing' || st === 'active') activeGroups += 1;
      if (st === 'completed') completedGroups += 1;

      gl.months.forEach(m => yearSet.add(m.year));

      const filteredMonths = filterMonthsByYearMonth(gl.months, parsedYear, parsedMonth);
      filteredMonths.forEach(m => {
        totalCollected += m.collectedInflow;
        totalPending += m.pendingInflow;
        totalCommissionEarned += m.commissionAmount;
        totalDividendsDistributed += m.dividendPool;

        if (!periodMap.has(m.period)) {
          periodMap.set(m.period, {
            period: m.period,
            label: `${m.monthName} ${m.year}`,
            toCollect: 0,
            collected: 0,
            pending: 0
          });
        }
        const agg = periodMap.get(m.period);
        agg.toCollect += m.expectedInflow;
        agg.collected += m.collectedInflow;
        agg.pending += m.pendingInflow;
      });
    });

    const sortedPeriods = Array.from(periodMap.values()).sort((a, b) => (a.period < b.period ? 1 : -1));
    const latestPeriod = sortedPeriods[0] || null;
    const totalInflowExpected = totalCollected + totalPending;
    const efficiencyRate = totalInflowExpected > 0
      ? Math.round((totalCollected / totalInflowExpected) * 1000) / 10
      : 0;

    return res.status(200).json({
      success: true,
      data: {
        totalGroups: groupLedgers.length,
        activeGroups,
        completedGroups,
        totalPoolValue,
        totalCollected,
        totalPending,
        totalInflowExpected,
        efficiencyRate,
        currentMonthToCollect: latestPeriod ? latestPeriod.toCollect : 0,
        currentMonthCollected: latestPeriod ? latestPeriod.collected : 0,
        currentMonthPending: latestPeriod ? latestPeriod.pending : 0,
        currentMonthLabel: latestPeriod ? latestPeriod.label : 'No Active Cycle',
        totalSubscribers: Number(subRows[0]?.total_subscribers || 0),
        totalCommissionEarned,
        totalDividendsDistributed,
        availableYears: Array.from(yearSet).sort((a, b) => b - a)
      }
    });
  } catch (error) {
    console.error('getAnalyticsOverview error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch collection analytics overview' });
  }
};

/**
 * 2. GET /api/admin/collections/analytics/cumulative-monthly
 * Returns corporate cumulative collections grouped month by month across ALL chits
 */
exports.getCumulativeMonthlyCollections = async (req, res) => {
  try {
    const { year, month } = req.query;
    const parsedYear = year && Number.isInteger(Number(year)) ? Number(year) : null;
    const parsedMonth = month && Number.isInteger(Number(month)) && Number(month) >= 1 && Number(month) <= 12 ? Number(month) : null;
    const groupLedgers = await buildLedgerData();

    const periodMap = new Map();

    groupLedgers.forEach(gl => {
      const g = gl.group;
      const filteredMonths = filterMonthsByYearMonth(gl.months, parsedYear, parsedMonth);
      filteredMonths.forEach(m => {
        if (!periodMap.has(m.period)) {
          periodMap.set(m.period, {
            period: m.period,
            year: m.year,
            month: m.month,
            monthName: m.monthName,
            activeGroupsCount: 0,
            collectedAmount: 0,
            pendingAmount: 0,
            expectedAmount: 0,
            paidCount: 0,
            pendingCount: 0,
            totalDiscount: 0,
            totalCommission: 0,
            groups: []
          });
        }
        const entry = periodMap.get(m.period);
        entry.activeGroupsCount += 1;
        entry.collectedAmount += m.collectedInflow;
        entry.pendingAmount += m.pendingInflow;
        entry.expectedAmount += m.expectedInflow;
        entry.paidCount += m.paidCount;
        entry.pendingCount += m.pendingCount;
        entry.totalDiscount += m.dividendPool;
        entry.totalCommission += m.commissionAmount;
        entry.groups.push({
          groupId: g.id,
          groupName: g.name,
          groupAmount: g.groupAmount,
          memberCount: m.totalSubscribers,
          perMemberDue: m.netPayablePerMember,
          collectedAmount: m.collectedInflow,
          pendingAmount: m.pendingInflow,
          expectedAmount: m.expectedInflow,
          paidCount: m.paidCount,
          pendingCount: m.pendingCount,
          collectionRate: m.efficiency
        });
      });
    });

    const formattedData = Array.from(periodMap.values())
      .filter(entry => entry.expectedAmount > 0 || entry.collectedAmount > 0)
      .map(entry => ({
        ...entry,
        collectionRate: entry.expectedAmount > 0
          ? Math.round((entry.collectedAmount / entry.expectedAmount) * 1000) / 10
          : 0
      }))
      .sort((a, b) => (a.period < b.period ? 1 : -1));

    return res.status(200).json({
      success: true,
      data: formattedData
    });
  } catch (error) {
    console.error('getCumulativeMonthlyCollections error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch cumulative monthly collections' });
  }
};

/**
 * 3. GET /api/admin/collections/analytics/group-monthly
 * Returns detailed monthly & subscriber breakdown for a single respective chit group
 */
exports.getGroupMonthlyCollections = async (req, res) => {
  try {
    const groupId = Number(req.query.groupId);
    const { year, month } = req.query;

    if (!groupId || !Number.isInteger(groupId)) {
      return res.status(400).json({ success: false, message: 'Valid groupId is required' });
    }

    const parsedYear = year && Number.isInteger(Number(year)) ? Number(year) : null;
    const parsedMonth = month && Number.isInteger(Number(month)) && Number(month) >= 1 && Number(month) <= 12 ? Number(month) : null;
    const ledgers = await buildLedgerData({ groupId });

    if (ledgers.length === 0) {
      return res.status(404).json({ success: false, message: 'Chit group not found' });
    }

    const fullPayload = ledgers[0];
    const availablePeriods = fullPayload.months.map(m => ({
      period: m.period,
      year: m.year,
      month: m.month,
      monthName: m.monthName
    }));
    const months = filterMonthsByYearMonth(fullPayload.months, parsedYear, parsedMonth);
    const totalCollected = months.reduce((s, m) => s + m.collectedInflow, 0);
    const totalPending = months.reduce((s, m) => s + m.pendingInflow, 0);
    const totalExpected = totalCollected + totalPending;

    return res.status(200).json({
      success: true,
      data: {
        group: fullPayload.group,
        summary: {
          totalCollected,
          totalPending,
          totalExpected,
          collectionEfficiency: totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 1000) / 10 : 0,
          totalDiscountsDistributed: months.reduce((s, m) => s + m.dividendPool, 0),
          totalCommissionEarned: months.reduce((s, m) => s + m.commissionAmount, 0)
        },
        availablePeriods,
        months
      }
    });
  } catch (error) {
    console.error('getGroupMonthlyCollections error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch group monthly collections' });
  }
};

/**
 * 4. GET /api/admin/collections/analytics/groups-list
 * Returns list of available chit groups for selection
 */
exports.getChitGroupsList = async (req, res) => {
  try {
    const groupLedgers = await buildLedgerData();
    return res.status(200).json({
      success: true,
      data: groupLedgers.map(gl => ({
        id: gl.group.id,
        name: gl.group.name,
        code: gl.group.code,
        amount: gl.group.groupAmount,
        duration: gl.group.duration,
        totalMembers: gl.group.totalMembers,
        currentMembers: gl.group.currentMembers,
        status: gl.group.status,
        totalCollected: gl.summary.totalCollected,
        totalPending: gl.summary.totalPending,
        efficiencyRate: gl.summary.collectionEfficiency
      }))
    });
  } catch (error) {
    console.error('getChitGroupsList error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch chit groups list' });
  }
};

/**
 * 5. POST /api/admin/collections/analytics/calculate
 * Interactive Calculation Engine for Chit Collections, Auctions & Dividends
 */
exports.calculateChitCollection = async (req, res) => {
  try {
    const {
      groupAmount = 100000,
      duration = 20,
      totalMembers = 20,
      auctionDiscount = 20000,
      commissionRate = 5,
      expectedCollectionRate = 100
    } = req.body;

    const gAmount = Math.max(1000, parseFloat(groupAmount) || 100000);
    const dur = Math.max(1, parseInt(duration, 10) || 20);
    const members = Math.max(1, parseInt(totalMembers, 10) || dur);
    const disc = Math.max(0, Math.min(gAmount * 0.4, parseFloat(auctionDiscount) || 0));
    const commRate = Math.max(0, Math.min(10, parseFloat(commissionRate) || 5));
    const realization = Math.max(1, Math.min(100, parseFloat(expectedCollectionRate) || 100));

    const baseInstallment = Math.round(gAmount / dur);
    const foremanCommission = Math.round(gAmount * (commRate / 100));
    const dividendPool = Math.max(0, disc - foremanCommission);
    const dividendPerMember = members > 0 ? Math.round(dividendPool / members) : 0;
    const netInstallmentPerMember = Math.max(0, baseInstallment - dividendPerMember);
    const grossTotalCollection = baseInstallment * members;
    const netTotalExpectedCollection = netInstallmentPerMember * members;
    const projectedCollectionInflow = Math.round(netTotalExpectedCollection * (realization / 100));
    const projectedShortfall = Math.max(0, netTotalExpectedCollection - projectedCollectionInflow);
    const prizeMoneyDisbursed = gAmount - disc;
    const foremanNetYield = foremanCommission;

    return res.status(200).json({
      success: true,
      data: {
        inputs: {
          groupAmount: gAmount,
          duration: dur,
          totalMembers: members,
          auctionDiscount: disc,
          commissionRate: commRate,
          expectedCollectionRate: realization
        },
        installments: {
          baseInstallment,
          netInstallmentPerMember,
          dividendPerMember,
          savingsPerMember: dividendPerMember
        },
        pools: {
          auctionDiscount: disc,
          foremanCommission,
          dividendPool,
          grossTotalCollection,
          netTotalExpectedCollection,
          prizeMoneyDisbursed
        },
        projections: {
          projectedCollectionInflow,
          projectedShortfall,
          foremanNetYield
        }
      }
    });
  } catch (error) {
    console.error('calculateChitCollection error:', error);
    return res.status(500).json({ success: false, message: 'Failed to calculate chit collection' });
  }
};
