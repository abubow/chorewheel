const dayjs = require('dayjs');
const isoWeek = require('dayjs/plugin/isoWeek');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
dayjs.extend(isoWeek);
dayjs.extend(utc);
dayjs.extend(timezone);

const TZ = process.env.TIMEZONE || 'Europe/Amsterdam';
const TASKS = ['Kitchen', 'Bathroom', 'Toilet', 'Floors'];

function now() {
  return dayjs().tz(TZ);
}

/** Week ID for a given dayjs instance — we anchor a "cycle" on the Friday it starts. */
function weekIdFor(d) {
  const m = d.tz(TZ);
  // ISO week is Mon-Sun; we want Fri-Thu, so shift back to the most recent Friday.
  let cursor = m;
  while (cursor.day() !== 5) cursor = cursor.subtract(1, 'day');
  return `${cursor.year()}-W${String(cursor.isoWeek()).padStart(2, '0')}-F${cursor.format('MMDD')}`;
}

function currentWeekId() {
  return weekIdFor(now());
}

/** Returns the Friday 08:00 datetime that starts this week's cycle. */
function currentCycleStart() {
  let d = now();
  while (d.day() !== 5) d = d.subtract(1, 'day');
  return d.hour(8).minute(0).second(0).millisecond(0);
}

function isUserOnVacation(vacations, day = now()) {
  const d = day.format('YYYY-MM-DD');
  return vacations.some((v) => d >= v.start && d <= v.end);
}

module.exports = {
  TASKS,
  TZ,
  now,
  weekIdFor,
  currentWeekId,
  currentCycleStart,
  isUserOnVacation,
};
