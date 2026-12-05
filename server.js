require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const rateLimit = require('express-rate-limit');
const { pool } = require('./src/db');
const { ensureAdmin } = require('./src/seed');
const authRoutes = require('./src/routes/auth');
const eventRoutes = require('./src/routes/events');
const orderRoutes = require('./src/routes/orders');
const adminRoutes = require('./src/routes/admin');

const app = express();
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || true }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300 }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok' }); }
  catch { res.status(503).json({ status: 'database unavailable' }); }
});
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);

app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
const port = Number(process.env.PORT || 3000);
(async () => {
  try {
    await ensureAdmin();
    app.listen(port, () => console.log(`CICICANTIK running at http://localhost:${port}`));
  } catch (e) {
    console.error('Startup failed:', e.message);
    process.exit(1);
  }
})();