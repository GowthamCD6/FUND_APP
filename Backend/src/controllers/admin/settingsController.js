const connection = require('../../config/db');

const DEFAULT_AUCTION_CONFIG = {
  defaultDurationMinutes: 5,
  defaultDurationSeconds: 300,
  minBidStep: 1000,
  maxDiscountPercent: 30,
  autoExtendOnLastSeconds: true,
  extendMinutes: 1,
  extendSeconds: 60,
  foremanCommissionPercent: 5
};

const getAuctionSettings = async (req, res) => {
  try {
    const [rows] = await connection.promise().query(
      "SELECT setting_value, updated_at FROM system_settings WHERE setting_key = 'auction_engine'"
    );

    if (rows && rows.length > 0) {
      let val = rows[0].setting_value;
      if (typeof val === 'string') {
        try { val = JSON.parse(val); } catch (e) {}
      }
      return res.status(200).json({
        success: true,
        data: { ...DEFAULT_AUCTION_CONFIG, ...val },
        updatedAt: rows[0].updated_at
      });
    }

    return res.status(200).json({
      success: true,
      data: DEFAULT_AUCTION_CONFIG
    });
  } catch (err) {
    console.error('Error fetching auction settings:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve auction engine configuration',
      error: err.message
    });
  }
};

const saveAuctionSettings = async (req, res) => {
  try {
    const settings = req.body;
    if (!settings || typeof settings !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }

    const durationMins = Number(settings.defaultDurationMinutes) || Math.round((Number(settings.defaultDurationSeconds) || 300) / 60);
    const extMins = Number(settings.extendMinutes) || Math.max(1, Math.round((Number(settings.extendSeconds) || 60) / 60));
    const minBidStep = Number(settings.minBidStep) || 1000;
    const foremanCommission = Number(settings.foremanCommissionPercent) || 5;
    const maxDiscount = Number(settings.maxDiscountPercent) || 30;

    if (durationMins < 1 || durationMins > 60) {
      return res.status(400).json({ success: false, message: 'Duration must be between 1 and 60 minutes' });
    }
    if (minBidStep < 100) {
      return res.status(400).json({ success: false, message: 'Minimum bid step cannot be less than ₹100' });
    }
    if (foremanCommission < 1 || foremanCommission > 10) {
      return res.status(400).json({ success: false, message: 'Commission must be between 1% and 10%' });
    }
    if (maxDiscount < 5 || maxDiscount > 40) {
      return res.status(400).json({ success: false, message: 'Discount cap must be between 5% and 40%' });
    }

    const sanitizedSettings = {
      defaultDurationMinutes: durationMins,
      defaultDurationSeconds: durationMins * 60,
      autoExtendOnLastSeconds: Boolean(settings.autoExtendOnLastSeconds),
      extendMinutes: extMins,
      extendSeconds: extMins * 60,
      minBidStep,
      foremanCommissionPercent: foremanCommission,
      maxDiscountPercent: maxDiscount
    };

    const adminUserId = req.user?.id || req.user?.userId || null;

    const sql = `
      INSERT INTO system_settings (setting_key, setting_value, description, updated_by)
      VALUES ('auction_engine', ?, 'Reverse auction engine default parameters', ?)
      ON DUPLICATE KEY UPDATE 
        setting_value = VALUES(setting_value),
        updated_by = VALUES(updated_by),
        updated_at = CURRENT_TIMESTAMP
    `;

    await connection.promise().query(sql, [JSON.stringify(sanitizedSettings), adminUserId]);

    return res.status(200).json({
      success: true,
      message: 'Auction engine configuration saved successfully in database',
      data: sanitizedSettings
    });
  } catch (err) {
    console.error('Error saving auction settings:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to save auction configuration in database',
      error: err.message
    });
  }
};

const DEFAULT_PLATFORM_CONFIG = {
  companyName: 'GDK Chit Funds',
  tagline: 'Trusted Community Chit & Reverse Auction Platform',
  receiptPrefix: 'GDK-RCP',
  supportPhone: '+91 44 3344 5566',
  supportWhatsapp: '+91 98765 43210',
  supportEmail: 'tech-ops@gdkchitfunds.com',
  officeHours: 'Mon - Sat, 9:30 AM - 6:30 PM',
  serverNote: 'MySQL 8.0 & Node.js backend operational with zero latency.',
  defaultDueDay: 15,
  latePenaltyPercent: 2,
  allowPartialPayments: true,
  enableLiveBetting: true,
  enableRandomDraw: true,
  enableUserSelfJoin: true,
  complianceRules: [
    { num: 1, title: 'New Member Policy', desc: 'New joining members will receive the chit amount at the end of the chit cycle after completion of baseline cycle.' },
    { num: 2, title: 'Auction Attendance & Proxy', desc: 'All members must participate in or designate authorized electronic proxy for monthly auction proceedings.' },
    { num: 3, title: 'Installment Schedules', desc: 'Monthly installments are payable prior to auction date without default to qualify for dividend distribution.' },
    { num: 4, title: 'Bidding Mechanism', desc: 'The eligible subscriber submitting the lowest bid within statutory discount cap wins that month\'s prize pool.' },
    { num: 5, title: 'Guarantor Mandate', desc: 'Winning subscribers must submit verified surety and guarantor documentation prior to fund disbursement.' },
    { num: 6, title: 'Statutory Documentation', desc: 'Mandatory Aadhaar KYC, PAN card, and verified active bank accounts required for all registered participants.' },
    { num: 7, title: 'Late Payment Penalties', desc: 'Delayed payments incur agreed statutory interest penalties and loss of dividend shares for delinquent months.' },
    { num: 8, title: 'Chit Group Completion', desc: 'A group cleanly concludes when all monthly cycles are executed and 100% of subscribers have prized.' },
    { num: 9, title: 'Financial Confidentiality', desc: 'All bid registers, member personal information, and ledger records remain strictly confidential.' },
    { num: 10, title: 'Emergency Management', desc: 'In verified emergencies, admin management possesses statutory discretion for structured payment plans.' },
    { num: 11, title: 'Dispute Arbitration', desc: 'Disputes are resolved under the Tamil Nadu Chit Funds Act registrar arbitration mechanism.' },
    { num: 12, title: 'Regulatory Compliance', desc: '100% adherence to Central Chit Funds Act 1982 and state registration guidelines.' },
  ],
};

