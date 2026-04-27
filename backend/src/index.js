require('dotenv').config();

const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');

const db = require('./db');
const { startCron } = require('./cron');

const PORT = Number(process.env.PORT) || 4000;
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './data/uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    users: db.prepare('SELECT COUNT(*) AS c FROM users').get().c,
    weeks: db.prepare('SELECT COUNT(*) AS c FROM weeks').get().c,
    time: new Date().toISOString(),
  });
});

app.use('/auth', require('./routes/auth'));
app.use('/users', require('./routes/users'));
app.use('/admin', require('./routes/admin'));
app.use('/tasks', require('./routes/tasks'));
app.use('/votes', require('./routes/votes'));
app.use('/shopping', require('./routes/shopping'));
app.use('/balances', require('./routes/balances'));

// Catch-all error handler (multer / business logic errors)
app.use((err, _req, res, _next) => {
  console.error('[error]', err);
  res.status(err.status || 500).json({ error: err.message || 'internal_error' });
});

app.listen(PORT, () => {
  console.log(`[chorewheel] listening on :${PORT}`);
  startCron();
});
