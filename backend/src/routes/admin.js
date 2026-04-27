const express = require('express');
const db = require('../db');
const { hashPin } = require('../auth');

const router = express.Router();

const ADMIN_TOKEN = process.env.ADMIN_SETUP_TOKEN || '';

/**
 * One-time setup. Refuses if any users already exist.
 * Body: { token, users: [{ name, pin, rotation_idx }] }  (must be 4)
 */
router.post('/setup', (req, res) => {
  const { token, users } = req.body || {};
  if (!ADMIN_TOKEN || token !== ADMIN_TOKEN) {
    return res.status(403).json({ error: 'invalid_token' });
  }
  const existing = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (existing > 0) {
    return res.status(409).json({ error: 'already_setup' });
  }
  if (!Array.isArray(users) || users.length !== 4) {
    return res.status(400).json({ error: 'need_exactly_4_users' });
  }

  const insert = db.prepare(
    'INSERT INTO users (name, pin_hash, rotation_idx) VALUES (?, ?, ?)'
  );
  try {
    const tx = db.transaction(() => {
      users.forEach((u, i) => {
        if (!u.name || !u.pin) throw new Error('each user needs name and pin');
        const idx = typeof u.rotation_idx === 'number' ? u.rotation_idx : i;
        insert.run(u.name.trim(), hashPin(u.pin), idx);
      });
    });
    tx();
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/status', (_req, res) => {
  const c = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  res.json({ initialised: c > 0, userCount: c });
});

/**
 * Admin: change any user's PIN.
 * Body: { token, newPin }
 */
router.patch('/users/:id/pin', (req, res) => {
  const { token, newPin } = req.body || {};
  if (!ADMIN_TOKEN || token !== ADMIN_TOKEN) {
    return res.status(403).json({ error: 'invalid_token' });
  }
  const user = db.prepare('SELECT id, name FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'user_not_found' });
  try {
    const hash = hashPin(newPin);
    db.prepare('UPDATE users SET pin_hash = ? WHERE id = ?').run(hash, user.id);
    res.json({ ok: true, user: { id: user.id, name: user.name } });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * Admin: list all users (id + name) — used by the admin panel in the app.
 * Requires admin token in Authorization header: "Bearer <token>"
 */
router.get('/users', (req, res) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!ADMIN_TOKEN || token !== ADMIN_TOKEN) {
    return res.status(403).json({ error: 'invalid_token' });
  }
  const users = db
    .prepare('SELECT id, name, rotation_idx FROM users ORDER BY rotation_idx')
    .all();
  res.json({ users });
});

module.exports = router;
