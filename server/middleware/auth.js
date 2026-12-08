const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email },
    config.jwtSecret,
    { expiresIn: '7d' }
  );
}

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = null;
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    }

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const payload = jwt.verify(token, config.jwtSecret);
    const { rows } = await db.query(
      `SELECT id, name, email, avatar_color, default_currency,
              payment_qr_data, payment_handle, payment_note, created_at
       FROM users WHERE id = $1`,
      [payload.id]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'User account no longer exists' });
    }

    req.user = rows[0];
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

module.exports = {
  signToken,
  requireAuth,
};
