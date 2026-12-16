const bcrypt = require('bcryptjs');
const { passwordEncryptAES } = require('../../utils/decryptAES');
const db = require('../../config/db');
const {
  generateToken,
  generateRefreshToken,
  verifyRefreshToken,
  createSessionId,
  hashToken,
  tokenHashesMatch,
  JWT_SECRET
} = require('../../middleware/auth');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { addUserToGlobalCommunity } = require('../../utils/communityHelper');
const cloudinaryService = require('../../services/cloudinaryService');
const { ensureUserSessionsTable } = require('../../utils/dbHealthCheck');

const insertUserSession = async ({ sessionId, userId, role, deviceId, req, refreshTokenHash }) => {
  const params = [
    sessionId,
    userId,
    role || 'User',
    deviceId ? String(deviceId).trim().slice(0, 255) : null,
    req.headers['user-agent'] ? String(req.headers['user-agent']).slice(0, 500) : null,
    req.ip ? String(req.ip).slice(0, 64) : null,
    refreshTokenHash
  ];
  const sql = `INSERT INTO user_sessions (session_id, user_id, role, device_id, user_agent, ip_address, refresh_token_hash, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 365 DAY))`;
  try {
    await db.promise().query(sql, params);
  } catch (err) {
    if (err && err.code === 'ER_NO_SUCH_TABLE') {
      await ensureUserSessionsTable(db.promise());
      await db.promise().query(sql, params);
      return;
    }
    throw err;
  }
};

