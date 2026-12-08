const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

const AVATAR_PALETTE = [
  '#6366f1',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
];

function sanitizeUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    avatar_color: u.avatar_color,
    default_currency: u.default_currency,
    payment_qr_data: u.payment_qr_data || null,
    payment_handle: u.payment_handle || '',
    payment_note: u.payment_note || '',
    created_at: u.created_at,
  };
}

function validateQrData(qrData) {
  if (qrData === null || qrData === undefined || qrData === '') return null;
  if (typeof qrData !== 'string') {
    throw new Error('QR code must be an image data URL');
  }
  if (!qrData.startsWith('data:image/')) {
    throw new Error('Invalid image format for QR code');
  }
  if (qrData.length > 2_500_000) {
    throw new Error('QR code image is too large (max ~1.8 MB)');
  }
  return qrData;
}

router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const defaultCurrency = String(req.body.defaultCurrency || 'INR').trim().toUpperCase().slice(0, 10) || 'INR';

    if (name.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters' });
    }
    if (!email.includes('@') || !email.includes('.')) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const avatarColor = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];

    const { rows } = await db.query(
      `INSERT INTO users (name, email, password_hash, avatar_color, default_currency)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, email, avatar_color, default_currency, payment_qr_data, payment_handle, payment_note, created_at`,
      [name, email, passwordHash, avatarColor, defaultCurrency]
    );

    const user = sanitizeUser(rows[0]);
    const token = signToken(user);
    return res.status(201).json({ token, user });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const userRow = rows[0];
    const valid = await bcrypt.compare(password, userRow.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = sanitizeUser(userRow);
    const token = signToken(user);
    return res.json({ token, user });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, async (req, res) => {
  return res.json({ user: sanitizeUser(req.user) });
});

router.put('/profile', requireAuth, async (req, res, next) => {
  try {
    const name = req.body.name !== undefined ? String(req.body.name).trim() : req.user.name;
    const avatarColor =
      req.body.avatarColor !== undefined ? String(req.body.avatarColor).trim() : req.user.avatar_color;
    const defaultCurrency =
      req.body.defaultCurrency !== undefined
        ? String(req.body.defaultCurrency).trim().toUpperCase().slice(0, 10)
        : req.user.default_currency;
    const paymentHandle =
      req.body.paymentHandle !== undefined
        ? String(req.body.paymentHandle).trim().slice(0, 255)
        : req.user.payment_handle;
    const paymentNote =
      req.body.paymentNote !== undefined
        ? String(req.body.paymentNote).trim().slice(0, 255)
        : req.user.payment_note;

    let paymentQrData = req.user.payment_qr_data;
    if (req.body.paymentQrData !== undefined) {
      paymentQrData = validateQrData(req.body.paymentQrData);
    }

    if (name.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters' });
    }

    const { rows } = await db.query(
      `UPDATE users
       SET name = $1,
           avatar_color = $2,
           default_currency = $3,
           payment_qr_data = $4,
           payment_handle = $5,
           payment_note = $6
       WHERE id = $7
       RETURNING id, name, email, avatar_color, default_currency, payment_qr_data, payment_handle, payment_note, created_at`,
      [name, avatarColor, defaultCurrency, paymentQrData, paymentHandle, paymentNote, req.user.id]
    );

    return res.json({ user: sanitizeUser(rows[0]) });
  } catch (err) {
    if (err.message && (err.message.includes('QR') || err.message.includes('image'))) {
      return res.status(400).json({ error: err.message });
    }
    return next(err);
  }
});

router.put('/password', requireAuth, async (req, res, next) => {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    const valid = await bcrypt.compare(currentPassword, rows[0].password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, req.user.id]);
    return res.json({ message: 'Password updated successfully' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
