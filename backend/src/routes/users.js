const express = require('express');
const db = require('../db');
const { requireAuth, hashPin } = require('../auth');

const router = express.Router();

router.use(requireAuth);

router.get('/', (_req, res) => {
  const users = db
    .prepare('SELECT id, name, rotation_idx FROM users ORDER BY rotation_idx')
    .all();
  // Active vacation flag per user
  const today = new Date().toISOString().slice(0, 10);
  const enriched = users.map((u) => {
    const vac = db
      .prepare('SELECT 1 AS x FROM vacations WHERE user_id = ? AND start <= ? AND end >= ?')
      .get(u.id, today, today);
    return { ...u, on_vacation: !!vac };
  });
  res.json({ users: enriched });
});

router.patch('/me/push-token', (req, res) => {
  const { token } = req.body || {};
  db.prepare('UPDATE users SET push_token = ? WHERE id = ?').run(token || null, req.user.id);
  res.json({ ok: true });
});

router.patch('/me/pin', (req, res) => {
  const { newPin } = req.body || {};
  try {
    const hash = hashPin(newPin);
    db.prepare('UPDATE users SET pin_hash = ? WHERE id = ?').run(hash, req.user.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/me/vacations', (req, res) => {
  const { start, end } = req.body || {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return res.status(400).json({ error: 'invalid_dates' });
  }
  if (end < start) return res.status(400).json({ error: 'end_before_start' });
  const r = db
    .prepare('INSERT INTO vacations (user_id, start, end) VALUES (?, ?, ?)')
    .run(req.user.id, start, end);
  res.json({ id: r.lastInsertRowid, start, end });
});

router.delete('/me/vacations/:id', (req, res) => {
  db.prepare('DELETE FROM vacations WHERE id = ? AND user_id = ?').run(
    req.params.id,
    req.user.id
  );
  res.json({ ok: true });
});

router.get('/me/notifications', (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, title, body, data, read, created_at
       FROM notifications WHERE user_id = ?
       ORDER BY created_at DESC LIMIT 100`
    )
    .all(req.user.id);
  res.json({
    notifications: rows.map((r) => ({
      ...r,
      data: r.data ? JSON.parse(r.data) : null,
      read: !!r.read,
    })),
  });
});

router.post('/me/notifications/read', (req, res) => {
  db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

module.exports = router;