const getPlatformConfig = async (req, res) => {
  try {
    const [rows] = await connection.promise().query(
      "SELECT setting_value, updated_at FROM system_settings WHERE setting_key = 'platform_config'"
    );

    if (rows && rows.length > 0) {
      let val = rows[0].setting_value;
      if (typeof val === 'string') {
        try { val = JSON.parse(val); } catch (e) { val = {}; }
      }
      return res.status(200).json({
        success: true,
        data: { ...DEFAULT_PLATFORM_CONFIG, ...(val || {}) },
        updatedAt: rows[0].updated_at,
      });
    }

    return res.status(200).json({
      success: true,
      data: DEFAULT_PLATFORM_CONFIG,
    });
  } catch (err) {
    console.error('Error fetching platform config:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve platform configuration',
      error: err.message,
    });
  }
};

const savePlatformConfig = async (req, res) => {
  try {
    const incoming = req.body;
    if (!incoming || typeof incoming !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid configuration payload' });
    }

    // Merge with existing stored settings so partial saves (e.g., rules only or support only) preserve other keys
    let current = { ...DEFAULT_PLATFORM_CONFIG };
    const [rows] = await connection.promise().query(
      "SELECT setting_value FROM system_settings WHERE setting_key = 'platform_config'"
    );
    if (rows && rows.length > 0) {
      let val = rows[0].setting_value;
      if (typeof val === 'string') {
        try { val = JSON.parse(val); } catch (e) { val = {}; }
      }
      current = { ...current, ...(val || {}) };
    }

    const merged = {
      ...current,
      ...(incoming.companyName !== undefined ? { companyName: String(incoming.companyName).trim() || DEFAULT_PLATFORM_CONFIG.companyName } : {}),
      ...(incoming.tagline !== undefined ? { tagline: String(incoming.tagline).trim() } : {}),
      ...(incoming.receiptPrefix !== undefined ? { receiptPrefix: String(incoming.receiptPrefix).trim() || 'GDK-RCP' } : {}),
      ...(incoming.supportPhone !== undefined ? { supportPhone: String(incoming.supportPhone).trim() } : {}),
      ...(incoming.supportWhatsapp !== undefined ? { supportWhatsapp: String(incoming.supportWhatsapp).trim() } : {}),
      ...(incoming.supportEmail !== undefined ? { supportEmail: String(incoming.supportEmail).trim() } : {}),
      ...(incoming.officeHours !== undefined ? { officeHours: String(incoming.officeHours).trim() } : {}),
      ...(incoming.serverNote !== undefined ? { serverNote: String(incoming.serverNote).trim() } : {}),
      ...(incoming.defaultDueDay !== undefined ? { defaultDueDay: Math.max(1, Math.min(28, Number(incoming.defaultDueDay) || 15)) } : {}),
      ...(incoming.latePenaltyPercent !== undefined ? { latePenaltyPercent: Math.max(0, Math.min(25, Number(incoming.latePenaltyPercent) || 0)) } : {}),
      ...(incoming.allowPartialPayments !== undefined ? { allowPartialPayments: Boolean(incoming.allowPartialPayments) } : {}),
      ...(incoming.enableLiveBetting !== undefined ? { enableLiveBetting: Boolean(incoming.enableLiveBetting) } : {}),
      ...(incoming.enableRandomDraw !== undefined ? { enableRandomDraw: Boolean(incoming.enableRandomDraw) } : {}),
      ...(incoming.enableUserSelfJoin !== undefined ? { enableUserSelfJoin: Boolean(incoming.enableUserSelfJoin) } : {}),
      ...(Array.isArray(incoming.complianceRules)
        ? {
            complianceRules: incoming.complianceRules
              .filter(r => r && (r.title || r.desc))
              .map((r, idx) => ({
                num: idx + 1,
                title: String(r.title || `Rule ${idx + 1}`).trim(),
                desc: String(r.desc || '').trim(),
              })),
          }
        : {}),
    };

    const adminUserId = req.user?.id || req.user?.userId || null;
    await connection.promise().query(
      `INSERT INTO system_settings (setting_key, setting_value, description, updated_by)
       VALUES ('platform_config', ?, 'Customizable platform identity, governance, rules, and support settings', ?)
       ON DUPLICATE KEY UPDATE
         setting_value = VALUES(setting_value),
         updated_by = VALUES(updated_by),
         updated_at = CURRENT_TIMESTAMP`,
      [JSON.stringify(merged), adminUserId]
    );

    return res.status(200).json({
      success: true,
      message: 'Platform configuration saved successfully',
      data: merged,
    });
  } catch (err) {
    console.error('Error saving platform config:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to save platform configuration',
      error: err.message,
    });
  }
};

module.exports = {
  getAuctionSettings,
  saveAuctionSettings,
  getPlatformConfig,
  savePlatformConfig,
};