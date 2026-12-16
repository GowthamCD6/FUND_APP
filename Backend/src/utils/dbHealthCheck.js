/**
 * Database Initialization & Startup Check
 * Ensures database schema exists and is properly initialized on startup
 * Prevents data loss from accidental cleanup
 */

const mysql = require('mysql2/promise');
require('dotenv').config();

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'fundapp',
  port: parseInt(process.env.DB_PORT) || 3306,
};

/**
 * Ensure user_sessions table exists with a column type matching users.id
 * and gracefully fall back if an external DB rejects the FK constraint.
 */
async function ensureUserSessionsTable(queryable) {
  let executor = queryable;
  let shouldClose = false;

  if (!executor) {
    executor = await mysql.createConnection({
      host: DB_CONFIG.host,
      user: DB_CONFIG.user,
      password: DB_CONFIG.password,
      database: DB_CONFIG.database,
      port: DB_CONFIG.port,
      ssl: DB_CONFIG.host && DB_CONFIG.host.includes('tidbcloud.com') ? {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true
      } : undefined,
    });
    shouldClose = true;
  }

  try {
    let userIdColType = 'BIGINT UNSIGNED';
    try {
      const [colRows] = await executor.query(
        `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'id'
         LIMIT 1`,
        [DB_CONFIG.database]
      );
      if (colRows && colRows.length > 0 && colRows[0].COLUMN_TYPE) {
        userIdColType = colRows[0].COLUMN_TYPE;
      }
    } catch (_) {
      // Fallback to BIGINT UNSIGNED
    }

    const buildCreateSql = (includeFk) => `
      CREATE TABLE IF NOT EXISTS user_sessions (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        session_id VARCHAR(128) NOT NULL UNIQUE,
        user_id ${userIdColType} NOT NULL,
        role VARCHAR(32) NOT NULL DEFAULT 'User',
        device_id VARCHAR(255) NULL,
        user_agent VARCHAR(512) NULL,
        ip_address VARCHAR(64) NULL,
        refresh_token_hash VARCHAR(128) NULL,
        is_revoked TINYINT(1) NOT NULL DEFAULT 0,
        revoked_reason VARCHAR(255) NULL,
        last_activity_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_user_sessions_active (user_id, is_revoked, expires_at),
        INDEX idx_user_sessions_sid (session_id, is_revoked)${
          includeFk ? ',\n        CONSTRAINT fk_user_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE' : ''
        }
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;

    try {
      await executor.query(buildCreateSql(true));
    } catch (fkErr) {
      console.warn('⚠️ Creating user_sessions without FK constraint due to schema compatibility:', fkErr.code || fkErr.message);
      await executor.query(buildCreateSql(false));
    }
  } finally {
    if (shouldClose && executor && typeof executor.end === 'function') {
      await executor.end().catch(() => {});
    }
  }
}

/**
 * Check if database exists and has all required tables
 */
async function checkAndInitializeDatabase() {
  try {
    // Connect to MySQL without specifying database
    const connection = await mysql.createConnection({
      host: DB_CONFIG.host,
      user: DB_CONFIG.user,
      password: DB_CONFIG.password,
      port: DB_CONFIG.port,
      ssl: DB_CONFIG.host && DB_CONFIG.host.includes('tidbcloud.com') ? {
        minVersion: 'TLSv1.2',
        rejectUnauthorized: true
      } : undefined,
    });

    // Check if database exists
    const [databases] = await connection.query(
      `SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?`,
      [DB_CONFIG.database]
    );

    if (databases.length === 0) {
      console.error(`❌ Database '${DB_CONFIG.database}' not found!`);
      await connection.end();
      process.exit(1);
    }

    // Select the database
    await connection.query(`USE ${DB_CONFIG.database}`);

    // Ensure user_preferences table exists
    await connection.query(`
      CREATE TABLE IF NOT EXISTS user_preferences (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL UNIQUE,
        language VARCHAR(10) DEFAULT 'en',
        security_enabled TINYINT(1) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_user_pref_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // Ensure app_ratings table exists
    await connection.query(`
      CREATE TABLE IF NOT EXISTS app_ratings (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        rating INT NOT NULL,
        feedback TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_app_ratings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // Ensure otp_requests table exists
    await connection.query(`
      CREATE TABLE IF NOT EXISTS otp_requests (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        group_id INT NOT NULL,
        group_name VARCHAR(255) NULL,
        otp_code VARCHAR(10) NOT NULL,
        status ENUM('pending', 'viewed', 'used', 'expired') DEFAULT 'pending',
        expires_at DATETIME NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_otp_user_status (user_id, status),
        INDEX idx_otp_verify (user_id, group_id, status, expires_at),
        CONSTRAINT fk_otp_requests_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS group_auction_bids (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        auction_id BIGINT UNSIGNED NOT NULL,
        user_id BIGINT UNSIGNED NOT NULL,
        bid_amount DECIMAL(12,2) NOT NULL,
        idempotency_key VARCHAR(128) NULL,
        server_timestamp BIGINT UNSIGNED NOT NULL,
        previous_hash CHAR(64) NULL,
        bid_hash CHAR(64) NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_group_auction_bid_idempotency (auction_id, idempotency_key),
        INDEX idx_group_auction_bid_amount (auction_id, bid_amount),
        INDEX idx_group_auction_bid_user (auction_id, user_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // Ensure user_sessions table exists for strict Session ID tracking
    await ensureUserSessionsTable(connection);

    // Check for required tables
    const [tables] = await connection.query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ?`,
      [DB_CONFIG.database]
    );

    const requiredTables = [
      'users',
      'groups',
      'user_grouping',
      'group_monthly_details',
      'group_auction_winners',
      'monthly_collections',
      'refresh_tokens',
      'group_settings',
      'payment_transactions',
      'audit_logs',
      'group_auctions',
      'group_auction_bids',
      'group_auction_participants',
      'user_preferences',
      'app_ratings',
      'otp_requests',
      'system_settings',
      'device_revocation_logs',
      'user_sessions',
    ];

    const existingTables = new Set(tables.map(t => t.TABLE_NAME));
    const missingTables = requiredTables.filter(t => !existingTables.has(t));

    // Ensure V5 WhatsApp columns exist (TiDB Cloud requires individual ALTER TABLE statements)
    const alterQueries = [
      "ALTER TABLE chat_messages ADD COLUMN status ENUM('SENT', 'DELIVERED', 'READ', 'FAILED') NOT NULL DEFAULT 'SENT'",
      "ALTER TABLE chat_messages ADD COLUMN delivered_at TIMESTAMP NULL DEFAULT NULL",
      "ALTER TABLE chat_messages ADD COLUMN edited TINYINT(1) NOT NULL DEFAULT 0",
      "ALTER TABLE chat_messages ADD COLUMN edited_at TIMESTAMP NULL DEFAULT NULL",
      "ALTER TABLE chat_messages ADD COLUMN is_forwarded TINYINT(1) NOT NULL DEFAULT 0",
      "ALTER TABLE chat_messages ADD COLUMN deleted_for_everyone TINYINT(1) NOT NULL DEFAULT 0",
      "ALTER TABLE users ADD COLUMN is_online TINYINT(1) NOT NULL DEFAULT 0",
      "ALTER TABLE users ADD COLUMN last_seen TIMESTAMP NULL DEFAULT NULL",
      "ALTER TABLE users ADD COLUMN bound_device_id VARCHAR(255) NULL",
      "ALTER TABLE users ADD COLUMN device_name VARCHAR(255) NULL",
      "ALTER TABLE users ADD COLUMN device_platform VARCHAR(50) NULL",
      "ALTER TABLE users ADD COLUMN device_model VARCHAR(100) NULL",
      "ALTER TABLE users ADD COLUMN device_bound_at TIMESTAMP NULL",
      "ALTER TABLE users ADD COLUMN device_last_login TIMESTAMP NULL",
      "ALTER TABLE users ADD COLUMN device_status ENUM('UNBOUND', 'BOUND', 'REVOKED') NOT NULL DEFAULT 'UNBOUND'",
      "ALTER TABLE group_auctions ADD COLUMN cycle_month INT NULL",
      "ALTER TABLE group_auctions ADD COLUMN collection_period DATE NULL",
      "ALTER TABLE group_auctions ADD COLUMN is_rerun TINYINT(1) NOT NULL DEFAULT 0",
      "ALTER TABLE group_auctions ADD COLUMN draw_strategy VARCHAR(32) NOT NULL DEFAULT 'random'",
      "ALTER TABLE group_auctions ADD COLUMN privileged_winner_id BIGINT UNSIGNED NULL",
      "ALTER TABLE group_auction_participants MODIFY COLUMN joined_status VARCHAR(20) NOT NULL DEFAULT 'pending'",
      "ALTER TABLE chat_rooms MODIFY COLUMN type VARCHAR(40) NOT NULL DEFAULT 'private'"
    ];

    for (const q of alterQueries) {
      try {
        await connection.query(q);
      } catch (e) { /* Column may already exist */ }
    }

    const auctionBidSchemaQueries = [
      "ALTER TABLE group_auction_bids ADD COLUMN idempotency_key VARCHAR(128) NULL",
      "ALTER TABLE group_auction_bids ADD COLUMN server_timestamp BIGINT UNSIGNED NOT NULL DEFAULT 0",
      "ALTER TABLE group_auction_bids ADD COLUMN previous_hash CHAR(64) NULL",
      "ALTER TABLE group_auction_bids ADD COLUMN bid_hash CHAR(64) NULL",
      "CREATE UNIQUE INDEX uq_group_auction_bid_idempotency ON group_auction_bids (auction_id, idempotency_key)",
    ];
    for (const query of auctionBidSchemaQueries) {
      try {
        await connection.query(query);
      } catch (error) {
        if (!['ER_DUP_FIELDNAME', 'ER_DUP_KEYNAME'].includes(error.code)) {
          throw error;
        }
      }
    }

    await connection.query(`
      CREATE TABLE IF NOT EXISTS message_reactions (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        message_id BIGINT UNSIGNED NOT NULL,
        user_id BIGINT UNSIGNED NOT NULL,
        reaction VARCHAR(32) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uk_msg_user_react (message_id, user_id),
        CONSTRAINT fk_react_msg FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE,
        CONSTRAINT fk_react_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS user_deleted_messages (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        message_id BIGINT UNSIGNED NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uk_user_del_msg (user_id, message_id),
        CONSTRAINT fk_del_usr FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_del_msg FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS user_chat_settings (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        room_id BIGINT UNSIGNED NOT NULL,
        is_pinned TINYINT(1) NOT NULL DEFAULT 0,
        is_muted TINYINT(1) NOT NULL DEFAULT 0,
        is_archived TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_user_room_stg (user_id, room_id),
        CONSTRAINT fk_stg_usr FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_stg_room FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS starred_messages (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        message_id BIGINT UNSIGNED NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uk_usr_star_msg (user_id, message_id),
        CONSTRAINT fk_star_usr FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_star_msg FOREIGN KEY (message_id) REFERENCES chat_messages(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS user_deleted_chats (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        room_id BIGINT UNSIGNED NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uk_usr_del_room (user_id, room_id),
        CONSTRAINT fk_del_room_usr FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_del_room_chat FOREIGN KEY (room_id) REFERENCES chat_rooms(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS system_settings (
        setting_key VARCHAR(100) PRIMARY KEY,
        setting_value JSON NOT NULL,
        description VARCHAR(255) NULL,
        updated_by BIGINT UNSIGNED NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS device_revocation_logs (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NOT NULL,
        revoked_device_id VARCHAR(255) NULL,
        revoked_device_name VARCHAR(255) NULL,
        revoked_by BIGINT UNSIGNED NULL,
        reason VARCHAR(255) NULL,
        revoked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_drl_user (user_id),
        CONSTRAINT fk_drl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await connection.query(`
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
        INDEX idx_ndl_user_date (user_id, dispatch_date),
        CONSTRAINT fk_ndl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await connection.end();

    return true;

  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    process.exit(1);
  }
}

checkAndInitializeDatabase.ensureUserSessionsTable = ensureUserSessionsTable;
module.exports = checkAndInitializeDatabase;
