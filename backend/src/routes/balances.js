const express = require('express');
const db = require('../db');
const { requireAuth } = require('../auth');
const { notify } = require('../push');

const router = express.Router();
router.use(requireAuth);

/**
 * Net debt graph between every pair of users.
 * Sums share_cents from bought items (debtor → buyer) and subtracts settlements.
 * Returns a list of debts: { from, to, amount_cents } with amount_cents > 0.
 */
function computeBalances() {
  const users = db.prepare('SELECT id, name FROM users').all();
  const pairs = new Map(); // key "from-to" → cents (from owes to)

  const key = (from, to) => `${from}-${to}`;
  const add = (from, to, cents) => {
    if (from === to || cents === 0) return;
    pairs.set(key(from, to), (pairs.get(key(from, to)) || 0) + cents);
  };

  // Each unsettled split: debtor (split.user_id) owes buyer (item.claimed_by)
  const splits = db
    .prepare(
      `SELECT s.user_id AS debtor, i.claimed_by AS buyer, s.share_cents
       FROM shopping_splits s JOIN shopping_items i ON i.id = s.item_id
       WHERE s.paid = 0 AND i.status = 'bought' AND i.claimed_by IS NOT NULL`
    )
    .all();
  for (const r of splits) add(r.debtor, r.buyer, r.share_cents);

  // Settlements decrement what `from_user` owes `to_user`.
  const settles = db
    .prepare('SELECT from_user, to_user, amount_cents FROM settlements')
    .all();
  for (const s of settles) add(s.from_user, s.to_user, -s.amount_cents);

  // Net A→B and B→A
  const seen = new Set();
  const debts = [];
  for (const u of users) {
    for (const v of users) {
      if (u.id === v.id) continue;
      if (seen.has(key(v.id, u.id))) continue;
      seen.add(key(u.id, v.id));
      const aOwes = pairs.get(key(u.id, v.id)) || 0;
      const bOwes = pairs.get(key(v.id, u.id)) || 0;
      const net = aOwes - bOwes;
      if (net > 0) debts.push({ from: u.id, to: v.id, amount_cents: net });
      else if (net < 0) debts.push({ from: v.id, to: u.id, amount_cents: -net });
    }
  }
  return { users, debts };
}

router.get('/', (req, res) => {
  const { users, debts } = computeBalances();
  // Per-user summary for the requesting user
  const me = req.user.id;
  const owedToMe = debts.filter((d) => d.to === me);
  const iOwe = debts.filter((d) => d.from === me);
  const totalOwedToMe = owedToMe.reduce((s, d) => s + d.amount_cents, 0);
  const totalIOwe = iOwe.reduce((s, d) => s + d.amount_cents, 0);
  res.json({
    users,
    debts,
    me: { totalOwedToMe, totalIOwe, net: totalOwedToMe - totalIOwe },
  });
});

/**
 * Mark a debt as settled. Called by the *creditor* (the person owed money).
 * Body: { fromUserId, amount_cents }
 */
router.post('/settle', (req, res) => {
  const { fromUserId, amount_cents, note } = req.body || {};
  const cents = Number(amount_cents);
  if (!fromUserId || !Number.isFinite(cents) || cents <= 0) {
    return res.status(400).json({ error: 'bad_request' });
  }

  // Mark the oldest unpaid splits owed to me by this user, up to `cents`.
  const splits = db
    .prepare(
      `SELECT s.item_id, s.user_id, s.share_cents
       FROM shopping_splits s JOIN shopping_items i ON i.id = s.item_id
       WHERE s.paid = 0 AND s.user_id = ? AND i.claimed_by = ?
       ORDER BY i.bought_at ASC`
    )
    .all(fromUserId, req.user.id);

  let remaining = cents;
  const tx = db.transaction(() => {
    for (const s of splits) {
      if (remaining <= 0) break;
      if (s.share_cents <= remaining) {
        db.prepare(
          `UPDATE shopping_splits SET paid = 1, paid_at = datetime('now')
           WHERE item_id = ? AND user_id = ?`
        ).run(s.item_id, s.user_id);
        remaining -= s.share_cents;
      } else {
        // Partial settlement: leave the split open, log via settlement record
        break;
      }
    }
    db.prepare(
      `INSERT INTO settlements (from_user, to_user, amount_cents, note) VALUES (?, ?, ?, ?)`
    ).run(fromUserId, req.user.id, cents, note || null);
  });
  tx();

  notify([fromUserId], {
    title: '💸 Settled',
    body: `${req.user.name} marked your €${(cents / 100).toFixed(2)} debt as paid.`,
    data: { type: 'settlement', amount_cents: cents },
  }).catch(() => {});

  res.json({ ok: true });
});

module.exports = router;
