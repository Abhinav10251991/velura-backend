// routes/salons.js
// GET  /api/salons          — list all salons (with optional ?category= filter)
// GET  /api/salons/:id      — get one salon with its services
// POST /api/salons          — create a salon (owner only)
// PUT  /api/salons/:id      — update a salon (owner only)

const express     = require('express');
const pool        = require('../db');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// ── GET /api/salons ─────────────────────────────────────────
router.get('/', async (req, res) => {
  const { category } = req.query;

  try {
    const query = category
      ? `SELECT s.*, u.name AS owner_name,
                COALESCE(AVG(r.rating), 0) AS avg_rating,
                COUNT(r.id) AS review_count
           FROM salons s
           JOIN users u ON u.id = s.owner_id
           LEFT JOIN reviews r ON r.salon_id = s.id
          WHERE s.category = $1
          GROUP BY s.id, u.name
          ORDER BY avg_rating DESC`
      : `SELECT s.*, u.name AS owner_name,
                COALESCE(AVG(r.rating), 0) AS avg_rating,
                COUNT(r.id) AS review_count
           FROM salons s
           JOIN users u ON u.id = s.owner_id
           LEFT JOIN reviews r ON r.salon_id = s.id
          GROUP BY s.id, u.name
          ORDER BY avg_rating DESC`;

    const params = category ? [category] : [];
    const result = await pool.query(query, params);

    res.json({ salons: result.rows });
  } catch (err) {
    console.error('Get salons error:', err.message);
    res.status(500).json({ message: 'Failed to fetch salons.' });
  }
});

// ── GET /api/salons/:id ─────────────────────────────────────
router.get('/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const salonResult = await pool.query(
      `SELECT s.*, u.name AS owner_name,
              COALESCE(AVG(r.rating), 0) AS avg_rating,
              COUNT(r.id) AS review_count
         FROM salons s
         JOIN users u ON u.id = s.owner_id
         LEFT JOIN reviews r ON r.salon_id = s.id
        WHERE s.id = $1
        GROUP BY s.id, u.name`,
      [id]
    );

    if (salonResult.rows.length === 0) {
      return res.status(404).json({ message: 'Salon not found.' });
    }

    const servicesResult = await pool.query(
      'SELECT * FROM services WHERE salon_id = $1 ORDER BY price ASC',
      [id]
    );

    res.json({
      salon:    salonResult.rows[0],
      services: servicesResult.rows,
    });
  } catch (err) {
    console.error('Get salon error:', err.message);
    res.status(500).json({ message: 'Failed to fetch salon.' });
  }
});

// ── POST /api/salons (owner only) ───────────────────────────
router.post('/', authMiddleware, async (req, res) => {
  if (req.user.role !== 'owner') {
    return res.status(403).json({ message: 'Only salon owners can create salons.' });
  }

  const { name, category, location, description, emoji, bgColor, priceFrom } = req.body;

  if (!name || !category || !location) {
    return res.status(400).json({ message: 'Name, category, and location are required.' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO salons (owner_id, name, category, location, description, emoji, bg_color, price_from)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [req.user.id, name, category, location, description, emoji, bgColor, priceFrom || 0]
    );

    res.status(201).json({ salon: result.rows[0] });
  } catch (err) {
    console.error('Create salon error:', err.message);
    res.status(500).json({ message: 'Failed to create salon.' });
  }
});

// ── PUT /api/salons/:id (owner only) ────────────────────────
router.put('/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;

  try {
    // Confirm this salon belongs to the requesting owner
    const check = await pool.query(
      'SELECT owner_id FROM salons WHERE id = $1',
      [id]
    );
    if (check.rows.length === 0) {
      return res.status(404).json({ message: 'Salon not found.' });
    }
    if (check.rows[0].owner_id !== req.user.id) {
      return res.status(403).json({ message: 'You do not own this salon.' });
    }

    const { name, category, location, description, emoji, bgColor, priceFrom } = req.body;

    const result = await pool.query(
      `UPDATE salons
          SET name = COALESCE($1, name),
              category = COALESCE($2, category),
              location = COALESCE($3, location),
              description = COALESCE($4, description),
              emoji = COALESCE($5, emoji),
              bg_color = COALESCE($6, bg_color),
              price_from = COALESCE($7, price_from)
        WHERE id = $8
        RETURNING *`,
      [name, category, location, description, emoji, bgColor, priceFrom, id]
    );

    res.json({ salon: result.rows[0] });
  } catch (err) {
    console.error('Update salon error:', err.message);
    res.status(500).json({ message: 'Failed to update salon.' });
  }
});

module.exports = router;
