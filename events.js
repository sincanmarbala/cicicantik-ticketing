const router = require('express').Router();
const { pool } = require('../db');
router.get('/', async (_req, res) => {
  try {
    const [rows] = await pool.query(`SELECT e.id,e.title,e.slug,e.description,e.venue,e.city,e.starts_at,e.ends_at,
      e.image_url,e.status, MIN(t.price) AS starting_price
      FROM events e LEFT JOIN ticket_types t ON t.event_id=e.id AND t.is_active=1
      WHERE e.status='published' GROUP BY e.id ORDER BY e.starts_at ASC`);
    res.json(rows);
  } catch { res.status(500).json({ error: 'Could not fetch events' }); }
});
router.get('/:id', async (req, res) => {
  try {
    const [events] = await pool.query("SELECT * FROM events WHERE id=? AND status='published'", [req.params.id]);
    if (!events.length) return res.status(404).json({ error: 'Event not found' });
    const [types] = await pool.query(`SELECT id,name,price,quantity_total,quantity_sold
      FROM ticket_types WHERE event_id=? AND is_active=1`, [req.params.id]);
    res.json({ ...events[0], ticket_types: types.map(t => ({ ...t, available: t.quantity_total-t.quantity_sold })) });
  } catch { res.status(500).json({ error: 'Could not fetch event' }); }
});
module.exports = router;