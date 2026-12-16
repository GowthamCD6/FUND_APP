const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const JWT_SECRET = process.env.JWT_SECRET;
const db = require('../config/db');

const createSessionId = () => crypto.randomBytes(24).toString('hex');
let warnedShortJwtSecret = false;
const hasConfiguredJwtSecret = () => {
  if (typeof JWT_SECRET !== 'string' || JWT_SECRET.trim().length === 0) {
    return false;
  }
  if (!warnedShortJwtSecret && Buffer.byteLength(JWT_SECRET, 'utf8') < 32) {
    warnedShortJwtSecret = true;
    console.warn('⚠️ Security Notice: JWT_SECRET is shorter than 32 bytes. Consider rotating to a 32+ byte secret.');
  }
  return true;
};
const requireJwtSecret = () => {
  if (!hasConfiguredJwtSecret()) {
    throw new Error('JWT_SECRET must be configured.');
  }
};
const hashToken = (token) => {
  if (typeof token !== 'string' || token.length === 0) {
    throw new TypeError('A non-empty token is required.');
  }
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
};
const tokenHashesMatch = (storedHash, candidateHash) => {
  if (
    typeof storedHash !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(storedHash) ||
    typeof candidateHash !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(candidateHash)
  ) {
    return false;
  }
  return crypto.timingSafeEqual(
    Buffer.from(storedHash, 'hex'),
    Buffer.from(candidateHash, 'hex')
  );
};

// Middleware to verify JWT tokens & server-side Session ID
const authenticateToken = (req, res, next) => {
  res.set('Cache-Control', 'private, no-store, max-age=0');
  res.set('Pragma', 'no-cache');

  const authHeader = req.headers.authorization;
  const bearerMatch = typeof authHeader === 'string'
    ? authHeader.match(/^Bearer\s+(\S+)$/i)
    : null;
  const token = bearerMatch && bearerMatch[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      code: 'TOKEN_REQUIRED',
      message: 'Access token required'
    });
  }

  if (!hasConfiguredJwtSecret()) {
    return res.status(503).json({
      success: false,
      message: 'Authentication is temporarily unavailable.'
    });
  }

  jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }, async (err, user) => {
    if (err) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired token'
      });
    }

    if (!user || typeof user !== 'object' || user.tokenUse !== 'access') {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired token'
      });
    }

    const userId = Number(user.userId || user.id);
    const sessionId = typeof user?.sessionId === 'string' ? user.sessionId.trim() : '';

    if (!Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(401).json({
        success: false,
        code: 'INVALID_TOKEN',
        message: 'Invalid or expired token'
      });
    }

    if (!sessionId || sessionId.length < 16) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_REQUIRED',
        message: 'Valid session ID is required. Please log in again.'
      });
    }

    const headerSessionId = req.headers['x-session-id'];
    if (headerSessionId && String(headerSessionId).trim() !== sessionId) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_MISMATCH',
        message: 'Session identifier mismatch. Please log in again.'
      });
    }

    try {
      const sessionQuery = `SELECT u.id, u.name, u.phone, u.role, u.is_active,
                s.session_id, s.role AS session_role, s.is_revoked, s.expires_at
         FROM user_sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.session_id = ?
           AND s.user_id = ?
           AND s.is_revoked = 0
           AND s.expires_at > NOW()
           AND u.deleted_at IS NULL
         LIMIT 1`;
      let rows;
      try {
        [rows] = await db.promise().query(sessionQuery, [sessionId, userId]);
      } catch (qErr) {
        if (qErr && qErr.code === 'ER_NO_SUCH_TABLE') {
          const { ensureUserSessionsTable } = require('../utils/dbHealthCheck');
          await ensureUserSessionsTable(db.promise());
          [rows] = await db.promise().query(sessionQuery, [sessionId, userId]);
        } else {
          throw qErr;
        }
      }

      if (rows.length === 0) {
        return res.status(401).json({
          success: false,
          code: 'SESSION_INVALID',
          message: 'Session expired or revoked. Please log in again.'
        });
      }

      const activeRow = rows[0];

      if (
        activeRow.is_active === 0 ||
        activeRow.is_active === '0' ||
        activeRow.is_active === false
      ) {
        await db.promise().query(
          `UPDATE user_sessions SET is_revoked = 1, revoked_reason = 'ACCOUNT_INACTIVE' WHERE session_id = ?`,
          [sessionId]
        ).catch((revokeError) => {
          console.error('Failed to revoke inactive account session:', revokeError.code || 'database error');
        });

        return res.status(403).json({
          success: false,
          code: 'ACCOUNT_INACTIVE',
          message: 'Invalid or inactive account.'
        });
      }

      const dbRole = String(activeRow.role || '').trim().toLowerCase();
      const sessionRole = String(activeRow.session_role || '').trim().toLowerCase();
      const tokenRole = String(user.role || '').trim().toLowerCase();

      if (sessionRole !== dbRole || (tokenRole && tokenRole !== dbRole)) {
        await db.promise().query(
          `UPDATE user_sessions SET is_revoked = 1, revoked_reason = 'ROLE_MISMATCH' WHERE session_id = ?`,
          [sessionId]
        ).catch((revokeError) => {
          console.error('Failed to revoke role-mismatched session:', revokeError.code || 'database error');
        });

        return res.status(403).json({
          success: false,
          code: 'SESSION_ROLE_MISMATCH',
          message: 'Session authorization mismatch. Please log in again.'
        });
      }

      req.user = {
        ...user,
        userId: activeRow.id,
        id: activeRow.id,
        username: activeRow.name,
        phone: activeRow.phone,
        role: activeRow.role,
        sessionId: activeRow.session_id,
        sessionRole: activeRow.session_role,
        sessionValidated: true,
      };
      req.sessionId = activeRow.session_id;
    } catch (dbErr) {
      console.error('Authentication session check failed:', dbErr.code || 'database error');
      return res.status(503).json({
        success: false,
        message: 'Authentication is temporarily unavailable.'
      });
    }

    next();
  });
};

