const express = require('express');
const db = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

/**
 * Cast a vote on a missed assignment.
 * Body: { weekId, offenderId, choice: 'excuse' | 'penalise' }
 */
router.post('/', (req, res) => {
  const { weekId, offenderId, choice } = req.body || {};
  if (!weekId || !offenderId || !['excuse', 'penalise'].includes(choice)) {
    return res.status(400).json({ error: 'bad_request' });
  }
  if (offenderId === req.user.id) {
    return res.status(400).json({ error: 'cannot_vote_on_self' });
  }
  const week = db.prepare('SELECT closed FROM weeks WHERE id = ?').get(weekId);
  if (!week) return res.status(404).json({ error: 'unknown_week' });
  if (week.closed) return res.status(400).json({ error: 'voting_closed' });

  const hasMissed = db
    .prepare(
      `SELECT 1 AS x FROM assignments WHERE week_id = ? AND user_id = ? AND status = 'missed'`
    )
    .get(weekId, offenderId);
  if (!hasMissed) return res.status(400).json({ error: 'no_missed_task' });

  db.prepare(
    `INSERT INTO votes (week_id, offender_id, voter_id, choice)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(week_id, offender_id, voter_id) DO UPDATE SET choice = excluded.choice`
  ).run(weekId, offenderId, req.user.id, choice);

  res.json({ ok: true });
});

router.get('/active', (_req, res) => {
  const week = db
    .prepare(`SELECT * FROM weeks WHERE closed = 0 ORDER BY start_date DESC LIMIT 1`)
    .get();
  if (!week) return res.json({ week: null, offenders: [] });
  const offenders = db
    .prepare(
      `SELECT DISTINCT a.user_id, u.name
       FROM assignments a JOIN users u ON u.id = a.user_id
       WHERE a.week_id = ? AND a.status = 'missed'`
    )
    .all(week.id);
  // Tasks per offender
  const detailed = offenders.map((o) => {
    const tasks = db
      .prepare(
        `SELECT id, task FROM assignments
         WHERE week_id = ? AND user_id = ? AND status = 'missed'`
      )
      .all(week.id, o.user_id);
    const votes = db
      .prepare(
        `SELECT voter_id, choice FROM votes WHERE week_id = ? AND offender_id = ?`
      )
      .all(week.id, o.user_id);
    return { ...o, tasks, votes };
  });
  res.json({ week, offenders: detailed });
});

module.exports = router;
