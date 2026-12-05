const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const emailService = require('../services/emailService');
require('dotenv').config();

// POST /api/auth/forgot-password
exports.requestReset = async (req, res, next) => {
  const { email } = req.body;
  try {
    if (!emailService.isPasswordResetConfigured()) {
      return res.status(503).json({ error: 'Password reset email is temporarily unavailable.' });
    }

    const result = await pool.query('SELECT id, full_name, email FROM users WHERE email = $1', [email.toLowerCase()]);
    
    // Always respond success — never reveal if email exists (security)
    const responseMessage = 'If that email exists, a reset link will be sent.';
    if (result.rows.length === 0) {
      return res.json({ message: responseMessage });
    }

    const user = result.rows[0];

    // Invalidate any existing tokens for this user
    await pool.query('UPDATE password_reset_tokens SET used = true WHERE user_id = $1', [user.id]);

    // Generate secure token
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await pool.query(
      'INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [user.id, token, expiresAt]
    );

    // Send reset email
    await emailService.sendPasswordResetEmail(user, token);

    res.json({ message: responseMessage });

  } catch (err) {
    if (err.code === 'EMAIL_DELIVERY_FAILED') {
      return res.json({ message: 'If that email exists, a reset link will be sent.' });
    }
    next(err);
  }
};

// POST /api/auth/reset-password
exports.resetPassword = async (req, res, next) => {
  const { token, password } = req.body;
  try {
    // Find valid, unexpired token
    const result = await pool.query(
      `SELECT prt.*, u.email FROM password_reset_tokens prt
       JOIN users u ON prt.user_id = u.id
       WHERE prt.token = $1 AND prt.used = false AND prt.expires_at > NOW()`,
      [token]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'This reset link is invalid or has expired. Please request a new one.' });
    }

    const { user_id, id: tokenId } = result.rows[0];

    // Hash new password
    const password_hash = await bcrypt.hash(password, 12);

    // Update password
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [password_hash, user_id]);

    // Mark token as used
    await pool.query('UPDATE password_reset_tokens SET used = true WHERE id = $1', [tokenId]);

    res.json({ message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/verify-reset-token/:token
exports.verifyToken = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id FROM password_reset_tokens
       WHERE token = $1 AND used = false AND expires_at > NOW()`,
      [req.params.token]
    );
    if (result.rows.length === 0) {
      return res.status(400).json({ valid: false, error: 'Invalid or expired reset link.' });
    }
    res.json({ valid: true });
  } catch (err) {
    next(err);
  }
};
