const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const emailService = require('../services/emailService');
require('dotenv').config();

const getTokenExpiry = () => {
  const configuredExpiry = process.env.JWT_EXPIRES_IN && process.env.JWT_EXPIRES_IN.trim();
  if (!configuredExpiry) return '7d';

  const match = /^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w|y)?$/i.exec(configuredExpiry);
  if (!match) return configuredExpiry;

  const secondsPerUnit = { ms: 0.001, s: 1, m: 60, h: 3600, d: 86400, w: 604800, y: 31536000 };
  const unit = (match[2] || 's').toLowerCase();

  // There is no refresh-token flow, so short values must not expire during normal use.
  return Number(match[1]) * secondsPerUnit[unit] < 86400 ? '1d' : configuredExpiry;
};

// Helper: generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, is_admin: user.is_admin || false },
    process.env.JWT_SECRET,
    { expiresIn: getTokenExpiry() }
  );
};

// ─────────────────────────────────────────
// POST /api/auth/signup
// ─────────────────────────────────────────
exports.signup = async (req, res, next) => {
  const { full_name, email, password, role } = req.body;

  if (!full_name || !email || !password || !role) {
    return res.status(400).json({ error: 'All fields are required.' });
  }

  if (!['freelancer', 'client'].includes(role)) {
    return res.status(400).json({ error: 'Role must be freelancer or client.' });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }

  try {
    // Check if email already exists
    const existing = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email.toLowerCase()]
    );
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'An account with that email already exists.' });
    }

    // Hash password
    const password_hash = await bcrypt.hash(password, 12);

    // Create user
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, role, created_at`,
      [full_name, email.toLowerCase(), password_hash, role]
    );

    const user = result.rows[0];

    // Auto-create freelancer profile
    if (role === 'freelancer') {
      await pool.query(
        'INSERT INTO freelancer_profiles (user_id) VALUES ($1)',
        [user.id]
      );
    }

    const token = generateToken(user);

    // Send welcome email (non-blocking)
    emailService.sendWelcomeEmail(user).catch(console.error);

    res.status(201).json({
      message: 'Account created successfully!',
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        created_at: user.created_at
      }
    });

  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────
exports.login = async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  try {
    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = result.rows[0];

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = generateToken(user);

    res.json({
      message: 'Logged in successfully!',
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role,
        avatar_url: user.avatar_url
      }
    });

  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// GET /api/auth/me  (protected)
// ─────────────────────────────────────────
exports.getMe = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.role, u.avatar_url,
              u.is_verified, u.created_at,
              fp.bio, fp.hourly_rate, fp.skills, fp.country,
              fp.city, fp.availability, fp.rating, fp.total_reviews,
              fp.total_earned, fp.portfolio_url
       FROM users u
       LEFT JOIN freelancer_profiles fp ON u.id = fp.user_id
       WHERE u.id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// PUT /api/auth/update-password  (protected)
// ─────────────────────────────────────────
exports.updatePassword = async (req, res, next) => {
  const { current_password, new_password } = req.body;

  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'Both current and new password required.' });
  }

  if (new_password.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  try {
    const result = await pool.query(
      'SELECT password_hash FROM users WHERE id = $1',
      [req.user.id]
    );

    const isMatch = await bcrypt.compare(current_password, result.rows[0].password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const new_hash = await bcrypt.hash(new_password, 12);
    await pool.query(
      'UPDATE users SET password_hash = $1 WHERE id = $2',
      [new_hash, req.user.id]
    );

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
};
