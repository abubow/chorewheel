const cron = require('node-cron');
const db = require('./db');
const { TZ } = require('./weeks');
const { assignWeek, openVoting, closeVoting } = require('./assignment');
const { notify, notifyAll } = require('./push');

function startCron() {
  if (process.env.DISABLE_CRON === 'true') {
    console.log('[cron] disabled via DISABLE_CRON=true');
    return;
  }

  // Friday 08:00 — assign weekly tasks
  cron.schedule(
    '0 8 * * 5',
    async () => {
      try {
        const r = assignWeek();
        if (r.alreadyAssigned) return;
        const everyone = db.prepare('SELECT id FROM users').all().map((u) => u.id);
        await notify(everyone, {
          title: 'New chores 🧹',
          body: 'Your tasks for this week have been assigned.',
          data: { type: 'assignment', weekId: r.weekId },
        });
        console.log('[cron] assigned week', r.weekId);
      } catch (err) {
        console.error('[cron:assign] error', err);
      }
    },
    { timezone: TZ }
  );

  // Saturday 12:00 + Sunday 18:00 — reminders for pending tasks
  const reminder = async () => {
    try {
      const week = db
        .prepare(`SELECT id FROM weeks WHERE closed = 0 ORDER BY start_date DESC LIMIT 1`)
        .get();
      if (!week) return;
      const pending = db
        .prepare(
          `SELECT DISTINCT user_id FROM assignments WHERE week_id = ? AND status = 'pending'`
        )
        .all(week.id);
      for (const row of pending) {
        await notify([row.user_id], {
          title: '⏰ Chore reminder',
          body: "Your task is still pending — don't forget to mark it done!",
          data: { type: 'reminder', weekId: week.id },
        });
      }
    } catch (err) {
      console.error('[cron:reminder] error', err);
    }
  };
  cron.schedule('0 12 * * 6', reminder, { timezone: TZ });
  cron.schedule('0 18 * * 0', reminder, { timezone: TZ });

  // Sunday 23:59 — open voting on all still-pending tasks
  cron.schedule(
    '59 23 * * 0',
    async () => {
      try {
        const week = db
          .prepare(`SELECT id FROM weeks WHERE closed = 0 ORDER BY start_date DESC LIMIT 1`)
          .get();
        if (!week) return;
        const changed = openVoting(week.id);
        if (changed > 0) {
          await notifyAll({
            title: '🗳️ Voting open',
            body: 'Some chores were missed. Vote to excuse or penalise.',
            data: { type: 'voting_open', weekId: week.id },
          });
        }
      } catch (err) {
        console.error('[cron:openVoting] error', err);
      }
    },
    { timezone: TZ }
  );

  // Monday 23:59 — close voting, apply penalties
  cron.schedule(
    '59 23 * * 1',
    async () => {
      try {
        const week = db
          .prepare(
            `SELECT id FROM weeks WHERE closed = 0 ORDER BY start_date DESC LIMIT 1`
          )
          .get();
        if (!week) return;
        const r = closeVoting(week.id);
        if (r.penalised.length > 0 || r.excused.length > 0) {
          await notifyAll({
            title: '⚖️ Voting closed',
            body: `${r.penalised.length} penalised, ${r.excused.length} excused.`,
            data: { type: 'voting_closed', weekId: week.id, ...r },
          });
        }
      } catch (err) {
        console.error('[cron:closeVoting] error', err);
      }
    },
    { timezone: TZ }
  );

  console.log(`[cron] scheduled (timezone=${TZ})`);
}

module.exports = { startCron };