// Middleware to optionally verify JWT tokens (won't fail if no token provided)
const authenticateOptional = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const bearerMatch = typeof authHeader === 'string'
    ? authHeader.match(/^Bearer\s+(\S+)$/i)
    : null;
  const token = bearerMatch && bearerMatch[1];

  if (!token) {
    req.user = null;
    return next();
  }

  if (!hasConfiguredJwtSecret()) {
    req.user = null;
    return next();
  }

  jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }, (err, user) => {
    if (err || !user || user.tokenUse !== 'access') {
      req.user = null;
    } else {
      req.user = user;
    }
    next();
  });
};

const generateToken = (payload) => {
  requireJwtSecret();
  return jwt.sign({ ...payload, tokenUse: 'access' }, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '15m'
  });
};

const generateRefreshToken = (payload) => {
  requireJwtSecret();
  return jwt.sign({ ...payload, tokenUse: 'refresh' }, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '365d'
  });
};

const verifyRefreshToken = (token) => {
  try {
    if (!hasConfiguredJwtSecret() || typeof token !== 'string' || token.length === 0) {
      return null;
    }
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    const userId = Number(decoded && decoded.userId);
    if (
      !decoded ||
      typeof decoded !== 'object' ||
      decoded.tokenUse !== 'refresh' ||
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      typeof decoded.sessionId !== 'string' ||
      decoded.sessionId.length < 16
    ) {
      return null;
    }
    return decoded;
  } catch (error) {
    return null;
  }
};

// Middleware to ensure the authenticated user has Admin role & Admin Session ID
const requireAdmin = async (req, res, next) => {
  if (!req.user || !req.user.sessionValidated || !req.sessionId) {
    return res.status(401).json({
      success: false,
      code: 'SESSION_REQUIRED',
      message: 'Valid authenticated session required'
    });
  }

  const dbRole = String(req.user.role || '').trim().toLowerCase();
  const sessionRole = String(req.user.sessionRole || '').trim().toLowerCase();

  if (dbRole === 'admin' && sessionRole === 'admin') {
    return next();
  }

  return res.status(403).json({
    success: false,
    code: 'ADMIN_ACCESS_DENIED',
    message: 'Access denied. Administrative privileges required.'
  });
};

module.exports = {
  authenticateToken,
  authenticateOptional,
  requireAdmin,
  generateToken,
  generateRefreshToken,
  verifyRefreshToken,
  createSessionId,
  hashToken,
  tokenHashesMatch,
  JWT_SECRET
};
