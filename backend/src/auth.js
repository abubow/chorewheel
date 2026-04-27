const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('./db');

const SECRET = process.env.JWT_SECRET || 'dev-only-insecure-secret';

function signToken(user) {
  return jwt.sign(
    { sub: user.id, name: user.name },
    SECRET,
    { expiresIn: '180d' }
  );
}

function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'missing_token' });
  const payload = verifyToken(token);
  if (!payload) return res.status(401).json({ error: 'invalid_token' });
  const user = db.prepare('SELECT id, name, rotation_idx FROM users WHERE id = ?').get(payload.sub);
  if (!user) return res.status(401).json({ error: 'unknown_user' });
  req.user = user;
  next();
}

function hashPin(pin) {
  if (!/^\d{4}$/.test(String(pin))) {
    throw new Error('PIN must be 4 digits');
  }
  return bcrypt.hashSync(String(pin), 10);
}

function checkPin(pin, hash) {
  return bcrypt.compareSync(String(pin), hash);
}

module.exports = { signToken, verifyToken, requireAuth, hashPin, checkPin };
