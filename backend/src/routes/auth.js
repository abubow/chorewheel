const express = require('express');
const db = require('../db');
const { signToken, checkPin, requireAuth } = require('../auth');

const router = express.Router();

// Public list of names so the login screen can show profile cards
router.get('/users', (_req, res) => {
  const users = db
    .prepare('SELECT id, name, rotation_idx FROM users ORDER BY rotation_idx')
    .all();
  res.json({ users });
});

router.post('/login', (req, res) => {
  const { userId, pin } = req.body || {};
  if (!userId || !pin) return res.status(400).json({ error: 'missing_fields' });
  const user = db.prepare('SELECT id, name, pin_hash FROM users WHERE id = ?').get(userId);
  if (!user) return res.status(401).json({ error: 'invalid_credentials' });
  if (!checkPin(pin, user.pin_hash)) {
    return res.status(401).json({ error: 'invalid_credentials' });
  }
  const token = signToken(user);
  res.json({ token, user: { id: user.id, name: user.name } });
});

router.get('/me', requireAuth, (req, res) => {
  const u = db
    .prepare('SELECT id, name, rotation_idx, push_token FROM users WHERE id = ?')
    .get(req.user.id);
  const vacations = db
    .prepare('SELECT id, start, end FROM vacations WHERE user_id = ? ORDER BY start')
    .all(req.user.id);
  res.json({ user: u, vacations });
});

module.exports = router;
