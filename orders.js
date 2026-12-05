const router = require('express').Router();
const crypto = require('crypto');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const { pool } = require('../db');
const { authenticate } = require('../middleware/auth');

const uploadDir = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname).toLowerCase()}`)
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ['image/png','image/jpeg','image/webp','application/pdf'].includes(file.mimetype)) });

router.post('/', authenticate, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const typeId = Number(req.body.ticket_type_id), quantity = Number(req.body.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) return res.status(400).json({ error: 'Quantity must be 1-10' });
    await conn.beginTransaction();
    const [types] = await conn.query(`SELECT t.*,e.title event_title,e.status event_status
      FROM ticket_types t JOIN events e ON e.id=t.event_id WHERE t.id=? FOR UPDATE`, [typeId]);
    if (!types.length || types[0].is_active !== 1 || types[0].event_status !== 'published') throw new Error('Ticket type unavailable');
    const t = types[0], available = t.quantity_total - t.quantity_sold;
    if (available < quantity) throw new Error('Not enough tickets available');
    const total = Number(t.price) * quantity;
    const orderCode = 'EVT-' + crypto.randomBytes(5).toString('hex').toUpperCase();
    const [order] = await conn.query(`INSERT INTO orders(user_id,order_code,total_amount,status,payment_method,payment_deadline)
      VALUES(?,?,?,'pending','qris',DATE_ADD(NOW(),INTERVAL 30 MINUTE))`, [req.user.id, orderCode, total]);
    await conn.query('UPDATE ticket_types SET quantity_sold=quantity_sold+? WHERE id=?', [quantity, typeId]);
    for (let i=0; i<quantity; i++) {
      const ticketCode = crypto.randomBytes(16).toString('hex');
      const qr = await QRCode.toDataURL(ticketCode);
      await conn.query('INSERT INTO tickets(order_id,ticket_type_id,ticket_code,qr_data) VALUES(?,?,?,?)',
        [order.insertId, typeId, ticketCode, qr]);
    }
    await conn.commit();
    res.status(201).json({ order_id: order.insertId, order_code: orderCode, total_amount: total,
      payment_method: 'QRIS', qris_image_url: process.env.QRIS_IMAGE_URL || '/assets/qris-placeholder.svg',
      payment_deadline: '30 minutes', status: 'pending',
      note: 'Transfer through the merchant QRIS shown, then upload payment proof for admin review.' });
  } catch (e) {
    await conn.rollback();
    res.status(400).json({ error: e.message || 'Order creation failed' });
  } finally { conn.release(); }
});
router.post('/:id/payment-proof', authenticate, upload.single('proof'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Payment proof file required (PNG/JPG/WEBP/PDF)' });
    const [result] = await pool.query(`UPDATE orders SET payment_proof=?,status='payment_review'
      WHERE id=? AND user_id=? AND status='pending'`, ['/uploads/' + req.file.filename, req.params.id, req.user.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Pending order not found' });
    res.json({ message: 'Payment proof uploaded. Await admin verification.' });
  } catch { res.status(500).json({ error: 'Proof upload failed' }); }
});
router.get('/mine/list', authenticate, async (req, res) => {
  try {
    const [orders] = await pool.query('SELECT id,order_code,total_amount,status,created_at FROM orders WHERE user_id=? ORDER BY created_at DESC', [req.user.id]);
    res.json(orders);
  } catch { res.status(500).json({ error: 'Could not fetch orders' }); }
});
router.get('/:id/tickets', authenticate, async (req, res) => {
  try {
    const [rows] = await pool.query(`SELECT ti.ticket_code,ti.qr_data,ti.checked_in,tt.name ticket_type,e.title event_title,e.venue,e.starts_at
      FROM tickets ti JOIN orders o ON o.id=ti.order_id JOIN ticket_types tt ON tt.id=ti.ticket_type_id
      JOIN events e ON e.id=tt.event_id WHERE o.id=? AND o.user_id=? AND o.status='paid'`,
      [req.params.id, req.user.id]);
    res.json(rows);
  } catch { res.status(500).json({ error: 'Could not fetch tickets' }); }
});
module.exports = router;