const router = require('express').Router();
const { pool } = require('../db');
const { authenticate, adminOnly } = require('../middleware/auth');
router.use(authenticate, adminOnly);

router.get('/stats', async (_req,res) => {
  try {
    const [[events]] = await pool.query("SELECT COUNT(*) total FROM events");
    const [[orders]] = await pool.query("SELECT COUNT(*) total FROM orders");
    const [[revenue]] = await pool.query("SELECT COALESCE(SUM(total_amount),0) total FROM orders WHERE status='paid'");
    const [[pending]] = await pool.query("SELECT COUNT(*) total FROM orders WHERE status IN ('pending','payment_review')");
    res.json({ events:events.total, orders:orders.total, revenue:revenue.total, pending:pending.total });
  } catch { res.status(500).json({error:'Stats unavailable'}); }
});
router.get('/events', async (_req,res) => {
  const [rows] = await pool.query('SELECT * FROM events ORDER BY created_at DESC'); res.json(rows);
});
router.post('/events', async (req,res) => {
  const { title,slug,description,venue,city,starts_at,ends_at,image_url,status } = req.body;
  if (!title || !slug || !venue || !starts_at) return res.status(400).json({error:'title, slug, venue and starts_at required'});
  try {
    const [r] = await pool.query(`INSERT INTO events(title,slug,description,venue,city,starts_at,ends_at,image_url,status)
      VALUES(?,?,?,?,?,?,?,?,?)`, [title,slug,description||'',venue,city||'',starts_at,ends_at||null,image_url||'',status||'draft']);
    res.status(201).json({id:r.insertId});
  } catch(e) { res.status(400).json({error:e.code==='ER_DUP_ENTRY'?'Slug already exists':'Could not create event'}); }
});
router.put('/events/:id', async (req,res) => {
  const fields = ['title','slug','description','venue','city','starts_at','ends_at','image_url','status'];
  const sets=[], values=[];
  fields.forEach(f => { if (req.body[f] !== undefined) { sets.push(`${f}=?`); values.push(req.body[f]); } });
  if (!sets.length) return res.status(400).json({error:'No fields supplied'});
  values.push(req.params.id);
  try { const [r] = await pool.query(`UPDATE events SET ${sets.join(',')} WHERE id=?`, values);
    if(!r.affectedRows) return res.status(404).json({error:'Event not found'}); res.json({message:'Updated'});
  } catch { res.status(400).json({error:'Update failed'}); }
});
router.delete('/events/:id', async (req,res) => {
  try { await pool.query("UPDATE events SET status='archived' WHERE id=?", [req.params.id]); res.json({message:'Archived'}); }
  catch { res.status(500).json({error:'Archive failed'}); }
});
router.post('/events/:id/ticket-types', async (req,res) => {
  const {name,price,quantity_total} = req.body;
  if (!name || Number(price)<0 || !Number.isInteger(Number(quantity_total)) || Number(quantity_total)<1)
    return res.status(400).json({error:'name, valid price and quantity_total required'});
  try { const [r] = await pool.query('INSERT INTO ticket_types(event_id,name,price,quantity_total) VALUES(?,?,?,?)',
    [req.params.id,name,price,quantity_total]); res.status(201).json({id:r.insertId}); }
  catch { res.status(400).json({error:'Ticket type creation failed; check event ID'}); }
});
router.get('/orders', async (_req,res) => {
  const [rows] = await pool.query(`SELECT o.id,o.order_code,o.total_amount,o.status,o.payment_proof,o.created_at,u.name buyer,u.email
    FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.created_at DESC LIMIT 500`); res.json(rows);
});
router.patch('/orders/:id/status', async (req,res) => {
  const {status} = req.body;
  if (!['paid','rejected','cancelled'].includes(status)) return res.status(400).json({error:'Status must be paid, rejected or cancelled'});
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [orders] = await conn.query('SELECT id,status FROM orders WHERE id=? FOR UPDATE',[req.params.id]);
    if (!orders.length) throw new Error('Order not found');
    if (orders[0].status === 'paid') throw new Error('Paid order cannot be changed');
    await conn.query('UPDATE orders SET status=? WHERE id=?',[status,req.params.id]);
    if (status !== 'paid') {
      await conn.query(`UPDATE ticket_types tt JOIN tickets ti ON ti.ticket_type_id=tt.id
        SET tt.quantity_sold=GREATEST(0,tt.quantity_sold-1) WHERE ti.order_id=?`,[req.params.id]);
    }
    await conn.commit(); res.json({message:'Order status updated'});
  } catch(e) { await conn.rollback(); res.status(400).json({error:e.message}); }
  finally { conn.release(); }
});
router.post('/check-in', async (req,res) => {
  const code = String(req.body.ticket_code || '');
  if (!code) return res.status(400).json({error:'ticket_code required'});
  try {
    const [r] = await pool.query(`UPDATE tickets ti JOIN orders o ON o.id=ti.order_id
      SET ti.checked_in=1,ti.checked_in_at=NOW() WHERE ti.ticket_code=? AND o.status='paid' AND ti.checked_in=0`,[code]);
    if (!r.affectedRows) return res.status(409).json({error:'Ticket invalid, unpaid, or already checked in'});
    res.json({message:'Check-in successful'});
  } catch { res.status(500).json({error:'Check-in failed'}); }
});
module.exports = router;