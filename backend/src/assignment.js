const db = require('./db');
const { TASKS, currentWeekId, currentCycleStart, isUserOnVacation, now } = require('./weeks');

/**
 * Compute and persist this cycle's assignments.
 * Idempotent: if assignments already exist for this week, returns them unchanged.
 */
function assignWeek({ force = false } = {}) {
  const weekId = currentWeekId();
  const start = currentCycleStart();

  // Voting deadline = Monday 23:59 (3 days + ~16 hours after Friday 08:00)
  // Sunday 23:59 is the cycle deadline; Monday 23:59 is when voting closes.
  const votingDeadline = start.add(3, 'day').hour(23).minute(59).second(0); // Monday 23:59

  const existing = db.prepare('SELECT id FROM weeks WHERE id = ?').get(weekId);
  if (existing && !force) {
    return { weekId, alreadyAssigned: true };
  }
  if (existing && force) {
    db.prepare('DELETE FROM assignments WHERE week_id = ?').run(weekId);
    db.prepare('DELETE FROM votes WHERE week_id = ?').run(weekId);
    db.prepare('DELETE FROM weeks WHERE id = ?').run(weekId);
  }

  db.prepare(
    'INSERT INTO weeks (id, start_date, voting_deadline, closed) VALUES (?, ?, ?, 0)'
  ).run(weekId, start.toISOString(), votingDeadline.toISOString());

  const users = db.prepare('SELECT id, name, rotation_idx FROM users ORDER BY rotation_idx').all();
  if (users.length !== 4) {
    throw new Error(`expected 4 users, found ${users.length}`);
  }
  const today = now();
  const userVacations = new Map();
  for (const u of users) {
    const vacs = db.prepare('SELECT start, end FROM vacations WHERE user_id = ?').all(u.id);
    userVacations.set(u.id, vacs);
  }

  // ----- 1. Round-robin base offset -----
  const pastWeeks = db
    .prepare('SELECT COUNT(*) AS c FROM weeks WHERE id != ?')
    .get(weekId).c;
  const offset = pastWeeks % TASKS.length;

  // Each user starts with target = 1 task
  const target = new Map(users.map((u) => [u.id, 1]));
  const eligible = users.filter((u) => !isUserOnVacation(userVacations.get(u.id), today));
  const vacationers = users.filter((u) => isUserOnVacation(userVacations.get(u.id), today));

  // ----- 2. Vacation redistribution -----
  for (const v of vacationers) {
    target.set(v.id, 0);
    if (eligible.length === 0) continue;
    // Recipient: eligible user with lowest current target, then lowest rotation_idx
    const recipient = [...eligible].sort(
      (a, b) =>
        target.get(a.id) - target.get(b.id) ||
        a.rotation_idx - b.rotation_idx
    )[0];
    target.set(recipient.id, target.get(recipient.id) + 1);
  }

  // ----- 3. Penalty queue: relief then extras (matched 1:1) -----
  const queue = db
    .prepare(
      `SELECT id, user_id, kind FROM penalty_queue
       WHERE consumed = 0 ORDER BY created_at ASC`
    )
    .all();
  const consumed = [];
  for (const q of queue) {
    if (q.kind === 'relief') {
      const cur = target.get(q.user_id) ?? 0;
      if (cur > 0) {
        target.set(q.user_id, cur - 1);
        consumed.push(q.id);
      }
    } else if (q.kind === 'extra') {
      // Don't pile extras on vacationers — they'll carry over.
      const u = users.find((x) => x.id === q.user_id);
      if (!u || isUserOnVacation(userVacations.get(u.id), today)) continue;
      target.set(q.user_id, (target.get(q.user_id) ?? 0) + 1);
      consumed.push(q.id);
    }
  }

  // Re-balance to exactly 4 task slots (defensive)
  let total = [...target.values()].reduce((a, b) => a + b, 0);
  while (total < TASKS.length && eligible.length > 0) {
    const r = [...eligible].sort(
      (a, b) =>
        target.get(a.id) - target.get(b.id) ||
        a.rotation_idx - b.rotation_idx
    )[0];
    target.set(r.id, target.get(r.id) + 1);
    total++;
  }
  while (total > TASKS.length) {
    // Trim from the user with the highest target (shouldn't normally happen)
    const r = [...target.entries()].sort((a, b) => b[1] - a[1])[0];
    target.set(r[0], r[1] - 1);
    total--;
  }

  // ----- 4. Pick which concrete tasks each user gets -----
  const taskOrder = [...TASKS.slice(offset), ...TASKS.slice(0, offset)];
  // Walk users in rotation_idx order; give consecutive tasks from taskOrder per slot
  const ordered = [...users].sort((a, b) => a.rotation_idx - b.rotation_idx);
  const insert = db.prepare(
    `INSERT INTO assignments (week_id, user_id, task, status, is_penalty_task)
     VALUES (?, ?, ?, 'pending', ?)`
  );
  let cursor = 0;
  const tx = db.transaction(() => {
    for (const u of ordered) {
      const slots = target.get(u.id) ?? 0;
      for (let i = 0; i < slots; i++) {
        const task = taskOrder[cursor % taskOrder.length];
        cursor++;
        // A task is a "penalty task" if user has more than 1 slot or got it via redistribution
        const isPenalty = slots > 1 ? 1 : 0;
        insert.run(weekId, u.id, task, isPenalty);
      }
    }
    if (consumed.length > 0) {
      const stmt = db.prepare('UPDATE penalty_queue SET consumed = 1 WHERE id = ?');
      for (const id of consumed) stmt.run(id);
    }
  });
  tx();

  return { weekId, alreadyAssigned: false };
}

