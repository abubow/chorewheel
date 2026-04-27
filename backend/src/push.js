const { Expo } = require('expo-server-sdk');
const db = require('./db');

const expo = new Expo();

/**
 * Send a push to specific user IDs and persist an in-app notification.
 * Silently no-ops for users without a token.
 */
async function notify(userIds, { title, body, data }) {
  if (!Array.isArray(userIds)) userIds = [userIds];
  if (userIds.length === 0) return;

  const rows = db
    .prepare(`SELECT id, push_token FROM users WHERE id IN (${userIds.map(() => '?').join(',')})`)
    .all(...userIds);

  // Persist in-app notifications for everyone (push token or not)
  const insert = db.prepare(
    `INSERT INTO notifications (user_id, title, body, data) VALUES (?, ?, ?, ?)`
  );
  const tx = db.transaction((users) => {
    for (const u of users) insert.run(u.id, title, body, data ? JSON.stringify(data) : null);
  });
  tx(rows);

  const messages = [];
  for (const u of rows) {
    if (!u.push_token || !Expo.isExpoPushToken(u.push_token)) continue;
    messages.push({
      to: u.push_token,
      sound: 'default',
      title,
      body,
      data: data || {},
      priority: 'high',
    });
  }
  if (messages.length === 0) return;

  const chunks = expo.chunkPushNotifications(messages);
  for (const chunk of chunks) {
    try {
      await expo.sendPushNotificationsAsync(chunk);
    } catch (err) {
      console.error('[push] send error', err);
    }
  }
}

async function notifyAll(payload) {
  const ids = db.prepare('SELECT id FROM users').all().map((r) => r.id);
  return notify(ids, payload);
}

module.exports = { notify, notifyAll };
