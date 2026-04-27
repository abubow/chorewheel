const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('../db');
const { requireAuth } = require('../auth');
const { currentWeekId } = require('../weeks');
const { assignWeek } = require('../assignment');
const { notify } = require('../push');

const UPLOAD_DIR = process.env.UPLOAD_DIR || './data/uploads';
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.jpg').toLowerCase() || '.jpg';
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    cb(null, name);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\//.test(file.mimetype)) return cb(new Error('not_an_image'));
    cb(null, true);
  },
});

const router = express.Router();
router.use(requireAuth);

function publicUrlFor(filename) {
  const base = process.env.PUBLIC_BASE_URL || '';
  return `${base}/uploads/${filename}`;
}

function weekResponse(weekId) {
  const week = db.prepare('SELECT * FROM weeks WHERE id = ?').get(weekId);
  if (!week) return null;
  const assignments = db
    .prepare(
      `SELECT a.id, a.user_id, u.name AS user_name, a.task, a.status,
              a.photo_url, a.is_penalty_task, a.completed_at
       FROM assignments a JOIN users u ON u.id = a.user_id
       WHERE a.week_id = ?
       ORDER BY u.rotation_idx, a.task`
    )
    .all(weekId);
  const votes = db
    .prepare(
      `SELECT offender_id, voter_id, choice FROM votes WHERE week_id = ?`
    )
    .all(weekId);
  return { ...week, assignments, votes };
}

// Current cycle (or auto-create on first call if past Friday 08:00)
router.get('/current', (_req, res) => {
  const weekId = currentWeekId();
  let week = db.prepare('SELECT id FROM weeks WHERE id = ?').get(weekId);
  if (!week) {
    // Lazy assign on first hit if no users exist yet, this throws — caller should handle.
    const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
    if (userCount === 4) {
      try {
        assignWeek();
      } catch (err) {
        return res.status(500).json({ error: err.message });
      }
    } else {
      return res.json({ week: null, reason: 'not_initialised' });
    }
  }
  res.json({ week: weekResponse(weekId) });
});

router.get('/history', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 12, 50);
  const weeks = db
    .prepare('SELECT id FROM weeks ORDER BY start_date DESC LIMIT ?')
    .all(limit);
  res.json({ weeks: weeks.map((w) => weekResponse(w.id)) });
});

router.get('/week/:id', (req, res) => {
  const w = weekResponse(req.params.id);
  if (!w) return res.status(404).json({ error: 'not_found' });
  res.json({ week: w });
});

// Mark task as done with photo upload
router.post('/:assignmentId/complete', upload.single('photo'), async (req, res) => {
  const a = db
    .prepare('SELECT * FROM assignments WHERE id = ?')
    .get(req.params.assignmentId);
  if (!a) return res.status(404).json({ error: 'not_found' });
  if (a.user_id !== req.user.id) return res.status(403).json({ error: 'not_yours' });
  if (a.status !== 'pending') return res.status(400).json({ error: 'not_pending' });
  if (!req.file) return res.status(400).json({ error: 'photo_required' });

  const photoUrl = publicUrlFor(req.file.filename);
  db.prepare(
    `UPDATE assignments SET status = 'done', photo_url = ?, completed_at = datetime('now') WHERE id = ?`
  ).run(photoUrl, a.id);

  const me = db.prepare('SELECT name FROM users WHERE id = ?').get(req.user.id);
  const others = db
    .prepare('SELECT id FROM users WHERE id != ?')
    .all(req.user.id)
    .map((r) => r.id);
  await notify(others, {
    title: '✅ Chore complete',
    body: `${me.name} finished ${a.task}`,
    data: { type: 'task_done', weekId: a.week_id, assignmentId: a.id, photoUrl },
  });

  res.json({ ok: true, photoUrl });
});

module.exports = router;