/**
 * After Sunday 23:59, mark all still-pending assignments as 'missed'
 * and open the voting window. (We don't auto-penalise yet; that happens
 * when voting closes Monday 23:59.)
 */
function openVoting(weekId) {
  const stmt = db.prepare(
    `UPDATE assignments SET status = 'missed' WHERE week_id = ? AND status = 'pending'`
  );
  const r = stmt.run(weekId);
  return r.changes;
}

/**
 * Close the voting window: for each missed assignment, count votes.
 * - Majority excuse (≥2 of 3) → status = 'excused'
 * - Otherwise → status = 'penalised', queue extra task for offender + relief for non-offender(s).
 */
function closeVoting(weekId) {
  const missed = db
    .prepare(
      `SELECT id, user_id, task FROM assignments WHERE week_id = ? AND status = 'missed'`
    )
    .all(weekId);
  if (missed.length === 0) {
    db.prepare('UPDATE weeks SET closed = 1 WHERE id = ?').run(weekId);
    return { excused: [], penalised: [] };
  }

  const offenderIds = [...new Set(missed.map((m) => m.user_id))];
  const allUsers = db.prepare('SELECT id FROM users').all().map((u) => u.id);

  const result = { excused: [], penalised: [] };
  const tx = db.transaction(() => {
    for (const offenderId of offenderIds) {
      const votes = db
        .prepare(
          `SELECT choice FROM votes WHERE week_id = ? AND offender_id = ?`
        )
        .all(weekId, offenderId);
      const excuse = votes.filter((v) => v.choice === 'excuse').length;
      // Majority of the 3 other roommates = ≥2 excuse votes
      if (excuse >= 2) {
        db.prepare(
          `UPDATE assignments SET status = 'excused' WHERE week_id = ? AND user_id = ? AND status = 'missed'`
        ).run(weekId, offenderId);
        result.excused.push(offenderId);
      } else {
        db.prepare(
          `UPDATE assignments SET status = 'penalised' WHERE week_id = ? AND user_id = ? AND status = 'missed'`
        ).run(weekId, offenderId);
        result.penalised.push(offenderId);
      }
    }

    // Apply penalty rules: each penalised offender gets +1 extra, matched 1:1
    // with relief credits going to non-offenders (or trimmed if not enough non-offenders).
    const penalisedSet = new Set(result.penalised);
    if (penalisedSet.size > 0) {
      const nonOffenders = allUsers.filter((id) => !penalisedSet.has(id));
      const reliefCount = Math.min(penalisedSet.size, nonOffenders.length);
      const ins = db.prepare(
        `INSERT INTO penalty_queue (user_id, kind, source_week) VALUES (?, ?, ?)`
      );
      for (const id of penalisedSet) ins.run(id, 'extra', weekId);
      for (let i = 0; i < reliefCount; i++) ins.run(nonOffenders[i], 'relief', weekId);
    }

    db.prepare('UPDATE weeks SET closed = 1 WHERE id = ?').run(weekId);
  });
  tx();
  return result;
}

module.exports = { assignWeek, openVoting, closeVoting };
