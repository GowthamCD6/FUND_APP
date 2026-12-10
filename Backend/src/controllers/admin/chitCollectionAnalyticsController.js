const db = require('../../config/db');

/**
 * Format month name helper
 */
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * 1. GET /api/admin/collections/analytics/overview
 * Returns executive high-level figures across all chit pools
 */
exports.getAnalyticsOverview = async (req, res) => {
  try {
    const [
      [groupRows],
      [collectionRows],
      [subscriberRows],
      [detailRows],
      [yearRows]
    ] = await Promise.all([
      db.promise().query(`
        SELECT 
          COUNT(*) AS total_groups,
          COUNT(CASE WHEN LOWER(status) IN ('ongoing', 'active') THEN 1 END) AS active_groups,
          COUNT(CASE WHEN LOWER(status) = 'completed' THEN 1 END) AS completed_groups,
          COALESCE(SUM(group_amount), 0) AS total_pool_value
        FROM \`groups\`
        WHERE deleted_at IS NULL
      `),
      db.promise().query(`
        SELECT 
          COALESCE(SUM(CASE WHEN mc.status = 'paid' THEN mc.amount ELSE 0 END), 0) AS total_collected,
          COALESCE(SUM(CASE WHEN mc.status != 'paid' THEN mc.amount ELSE 0 END), 0) AS total_pending
        FROM monthly_collections mc
        JOIN \`groups\` g ON mc.group_id = g.id AND g.deleted_at IS NULL
        WHERE mc.deleted_at IS NULL
      `),
      db.promise().query(`
        SELECT COUNT(DISTINCT ug.user_id) AS total_subscribers
        FROM user_grouping ug
        JOIN \`groups\` g ON ug.group_id = g.id AND g.deleted_at IS NULL
      `),
      db.promise().query(`
        SELECT 
          COALESCE(SUM(COALESCE(gmd.commission_amount, 0)), 0) AS total_commission_earned,
          COALESCE(SUM(COALESCE(gmd.discount_amount, 0)), 0) AS total_discounts_recorded,
          COALESCE(SUM(GREATEST(0, COALESCE(gmd.discount_amount, 0) - COALESCE(gmd.commission_amount, 0))), 0) AS total_dividends_distributed
        FROM group_monthly_details gmd
        JOIN \`groups\` g ON gmd.group_id = g.id AND g.deleted_at IS NULL
        WHERE gmd.deleted_at IS NULL
      `),
      db.promise().query(`
        SELECT DISTINCT YEAR(mc.collection_period) AS yr
        FROM monthly_collections mc
        JOIN \`groups\` g ON mc.group_id = g.id AND g.deleted_at IS NULL
        WHERE mc.deleted_at IS NULL AND mc.collection_period IS NOT NULL
        ORDER BY yr DESC
      `)
    ]);

    const gData = groupRows[0] || {};
    const cData = collectionRows[0] || {};
    const sData = subscriberRows[0] || {};
    const dData = detailRows[0] || {};

    const totalCollected = parseFloat(cData.total_collected || 0);
    const totalPending = parseFloat(cData.total_pending || 0);
    const totalInflowExpected = totalCollected + totalPending;
    const efficiencyRate = totalInflowExpected > 0
      ? Math.round((totalCollected / totalInflowExpected) * 1000) / 10
      : 0;

    return res.status(200).json({
      success: true,
      data: {
        totalGroups: Number(gData.total_groups || 0),
        activeGroups: Number(gData.active_groups || 0),
        completedGroups: Number(gData.completed_groups || 0),
        totalPoolValue: parseFloat(gData.total_pool_value || 0),
        totalCollected,
        totalPending,
        totalInflowExpected,
        efficiencyRate,
        totalSubscribers: Number(sData.total_subscribers || 0),
        totalCommissionEarned: parseFloat(dData.total_commission_earned || 0),
        totalDiscountsRecorded: parseFloat(dData.total_discounts_recorded || 0),
        totalDividendsDistributed: parseFloat(dData.total_dividends_distributed || 0),
        availableYears: yearRows.map(r => Number(r.yr)).filter(Boolean),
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
    const { year } = req.query;
    let yearFilterMc = '';
    let yearFilterGmd = '';
    const params = [];

    if (year && Number.isInteger(Number(year))) {
      yearFilterMc = 'AND YEAR(mc.collection_period) = ?';
      yearFilterGmd = 'AND YEAR(gmd.collection_period) = ?';
      params.push(Number(year));
    }

    const [[monthlyRows], [periodDetails], [groupBreakdowns]] = await Promise.all([
      db.promise().query(`
        SELECT 
          DATE_FORMAT(mc.collection_period, '%Y-%m-01') AS period,
          YEAR(mc.collection_period) AS year,
          MONTH(mc.collection_period) AS month,
          COUNT(DISTINCT mc.group_id) AS active_groups_count,
          COUNT(mc.id) AS total_records,
          SUM(CASE WHEN mc.status = 'paid' THEN mc.amount ELSE 0 END) AS collected_amount,
          SUM(CASE WHEN mc.status != 'paid' THEN mc.amount ELSE 0 END) AS pending_amount,
          SUM(mc.amount) AS expected_amount,
          COUNT(CASE WHEN mc.status = 'paid' THEN 1 END) AS paid_count,
          COUNT(CASE WHEN mc.status != 'paid' THEN 1 END) AS pending_count
        FROM monthly_collections mc
        JOIN \`groups\` g ON mc.group_id = g.id AND g.deleted_at IS NULL
        WHERE mc.deleted_at IS NULL ${yearFilterMc}
        GROUP BY period, year, month
        ORDER BY period DESC
      `, params),
      db.promise().query(`
        SELECT 
          DATE_FORMAT(gmd.collection_period, '%Y-%m-01') AS period,
          SUM(COALESCE(gmd.discount_amount, 0)) AS total_discount,
          SUM(COALESCE(gmd.commission_amount, 0)) AS total_commission,
          SUM(GREATEST(0, COALESCE(gmd.discount_amount, 0) - COALESCE(gmd.commission_amount, 0))) AS total_dividends
        FROM group_monthly_details gmd
        JOIN \`groups\` g ON gmd.group_id = g.id AND g.deleted_at IS NULL
        WHERE gmd.deleted_at IS NULL ${yearFilterGmd}
        GROUP BY period
      `, params),
      db.promise().query(`
        SELECT 
          DATE_FORMAT(mc.collection_period, '%Y-%m-01') AS period,
          g.id AS group_id,
          g.group_name,
          g.group_amount,
          SUM(CASE WHEN mc.status = 'paid' THEN mc.amount ELSE 0 END) AS collected_amount,
          SUM(CASE WHEN mc.status != 'paid' THEN mc.amount ELSE 0 END) AS pending_amount,
          SUM(mc.amount) AS expected_amount,
          COUNT(CASE WHEN mc.status = 'paid' THEN 1 END) AS paid_count,
          COUNT(CASE WHEN mc.status != 'paid' THEN 1 END) AS pending_count
        FROM monthly_collections mc
        JOIN \`groups\` g ON mc.group_id = g.id AND g.deleted_at IS NULL
        WHERE mc.deleted_at IS NULL ${yearFilterMc}
        GROUP BY period, g.id, g.group_name, g.group_amount
        ORDER BY period DESC, g.group_name ASC
      `, params)
    ]);

    const detailsMap = new Map();
    periodDetails.forEach(d => {
      detailsMap.set(d.period, {
        discount: parseFloat(d.total_discount || 0),
        commission: parseFloat(d.total_commission || 0),
        dividends: parseFloat(d.total_dividends || 0)
      });
    });

    const groupsByPeriod = new Map();
    groupBreakdowns.forEach(gb => {
      if (!groupsByPeriod.has(gb.period)) {
        groupsByPeriod.set(gb.period, []);
      }
      const collected = parseFloat(gb.collected_amount || 0);
      const pending = parseFloat(gb.pending_amount || 0);
      const expected = parseFloat(gb.expected_amount || 0);
      const rate = expected > 0 ? Math.round((collected / expected) * 1000) / 10 : 0;
      groupsByPeriod.get(gb.period).push({
        groupId: gb.group_id,
        groupName: gb.group_name,
        groupAmount: parseFloat(gb.group_amount || 0),
        collectedAmount: collected,
        pendingAmount: pending,
        expectedAmount: expected,
        paidCount: Number(gb.paid_count || 0),
        pendingCount: Number(gb.pending_count || 0),
        collectionRate: rate
      });
    });

    const formattedData = monthlyRows.map(row => {
      const monthIdx = Number(row.month) - 1;
      const collected = parseFloat(row.collected_amount || 0);
      const pending = parseFloat(row.pending_amount || 0);
      const expected = parseFloat(row.expected_amount || 0);
      const rate = expected > 0 ? Math.round((collected / expected) * 1000) / 10 : 0;
      const details = detailsMap.get(row.period) || { discount: 0, commission: 0, dividends: 0 };

      return {
        period: row.period,
        year: Number(row.year),
        month: Number(row.month),
        monthName: MONTH_NAMES[monthIdx] || `Month ${row.month}`,
        activeGroupsCount: Number(row.active_groups_count || 0),
        totalRecords: Number(row.total_records || 0),
        collectedAmount: collected,
        pendingAmount: pending,
        expectedAmount: expected,
        paidCount: Number(row.paid_count || 0),
        pendingCount: Number(row.pending_count || 0),
        collectionRate: rate,
        totalDiscount: details.dividends,
        totalAuctionDiscount: details.discount,
        totalCommission: details.commission,
        groups: groupsByPeriod.get(row.period) || []
      };
    });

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
 * Returns detailed monthly breakdown for a single respective chit group
 */
exports.getGroupMonthlyCollections = async (req, res) => {
  try {
    const groupId = Number(req.query.groupId);
    const { year } = req.query;

    if (!groupId || !Number.isInteger(groupId)) {
      return res.status(400).json({ success: false, message: 'Valid groupId is required' });
    }

    // 1. Fetch group metadata
    const [[group]] = await db.promise().query(`
      SELECT 
        id, group_name, group_code, group_amount, duration, total_members, current_members,
        DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date,
        DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date,
        status
      FROM \`groups\`
      WHERE id = ? AND deleted_at IS NULL
      LIMIT 1
    `, [groupId]);

    if (!group) {
      return res.status(404).json({ success: false, message: 'Chit group not found' });
    }

    const duration = Number(group.duration) || 20;
    const groupAmount = parseFloat(group.group_amount || 0);
    const totalMembers = Number(group.total_members) || duration;
    const baseInstallment = duration > 0 ? Math.round(groupAmount / duration) : 0;

    // 2. Fetch monthly collections, subscriber drilldown, and auction winners in parallel
    let yearFilter = '';
    const params = [groupId];
    if (year && Number.isInteger(Number(year))) {
      yearFilter = 'AND YEAR(mc.collection_period) = ?';
      params.push(Number(year));
    }

    const [[monthlyCollections], [subscriberRecords], [winnerRows]] = await Promise.all([
      db.promise().query(`
        SELECT 
          DATE_FORMAT(mc.collection_period, '%Y-%m-01') AS period,
          YEAR(mc.collection_period) AS year,
          MONTH(mc.collection_period) AS month,
          SUM(CASE WHEN mc.status = 'paid' THEN mc.amount ELSE 0 END) AS collected_amount,
          SUM(CASE WHEN mc.status != 'paid' THEN mc.amount ELSE 0 END) AS pending_amount,
          SUM(mc.amount) AS total_amount,
          COUNT(CASE WHEN mc.status = 'paid' THEN 1 END) AS paid_count,
          COUNT(CASE WHEN mc.status != 'paid' THEN 1 END) AS pending_count,
          COUNT(CASE WHEN mc.status = 'overdue' THEN 1 END) AS overdue_count,
          COUNT(mc.id) AS total_subscribers,
          COALESCE(gmd.monthly_amount, 0) AS configured_monthly_amount,
          COALESCE(gmd.discount_amount, 0) AS discount_amount,
          COALESCE(gmd.commission_amount, 0) AS commission_amount
        FROM monthly_collections mc
        LEFT JOIN (
          SELECT 
            group_id,
            DATE_FORMAT(collection_period, '%Y-%m-01') AS gmd_period,
            MAX(monthly_amount) AS monthly_amount,
            SUM(COALESCE(discount_amount, 0)) AS discount_amount,
            SUM(COALESCE(commission_amount, 0)) AS commission_amount
          FROM group_monthly_details
          WHERE group_id = ? AND deleted_at IS NULL
          GROUP BY group_id, DATE_FORMAT(collection_period, '%Y-%m-01')
        ) gmd ON gmd.group_id = mc.group_id AND gmd.gmd_period = DATE_FORMAT(mc.collection_period, '%Y-%m-01')
        WHERE mc.group_id = ? AND mc.deleted_at IS NULL ${yearFilter}
        GROUP BY period, year, month, gmd.monthly_amount, gmd.discount_amount, gmd.commission_amount
        ORDER BY period DESC
      `, [groupId, ...params]),
      db.promise().query(`
        SELECT 
          mc.id,
          mc.user_id,
          DATE_FORMAT(mc.collection_period, '%Y-%m-01') AS period,
          u.name AS user_name,
          u.phone AS user_phone,
          mc.amount,
          mc.status,
          mc.payment_method,
          DATE_FORMAT(mc.due_date, '%Y-%m-%d') AS due_date,
          DATE_FORMAT(mc.paid_date, '%Y-%m-%d %H:%i:%s') AS paid_date,
          mc.receipt_number
        FROM monthly_collections mc
        JOIN users u ON mc.user_id = u.id
        WHERE mc.group_id = ? AND mc.deleted_at IS NULL ${yearFilter}
        ORDER BY mc.collection_period DESC, u.name ASC
      `, params),
      db.promise().query(`
        SELECT 
          DATE_FORMAT(collection_period, '%Y-%m-01') AS period,
          winner_name,
          winner_member_phone,
          amount_taken,
          DATE_FORMAT(auction_date, '%Y-%m-%d') AS auction_date
        FROM group_auction_winners
        WHERE group_id = ? AND deleted_at IS NULL
      `, [groupId])
    ]);

    const winnerByPeriod = new Map();
    winnerRows.forEach(w => {
      winnerByPeriod.set(w.period, {
        name: w.winner_name,
        phone: w.winner_member_phone,
        amountTaken: parseFloat(w.amount_taken || 0),
        auctionDate: w.auction_date
      });
    });

    // Group subscriber records by period
    const subscribersByPeriod = new Map();
    subscriberRecords.forEach(s => {
      if (!subscribersByPeriod.has(s.period)) {
        subscribersByPeriod.set(s.period, []);
      }
      subscribersByPeriod.get(s.period).push({
        id: s.id,
        userId: s.user_id,
        name: s.user_name,
        phone: s.user_phone,
        amount: parseFloat(s.amount || 0),
        status: (s.status || 'pending').toLowerCase(),
        paymentMethod: s.payment_method || 'N/A',
        dueDate: s.due_date,
        paidDate: s.paid_date,
        receiptNumber: s.receipt_number || 'N/A'
      });
    });

    let overallGroupCollected = 0;
    let overallGroupPending = 0;
    let overallDiscounts = 0;
    let overallCommissions = 0;

    const formattedMonths = monthlyCollections.map(row => {
      const monthIdx = Number(row.month) - 1;
      const collected = parseFloat(row.collected_amount || 0);
      const pending = parseFloat(row.pending_amount || 0);
      const totalAmount = parseFloat(row.total_amount || 0);
      const discount = parseFloat(row.discount_amount || 0);
      const commission = parseFloat(row.commission_amount || 0);
      const paidCount = Number(row.paid_count || 0);
      const pendingCount = Number(row.pending_count || 0);
      const overdueCount = Number(row.overdue_count || 0);

      overallGroupCollected += collected;
      overallGroupPending += pending;
      overallDiscounts += discount;
      overallCommissions += commission;

      const efficiency = totalAmount > 0 ? Math.round((collected / totalAmount) * 1000) / 10 : 0;
      const dividendPool = Math.max(0, discount - commission);
      const dividendPerMember = totalMembers > 0 ? Math.round(dividendPool / totalMembers) : 0;
      const cycleBase = Number(row.configured_monthly_amount) > 0 ? Number(row.configured_monthly_amount) : baseInstallment;
      const netPayablePerMember = Math.max(0, cycleBase - dividendPerMember);

      return {
        period: row.period,
        year: Number(row.year),
        month: Number(row.month),
        monthName: MONTH_NAMES[monthIdx] || `Month ${row.month}`,
        baseInstallment: cycleBase,
        discountAmount: discount,
        commissionAmount: commission,
        dividendPool,
        dividendPerMember,
        netPayablePerMember,
        expectedInflow: totalAmount,
        collectedInflow: collected,
        pendingInflow: pending,
        paidCount,
        pendingCount,
        overdueCount,
        efficiency,
        status: pendingCount === 0 && paidCount > 0 ? 'FULLY_COLLECTED' : (paidCount > 0 ? 'PARTIAL' : 'PENDING'),
        winner: winnerByPeriod.get(row.period) || null,
        subscribers: subscribersByPeriod.get(row.period) || []
      };
    });

    const totalGroupInflowExpected = overallGroupCollected + overallGroupPending;
    const groupEfficiency = totalGroupInflowExpected > 0
      ? Math.round((overallGroupCollected / totalGroupInflowExpected) * 1000) / 10
      : 0;

    return res.status(200).json({
      success: true,
      data: {
        group: {
          id: group.id,
          name: group.group_name,
          code: group.group_code,
          groupAmount,
          duration,
          totalMembers,
          currentMembers: Number(group.current_members || totalMembers),
          baseInstallment,
          status: group.status,
          startDate: group.start_date,
          endDate: group.end_date
        },
        summary: {
          totalCollected: overallGroupCollected,
          totalPending: overallGroupPending,
          totalExpected: totalGroupInflowExpected,
          collectionEfficiency: groupEfficiency,
          totalDiscountsDistributed: Math.max(0, overallDiscounts - overallCommissions),
          totalCommissionEarned: overallCommissions
        },
        months: formattedMonths
      }
    });
  } catch (error) {
    console.error('getGroupMonthlyCollections error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch group monthly collections' });
  }
};

/**
 * 4. GET /api/admin/collections/analytics/groups-list
 * Returns list of available chit groups for dropdown selection
 */
exports.getChitGroupsList = async (req, res) => {
  try {
    const [groups] = await db.promise().query(`
      SELECT 
        g.id,
        g.group_name,
        g.group_code,
        g.group_amount,
        g.duration,
        g.total_members,
        g.current_members,
        g.status,
        COALESCE(SUM(CASE WHEN mc.status = 'paid' THEN mc.amount ELSE 0 END), 0) AS total_collected,
        COALESCE(SUM(CASE WHEN mc.status != 'paid' THEN mc.amount ELSE 0 END), 0) AS total_pending
      FROM \`groups\` g
      LEFT JOIN monthly_collections mc ON g.id = mc.group_id AND mc.deleted_at IS NULL
      WHERE g.deleted_at IS NULL
      GROUP BY g.id, g.group_name, g.group_code, g.group_amount, g.duration, g.total_members, g.current_members, g.status
      ORDER BY g.status ASC, g.group_name ASC
    `);

    return res.status(200).json({
      success: true,
      data: groups.map(g => {
        const totalCollected = parseFloat(g.total_collected || 0);
        const totalPending = parseFloat(g.total_pending || 0);
        const totalExpected = totalCollected + totalPending;
        return {
          id: g.id,
          name: g.group_name,
          code: g.group_code,
          amount: parseFloat(g.group_amount || 0),
          duration: Number(g.duration || 20),
          totalMembers: Number(g.total_members || 20),
          currentMembers: Number(g.current_members || g.total_members || 20),
          status: g.status,
          totalCollected,
          totalPending,
          efficiencyRate: totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 1000) / 10 : 0
        };
      })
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
      commissionRate = 5, // 5% default standard in Chit Funds Act 1982
      expectedCollectionRate = 100 // percentage
    } = req.body;

    const gAmount = Math.max(1000, parseFloat(groupAmount) || 100000);
    const dur = Math.max(1, parseInt(duration) || 20);
    const members = Math.max(1, parseInt(totalMembers) || dur);
    const disc = Math.max(0, Math.min(gAmount * 0.4, parseFloat(auctionDiscount) || 0)); // max 40% cap
    const commRate = Math.max(0, Math.min(10, parseFloat(commissionRate) || 5));
    const realization = Math.max(1, Math.min(100, parseFloat(expectedCollectionRate) || 100));

    // Base installment per member
    const baseInstallment = Math.round(gAmount / dur);

    // Company commission (5% of chit pool value)
    const foremanCommission = Math.round(gAmount * (commRate / 100));

    // Dividend pool to be distributed to subscribers
    const dividendPool = Math.max(0, disc - foremanCommission);

    // Dividend per subscriber
    const dividendPerMember = members > 0 ? Math.round(dividendPool / members) : 0;

    // Actual Net installment payable per subscriber
    const netInstallmentPerMember = Math.max(0, baseInstallment - dividendPerMember);

    // Total gross and net collection expected from all members
    const grossTotalCollection = baseInstallment * members;
    const netTotalExpectedCollection = netInstallmentPerMember * members;

    // Projected realization based on expected collection rate
    const projectedCollectionInflow = Math.round(netTotalExpectedCollection * (realization / 100));
    const projectedShortfall = Math.max(0, netTotalExpectedCollection - projectedCollectionInflow);

    // Prize money paid to winning bidder
    const prizeMoneyDisbursed = gAmount - disc;

    // Net Foreman cashflow / yield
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