// User Registration
exports.register = async (req, res) => {
  try {
    const { name, phone, password } = req.body;
    if (!name || !phone || !password) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }
    // Check if user already exists
    const checkUserSql = 'SELECT * FROM users WHERE phone = ? AND deleted_at IS NULL';
    const [results] = await db.promise().query(checkUserSql, [phone]);

    if (results.length > 0) {
      return res.status(409).json({ success: false, message: 'User with this phone already exists' });
    }
    
    // Encrypt password with AES, then hash with bcrypt (consistent with password management)
    const encryptedPassword = passwordEncryptAES(password);
    const hashedPassword = await bcrypt.hash(encryptedPassword, 12);
    
    const insertUserSql = `INSERT INTO users (name, phone, password, created_at) VALUES (?, ?, ?, NOW())`;
    const [result] = await db.promise().query(insertUserSql, [name, phone, hashedPassword]);
    
    const userId = result.insertId;
    const sessionId = createSessionId();
    const tokenPayload = { userId, username: name, phone, role: 'User', sessionId };
    const accessToken = generateToken(tokenPayload);
    const refreshToken = generateRefreshToken({ userId, role: 'User', sessionId });
    
    const storeTokenSql = 'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 365 DAY))';
    await db.promise().query(storeTokenSql, [userId, hashToken(refreshToken)]);

    await insertUserSession({
      sessionId,
      userId,
      role: 'User',
      deviceId: null,
      req,
      refreshTokenHash: hashToken(refreshToken)
    });

    // Auto-add new user to Global Community chat room
    await addUserToGlobalCommunity(userId, 'Member');

    res.set('X-Session-Id', sessionId);
    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: { user: { id: userId, username: name, phone, role: 'User' }, accessToken, refreshToken, sessionId }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// User Login
exports.login = async (req, res) => {
  try {
    const { phone, password, deviceId, deviceName, devicePlatform, deviceModel } = req.body;
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';

    if (!cleanPhone || !password) {
      return res.status(400).json({ success: false, message: 'Phone and password are required' });
    }

    const findUserSql = `
      SELECT id, name as username, phone, role, password, is_active,
             bound_device_id, device_name, device_platform, device_model, device_bound_at, device_status
      FROM users 
      WHERE phone = ? AND deleted_at IS NULL
    `;
    const [results] = await db.promise().query(findUserSql, [cleanPhone]);

    if (results.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid phone or password' });
    }

    const user = results[0];

    if (user.is_active === 0) {
      return res.status(403).json({ success: false, message: 'Your account has been blocked by an administrator. Please contact the admin.' });
    }

    // Encrypt the password with AES first, then compare with bcrypt
    const encryptedPassword = passwordEncryptAES(password);
    const isPasswordValid = await bcrypt.compare(encryptedPassword, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({ success: false, message: 'Invalid phone or password' });
    }

    // ── SINGLE DEVICE BINDING ENFORCEMENT ──
    if (user.role === 'User') {
      const incomingDeviceId = deviceId ? String(deviceId).trim() : null;

      if (!incomingDeviceId) {
        return res.status(403).json({
          success: false,
          code: 'DEVICE_ID_REQUIRED',
          message: 'Device verification identifier is required to access your registered account.'
        });
      }

      // Check 1: Ensure this device is not already bound to a DIFFERENT user account
      const [otherUserRows] = await db.promise().query(
        `SELECT id, name, phone, device_name
         FROM users
         WHERE bound_device_id = ?
           AND device_status = 'BOUND'
           AND role = 'User'
           AND id != ?
           AND deleted_at IS NULL
         LIMIT 1`,
        [incomingDeviceId, user.id]
      );

      if (otherUserRows.length > 0) {
        return res.status(403).json({
          success: false,
          code: 'DEVICE_ALREADY_BOUND_TO_OTHER_USER',
          message: 'This device is already registered to another user account, so you cannot log in to a different account on this device. Please contact your Chit Administrator to revoke the existing device binding first.',
          data: {
            isDeviceLocked: true,
            conflictType: 'DEVICE_IN_USE'
          }
        });
      }

      const cleanDeviceName = deviceName || deviceModel || (devicePlatform ? `${devicePlatform} Device` : 'Mobile App Device');

      if (!user.bound_device_id || user.device_status === 'UNBOUND' || user.device_status === 'REVOKED') {
        // Case 1: First login or device session was revoked by Admin -> Bind new device
        await db.promise().query(
          `UPDATE users 
           SET bound_device_id = ?, device_name = ?, device_platform = ?, device_model = ?, 
               device_bound_at = NOW(), device_last_login = NOW(), device_status = 'BOUND' 
           WHERE id = ?`,
          [incomingDeviceId, cleanDeviceName, devicePlatform || 'Mobile', deviceModel || null, user.id]
        );
      } else if (user.bound_device_id === incomingDeviceId) {
        // Case 2: Same device logging in (even after logging out) -> Allow and update metadata/timestamp
        await db.promise().query(
          `UPDATE users 
           SET device_name = COALESCE(?, device_name),
               device_platform = COALESCE(?, device_platform),
               device_model = COALESCE(?, device_model),
               device_last_login = NOW()
           WHERE id = ?`,
          [cleanDeviceName || null, devicePlatform || null, deviceModel || null, user.id]
        );
      } else {
        // Case 3: Different device attempting to log in with same credentials -> BLOCK
        const currentBoundName = user.device_name || user.device_platform || 'another device';
        return res.status(403).json({
          success: false,
          code: 'DEVICE_BOUND_MISMATCH',
          message: `You have already logged in on another device (${currentBoundName}), so you cannot log in on this device. Please contact your Chit Administrator to revoke access before switching devices.`,
          data: {
            isDeviceLocked: true,
            boundDeviceName: currentBoundName,
            boundDevicePlatform: user.device_platform,
            boundAt: user.device_bound_at
          }
        });
      }
    } else if (user.role === 'Admin' && deviceId) {
      // Record admin last device info
      await db.promise().query(
        `UPDATE users SET device_last_login = NOW() WHERE id = ?`,
        [user.id]
      );
    }

    // Generate Session ID & JWT tokens
    const sessionId = createSessionId();
    const tokenPayload = { 
      userId: user.id, 
      username: user.username, 
      phone: user.phone, 
      role: user.role,
      sessionId
    };
    
    const accessToken = generateToken(tokenPayload);
    const refreshToken = generateRefreshToken({ userId: user.id, role: user.role, sessionId });

    const storeTokenSql = 'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 365 DAY))';
    await db.promise().query(storeTokenSql, [user.id, hashToken(refreshToken)]);

    await insertUserSession({
      sessionId,
      userId: user.id,
      role: user.role,
      deviceId,
      req,
      refreshTokenHash: hashToken(refreshToken)
    });

    res.set('X-Session-Id', sessionId);
    return res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: { 
          id: user.id, 
          username: user.username, 
          phone: user.phone, 
          role: user.role 
        },
        accessToken,
        refreshToken,
        sessionId,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Refresh Token
exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token required'
      });
    }

    // Verify refresh token
    const decoded = verifyRefreshToken(refreshToken);
    if (!decoded || !decoded.sessionId) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_INVALID',
        message: 'Invalid refresh token or session'
      });
    }

    // Check active server-side session + refresh token store
    const [sessionRows] = await db.promise().query(
      `SELECT * FROM user_sessions
       WHERE session_id = ? AND user_id = ? AND is_revoked = 0 AND expires_at > NOW()
       LIMIT 1`,
      [decoded.sessionId, decoded.userId]
    );

    if (!sessionRows || sessionRows.length === 0) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_INVALID',
        message: 'Session expired or revoked'
      });
    }

    const activeSession = sessionRows[0];
    if (!tokenHashesMatch(activeSession.refresh_token_hash, hashToken(refreshToken))) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_INVALID',
        message: 'Refresh token does not match active session'
      });
    }

    // Check if refresh token exists in database
    const checkTokenSql = 'SELECT * FROM refresh_tokens WHERE token_hash = ? AND user_id = ? AND expires_at > NOW()';
    const [results] = await db.promise().query(checkTokenSql, [hashToken(refreshToken), decoded.userId]);

    if (!results || results.length === 0) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_INVALID',
        message: 'Invalid or expired refresh token'
      });
    }

    // Get authoritative user details
    const getUserSql = 'SELECT * FROM users WHERE id = ? AND deleted_at IS NULL';
    const [userResults] = await db.promise().query(getUserSql, [decoded.userId]);

    if (!userResults || userResults.length === 0) {
      return res.status(401).json({
        success: false,
        code: 'SESSION_INVALID',
        message: 'User not found'
      });
    }

    const user = userResults[0];

    if (user.is_active === 0) {
      await db.promise().query(
        `UPDATE user_sessions SET is_revoked = 1, revoked_reason = 'ACCOUNT_BLOCKED' WHERE session_id = ?`,
        [decoded.sessionId]
      );
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_INACTIVE',
        message: 'Your account has been blocked by an administrator. Please contact the admin.'
      });
    }

    if (String(activeSession.role || '').toLowerCase() !== String(user.role || '').toLowerCase()) {
      await db.promise().query(
        `UPDATE user_sessions SET is_revoked = 1, revoked_reason = 'ROLE_MISMATCH' WHERE session_id = ?`,
        [decoded.sessionId]
      );
      return res.status(403).json({
        success: false,
        code: 'SESSION_ROLE_MISMATCH',
        message: 'Session role mismatch. Please log in again.'
      });
    }

    await db.promise().query(
      'UPDATE user_sessions SET last_activity_at = NOW() WHERE session_id = ?',
      [decoded.sessionId]
    );

    // Generate new access token bound to the same validated sessionId
    const tokenPayload = {
      userId: user.id,
      username: user.name,
      phone: user.phone,
      email: user.mail,
      role: user.role,
      sessionId: decoded.sessionId
    };

    const accessToken = generateToken(tokenPayload);

    res.set('X-Session-Id', decoded.sessionId);
    res.json({
      success: true,
      data: {
        accessToken: accessToken,
        sessionId: decoded.sessionId,
        user: {
          id: user.id,
          username: user.name,
          phone: user.phone,
          role: user.role
        }
      }
    });

  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') {
      return res.status(500).json({
        success: false,
        message: 'Refresh token store not configured'
      });
    }
    console.error('Refresh Token Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// Logout
exports.logout = async (req, res) => {
  try {
    const { refreshToken, sessionId: bodySessionId } = req.body || {};

    let sessionIdToRevoke = bodySessionId ? String(bodySessionId).trim() : null;
    const authHeader = req.headers.authorization;
    const bearerMatch = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(\S+)$/i) : null;
    if (bearerMatch && bearerMatch[1] && JWT_SECRET) {
      try {
        const decoded = jwt.verify(bearerMatch[1], JWT_SECRET, { algorithms: ['HS256'] });
        if (decoded?.sessionId) sessionIdToRevoke = decoded.sessionId;
      } catch (_) {}
    }

    if (sessionIdToRevoke) {
      await db.promise().query(
        `UPDATE user_sessions SET is_revoked = 1, revoked_reason = 'USER_LOGOUT' WHERE session_id = ?`,
        [sessionIdToRevoke]
      ).catch(() => {});
    }

    if (refreshToken) {
      await db.promise().query(
        `UPDATE user_sessions SET is_revoked = 1, revoked_reason = 'USER_LOGOUT' WHERE refresh_token_hash = ?`,
        [hashToken(refreshToken)]
      ).catch(() => {});
      await db.promise().query('DELETE FROM refresh_tokens WHERE token_hash = ?', [hashToken(refreshToken)]);
    }

    res.json({
      success: true,
      message: 'Logged out successfully'
    });

  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// Verify active session & authoritative role
exports.verifySession = async (req, res) => {
  return res.json({
    success: true,
    data: {
      authenticated: true,
      sessionId: req.user.sessionId,
      user: {
        id: req.user.id,
        username: req.user.username,
        phone: req.user.phone,
        role: req.user.role,
      }
    }
  });
};

// Get User Profile
exports.getProfile = async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const getUserSql = `
      SELECT
        u.id,
        u.name,
        u.nick_name,
        u.mail,
        u.phone,
        u.role,
        u.is_active,
        u.last_login,
        u.created_at,
        u.updated_at,
        p.name AS profile_name,
        p.email AS profile_email,
        DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth,
        p.street_address,
        p.city,
        p.state,
        p.user_image
      FROM users u
      LEFT JOIN user_profiles p ON p.user_id = u.id AND p.deleted_at IS NULL
      WHERE u.id = ? AND u.deleted_at IS NULL
      LIMIT 1
    `;

    const [results] = await db.promise().query(getUserSql, [userId]);

    if (!results || results.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    const user = results[0];

    return res.json({
      success: true,
      data: {
        sessionId: req.user?.sessionId || null,
        user: {
          id: user.id,
          name: user.name,
          username: user.profile_name || user.nick_name || user.name,
          nickName: user.nick_name,
          email: user.profile_email || user.mail,
          phone: user.phone,
          role: user.role,
          isActive: Boolean(user.is_active),
          createdAt: user.created_at,
          updatedAt: user.updated_at,
          lastLogin: user.last_login
        },
        profile: {
          name: user.profile_name || user.name,
          email: user.profile_email || user.mail,
          dateOfBirth: user.date_of_birth,
          streetAddress: user.street_address,
          city: user.city,
          state: user.state,
          userImage: user.user_image
        }
      }
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// Update User Profile
exports.updateProfile = async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const {
      name,
      email,
      dateOfBirth,
      streetAddress,
      city,
      state,
      userImage,
    } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const userUpdates = [];
    const userValues = [];

    const profileUpdates = [];
    const profileValues = [];

    if (typeof name === 'string') {
      const trimmedName = name.trim();
      if (!trimmedName) {
        return res.status(400).json({
          success: false,
          message: 'Name cannot be empty'
        });
      }
      userUpdates.push('name = ?');
      userValues.push(trimmedName);
      profileUpdates.push('name = ?');
      profileValues.push(trimmedName);
    }

    if (typeof email === 'string') {
      const trimmedEmail = email.trim();
      if (trimmedEmail && !/^\S+@\S+\.\S+$/.test(trimmedEmail)) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid email address'
        });
      }
      userUpdates.push('mail = ?');
      userValues.push(trimmedEmail || null);
      profileUpdates.push('email = ?');
      profileValues.push(trimmedEmail || null);
    }

    if (typeof dateOfBirth === 'string') {
      const trimmedDate = dateOfBirth.trim();
      if (trimmedDate) {
        const cleanDate = trimmedDate.split('T')[0];
        const normalizedDate = cleanDate.includes('/')
          ? (() => {
              const parts = cleanDate.split('/');
              if (parts.length === 3) {
                const [day, month, year] = parts;
                return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              }
              return cleanDate;
            })()
          : cleanDate;
        profileUpdates.push('date_of_birth = ?');
        profileValues.push(normalizedDate);
      } else {
        profileUpdates.push('date_of_birth = ?');
        profileValues.push(null);
      }
    }

    if (typeof streetAddress === 'string') {
      profileUpdates.push('street_address = ?');
      profileValues.push(streetAddress.trim() || null);
    }

    if (typeof city === 'string') {
      profileUpdates.push('city = ?');
      profileValues.push(city.trim() || null);
    }

    if (typeof state === 'string') {
      profileUpdates.push('state = ?');
      profileValues.push(state.trim() || null);
    }

    if (typeof userImage === 'string') {
      const trimmedImage = userImage.trim();
      let imagePathToSave = null;
      if (trimmedImage) {
        if (trimmedImage.startsWith('data:image/') || trimmedImage.length > 500) {
          try {
            // Upload to Cloudinary for high-speed CDN delivery and auto-optimization
            const cloudRes = await cloudinaryService.uploadProfileImage(trimmedImage, userId);
            if (cloudRes.success && cloudRes.url) {
              imagePathToSave = cloudRes.url;
            } else {
              // Local fallback if Cloudinary upload fails
              const matches = trimmedImage.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
              if (matches && matches.length === 3) {
                const extension = matches[1] === 'jpeg' ? 'jpg' : matches[1];
                const base64Data = matches[2];
                const buffer = Buffer.from(base64Data, 'base64');
                const fileName = `user_${userId}_${Date.now()}.${extension}`;
                const uploadDir = path.join(__dirname, '../../../uploads/profiles');
                
                if (!fs.existsSync(uploadDir)) {
                  fs.mkdirSync(uploadDir, { recursive: true });
                }
                
                const filePath = path.join(uploadDir, fileName);
                fs.writeFileSync(filePath, buffer);
                imagePathToSave = `/uploads/profiles/${fileName}`;
              }
            }

            // Attempt to delete old local image file if it was locally stored
            try {
              const [oldProfile] = await db.promise().query(
                'SELECT user_image FROM user_profiles WHERE user_id = ? AND deleted_at IS NULL LIMIT 1',
                [userId]
              );
              if (oldProfile.length > 0 && oldProfile[0].user_image && oldProfile[0].user_image.startsWith('/uploads/')) {
                const oldImagePath = path.join(__dirname, '../../..', oldProfile[0].user_image);
                if (fs.existsSync(oldImagePath)) {
                  fs.unlinkSync(oldImagePath);
                }
              }
            } catch (delErr) {
              console.error('Failed to clean up old image:', delErr);
            }
          } catch (e) {
            console.error('Failed to parse or save image:', e);
          }
        } else {
          imagePathToSave = trimmedImage;
        }
      }
      
      profileUpdates.push('user_image = ?');
      profileValues.push(imagePathToSave);
    }

    if (userUpdates.length === 0 && profileUpdates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No profile fields provided'
      });
    }

    if (userUpdates.length > 0) {
      userUpdates.push('updated_by = ?');
      userUpdates.push('version = version + 1');
      userValues.push(Number(userId));
      userValues.push(userId);

      const [result] = await db.promise().query(
        `
          UPDATE users
          SET ${userUpdates.join(', ')}
          WHERE id = ? AND deleted_at IS NULL
        `,
        userValues
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }
    }

    if (profileUpdates.length > 0) {
      const [profileRows] = await db.promise().query(
        'SELECT id FROM user_profiles WHERE user_id = ? AND deleted_at IS NULL LIMIT 1',
        [userId]
      );

      if (profileRows.length > 0) {
        profileUpdates.push('updated_by = ?');
        profileUpdates.push('version = version + 1');
        profileValues.push(Number(userId));

        await db.promise().query(
          `
            UPDATE user_profiles
            SET ${profileUpdates.join(', ')}
            WHERE user_id = ? AND deleted_at IS NULL
          `,
          [...profileValues, userId]
        );
      } else {
        const columns = ['user_id', ...profileUpdates.map(item => item.split(' = ')[0]), 'created_by', 'updated_by'];
        const placeholders = columns.map(() => '?').join(', ');
        const insertValues = [
          userId,
          ...profileValues,
          Number(userId),
          Number(userId),
        ];

        await db.promise().query(
          `INSERT INTO user_profiles (${columns.join(', ')}) VALUES (${placeholders})`,
          insertValues
        );
      }
    }

    const [rows] = await db.promise().query(
      `
        SELECT
          u.id,
          u.name,
          u.nick_name,
          u.mail,
          u.phone,
          u.role,
          u.is_active,
          u.last_login,
          u.created_at,
          u.updated_at,
          p.name AS profile_name,
          p.email AS profile_email,
          DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS date_of_birth,
          p.street_address,
          p.city,
          p.state,
          p.user_image
        FROM users u
        LEFT JOIN user_profiles p ON p.user_id = u.id AND p.deleted_at IS NULL
        WHERE u.id = ? AND u.deleted_at IS NULL
        LIMIT 1
      `,
      [userId]
    );

    const user = rows[0];

    return res.json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        user: {
          id: user.id,
          name: user.name,
          username: user.profile_name || user.nick_name || user.name,
          nickName: user.nick_name,
          email: user.profile_email || user.mail,
          phone: user.phone,
          role: user.role,
          isActive: Boolean(user.is_active),
          createdAt: user.created_at,
          updatedAt: user.updated_at,
          lastLogin: user.last_login
        },
        profile: {
          name: user.profile_name || user.name,
          email: user.profile_email || user.mail,
          dateOfBirth: user.date_of_birth,
          streetAddress: user.street_address,
          city: user.city,
          state: user.state,
          userImage: user.user_image
        }
      }
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// Get Nominee Details
exports.getNomineeDetails = async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const [rows] = await db.promise().query(
      `
        SELECT
          nominee_name,
          nominee_phone,
          relationship
        FROM user_nominees
        WHERE user_id = ? AND deleted_at IS NULL
        LIMIT 1
      `,
      [userId]
    );

    const nominee = rows[0] || null;

    return res.json({
      success: true,
      data: {
        nominee: nominee
          ? {
              nomineeName: nominee.nominee_name,
              nomineePhone: nominee.nominee_phone,
              relationship: nominee.relationship,
            }
          : null
      }
    });
  } catch (error) {
    console.error('Get nominee details error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

// Upsert Nominee Details
exports.upsertNomineeDetails = async (req, res) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const { nomineeName, nomineePhone, relationship } = req.body;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const trimmedName = typeof nomineeName === 'string' ? nomineeName.trim() : '';
    const trimmedPhone = typeof nomineePhone === 'string' ? nomineePhone.trim() : '';
    const trimmedRelationship = typeof relationship === 'string' ? relationship.trim() : '';

    if (!trimmedName) {
      return res.status(400).json({
        success: false,
        message: 'Nominee name is required'
      });
    }

    if (!trimmedPhone) {
      return res.status(400).json({
        success: false,
        message: 'Nominee phone is required'
      });
    }

    if (!/^\d{10,15}$/.test(trimmedPhone)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid nominee phone number'
      });
    }

    if (!trimmedRelationship) {
      return res.status(400).json({
        success: false,
        message: 'Relationship is required'
      });
    }

    await db.promise().query(
      `
        INSERT INTO user_nominees (
          user_id,
          nominee_name,
          nominee_phone,
          relationship,
          created_by,
          updated_by,
          deleted_at,
          version
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, 1)
        ON DUPLICATE KEY UPDATE
          nominee_name = VALUES(nominee_name),
          nominee_phone = VALUES(nominee_phone),
          relationship = VALUES(relationship),
          updated_by = VALUES(updated_by),
          deleted_at = NULL,
          version = version + 1
      `,
      [
        userId,
        trimmedName,
        trimmedPhone,
        trimmedRelationship,
        Number(userId),
        Number(userId),
      ]
    );

    const [rows] = await db.promise().query(
      `
        SELECT
          nominee_name,
          nominee_phone,
          relationship
        FROM user_nominees
        WHERE user_id = ? AND deleted_at IS NULL
        LIMIT 1
      `,
      [userId]
    );

    const nominee = rows[0] || null;

    return res.json({
      success: true,
      message: 'Nominee details saved successfully',
      data: {
        nominee: nominee
          ? {
              nomineeName: nominee.nominee_name,
              nomineePhone: nominee.nominee_phone,
              relationship: nominee.relationship,
            }
          : null
      }
    });
  } catch (error) {
    console.error('Upsert nominee details error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};
