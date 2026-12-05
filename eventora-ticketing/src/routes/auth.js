const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../db');
const { authenticate } = require('../middleware/auth');

router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 8)
      return res.status(400).json({ error: 'Name, email and password (min 8 chars) are required' });
    const normalized = String(email).trim().toLowerCase();
    const hash = await bcrypt.hash(password, 12);
    const [result] = await pool.query('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)',
      [String(name).trim(), normalized, hash]);
    res.status(201).json({ id: result.insertId, name, email: normalized });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Email already registered' });
    res.status(500).json({ error: 'Registration failed' });
  }
});
router.post('/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const [rows] = await pool.query('SELECT id,name,email,password_hash,role FROM users WHERE email=? LIMIT 1', [email]);
    if (!rows.length || !(await bcrypt.compare(String(req.body.password || ''), rows[0].password_hash)))
      return res.status(401).json({ error: 'Email or password incorrect' });
    const u = rows[0];
    const token = jwt.sign({ id: u.id, email: u.email, role: u.role, name: u.name },
      process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '12h' });
    res.json({ token, user: { id: u.id, name: u.name, email: u.email, role: u.role } });
  } catch { res.status(500).json({ error: 'Login failed' }); }
});
router.get('/me', authenticate, (req, res) => res.json({ user: req.user }));
module.exports = router;