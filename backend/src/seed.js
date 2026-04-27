// Optional seed for local dev — creates 4 demo users with PIN 0000.
require('dotenv').config();
const db = require('./db');
const { hashPin } = require('./auth');

const existing = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
if (existing > 0) {
  console.log('Users already exist; skipping seed.');
  process.exit(0);
}
const names = ['Alex', 'Bea', 'Carl', 'Dani'];
const ins = db.prepare('INSERT INTO users (name, pin_hash, rotation_idx) VALUES (?, ?, ?)');
names.forEach((n, i) => ins.run(n, hashPin('0000'), i));
console.log('Seeded 4 users with PIN 0000:', names.join(', '));
