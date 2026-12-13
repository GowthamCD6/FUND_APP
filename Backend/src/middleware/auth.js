const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET;
const db = require('../config/db');

// Middleware to verify JWT tokens
const authenticateToken = (req, res, next) => {
  res.set('Cache-Control', 'no-store');

  const authHeader = req.headers.authorization;
  const bearerMatch = typeof authHeader === 'string'
    ? authHeader.match(/^Bearer\s+(\S+)$/i)
    : null;
  const token = bearerMatch && bearerMatch[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access token required'
    });
  }

  if (!JWT_SECRET) {
    return res.status(503).json({
      success: false,
      message: 'Authentication is temporarily unavailable.'
    });
  }

  jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }, async (err, user) => {
    if (err) {
      return res.status(403).json({
        success: false,
        message: 'Invalid or expired token'
      });
    }

    const userId = Number(user && (user.userId || user.id));
    if (!user || typeof user !== 'object' || !Number.isSafeInteger(userId) || userId <= 0) {
      return res.status(403).json({
        success: false,
        message: 'Invalid or expired token'
      });
    }

    try {
      const [rows] = await db.promise().query(
        'SELECT is_active FROM users WHERE id = ? AND deleted_at IS NULL',
        [userId]
      );

      if (
        rows.length === 0 ||
        rows[0].is_active === 0 ||
        rows[0].is_active === '0' ||
        rows[0].is_active === false
      ) {
        return res.status(403).json({
          success: false,
          message: 'Invalid or inactive account.'
        });
      }
    } catch (dbErr) {
      console.error('Authentication status check failed:', dbErr.code || 'database error');
      return res.status(503).json({
        success: false,
        message: 'Authentication is temporarily unavailable.'
      });
    }

    req.user = user;
    next();
  });
};

// Middleware to optionally verify JWT tokens (won't fail if no token provided)
const authenticateOptional = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    req.user = null;
    return next();
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      req.user = null;
    } else {
      req.user = user;
    }
    next();
  });
};

// Generate JWT token (extended to 365d so users remain persistently logged in)
const generateToken = (payload, expiresIn = '365d') => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
};

// Generate refresh token (extended to 365d)
const generateRefreshToken = (payload) => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '365d' });
};

// Verify refresh token
const verifyRefreshToken = (token) => {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
};

// Middleware to ensure the authenticated user has Admin role/privileges
const requireAdmin = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
  }
  const tokenRole = String(req.user.role || req.user.userType || req.user.type || '').toLowerCase();
  const isAdmin = tokenRole === 'admin' || req.user.isAdmin === true || req.user.is_admin === 1;

  if (isAdmin) {
    return next();
  }

  // Fallback database lookup if role was omitted in token
  try {
    const userId = req.user.userId || req.user.id;
    if (userId) {
      const [rows] = await db.promise().query(
        'SELECT role FROM users WHERE id = ? AND deleted_at IS NULL',
        [userId]
      );
      if (rows.length > 0) {
        const dbRole = String(rows[0].role || '').toLowerCase();
        if (dbRole === 'admin') {
          req.user.role = 'admin';
          return next();
        }
      }
    }
  } catch (dbErr) {
    console.error('Error verifying admin role in DB:', dbErr);
  }

  return res.status(403).json({
    success: false,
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
  JWT_SECRET
};
