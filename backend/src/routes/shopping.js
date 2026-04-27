const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('../db');
const { requireAuth } = require('../auth');
const { notify } = require('../push');

const UPLOAD_DIR = process.env.UPLOAD_DIR || './data/uploads';
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
      cb(null, `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const router = express.Router();
router.use(requireAuth);

function publicUrlFor(filename) {
  const base = process.env.PUBLIC_BASE_URL || '';
  return `${base}/uploads/${filename}`;
}

function itemView(id) {
  const item = db.prepare('SELECT * FROM shopping_items WHERE id = ?').get(id);
  if (!item) return null;
  const splits = db
    .prepare(
      `SELECT s.user_id, u.name AS user_name, s.share_cents, s.paid, s.paid_at
       FROM shopping_splits s JOIN users u ON u.id = s.user_id
       WHERE s.item_id = ?`
    )
    .all(id);
  return { ...item, splits };
}

router.get('/', (_req, res) => {
  const ids = db
    .prepare(
      `SELECT id FROM shopping_items WHERE status != 'archived' ORDER BY
        CASE status WHEN 'open' THEN 0 WHEN 'claimed' THEN 1 ELSE 2 END,
        created_at DESC`
    )
    .all()
    .map((r) => r.id);
  res.json({ items: ids.map(itemView) });
});

router.post('/', async (req, res) => {
  const { name, note } = req.body || {};
  if (!name || !name.trim()) return res.status(400).json({ error: 'name_required' });
  const r = db
    .prepare(
      'INSERT INTO shopping_items (name, note, added_by, status) VALUES (?, ?, ?, ?)'
    )
    .run(name.trim(), note || null, req.user.id, 'open');
  const others = db
    .prepare('SELECT id FROM users WHERE id != ?')
    .all(req.user.id)
    .map((x) => x.id);
  notify(others, {
    title: '🛒 New shopping item',
    body: `${req.user.name} added "${name.trim()}"`,
    data: { type: 'shopping_added', itemId: r.lastInsertRowid },
  }).catch(() => {});
  res.json({ item: itemView(r.lastInsertRowid) });
});

router.post('/:id/claim', (req, res) => {
  const item = db.prepare('SELECT * FROM shopping_items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'not_found' });
  if (item.status !== 'open') return res.status(400).json({ error: 'not_open' });
  db.prepare(
    `UPDATE shopping_items SET status = 'claimed', claimed_by = ? WHERE id = ?`
  ).run(req.user.id, item.id);
  res.json({ item: itemView(item.id) });
});

router.post('/:id/unclaim', (req, res) => {
  const item = db.prepare('SELECT * FROM shopping_items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'not_found' });
  if (item.status !== 'claimed' || item.claimed_by !== req.user.id) {
    return res.status(400).json({ error: 'cannot_unclaim' });
  }
  db.prepare(
    `UPDATE shopping_items SET status = 'open', claimed_by = NULL WHERE id = ?`
  ).run(item.id);
  res.json({ item: itemView(item.id) });
});

router.post('/:id/buy', upload.single('receipt'), async (req, res) => {
  const item = db.prepare('SELECT * FROM shopping_items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'not_found' });
  if (item.status === 'bought') return res.status(400).json({ error: 'already_bought' });

  const cents = Math.round(Number(req.body.cost) * 100);
  if (!Number.isFinite(cents) || cents <= 0) {
    return res.status(400).json({ error: 'invalid_cost' });
  }
  const receiptUrl = req.file ? publicUrlFor(req.file.filename) : null;

  const otherUsers = db
    .prepare('SELECT id FROM users WHERE id != ?')
    .all(req.user.id)
    .map((x) => x.id);
  const splitCount = otherUsers.length;
  if (splitCount === 0) return res.status(500).json({ error: 'no_other_users' });

  // Even split, with remainder cents distributed to first N users
  const base = Math.floor(cents / splitCount);
  const remainder = cents - base * splitCount;
  const shares = otherUsers.map((id, i) => ({
    user_id: id,
    share_cents: base + (i < remainder ? 1 : 0),
  }));

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE shopping_items
       SET status = 'bought', claimed_by = ?, cost_cents = ?, receipt_url = ?,
           bought_at = datetime('now')
       WHERE id = ?`
    ).run(req.user.id, cents, receiptUrl, item.id);
    db.prepare('DELETE FROM shopping_splits WHERE item_id = ?').run(item.id);
    const ins = db.prepare(
      'INSERT INTO shopping_splits (item_id, user_id, share_cents) VALUES (?, ?, ?)'
    );
    for (const s of shares) ins.run(item.id, s.user_id, s.share_cents);
  });
  tx();

  notify(otherUsers, {
    title: '🧾 New expense',
    body: `${req.user.name} bought ${item.name} (€${(cents / 100).toFixed(2)})`,
    data: { type: 'shopping_bought', itemId: item.id },
  }).catch(() => {});

  res.json({ item: itemView(item.id) });
});

router.post('/:id/archive', (req, res) => {
  db.prepare(`UPDATE shopping_items SET status = 'archived' WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
