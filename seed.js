const bcrypt = require('bcryptjs');
const { pool } = require('./db');
async function ensureAdmin() {
  const [rows] = await pool.query('SELECT id FROM users WHERE role = ? LIMIT 1', ['admin']);
  if (rows.length) return;
  const name = process.env.ADMIN_NAME || 'Administrator';
  const email = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'ChangeMe123!';
  const hash = await bcrypt.hash(password, 12);
  await pool.query('INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,?)',
    [name, email, hash, 'admin']);
  console.log(`Seeded admin ${email}; change its password immediately.`);
}
module.exports = { ensureAdmin };