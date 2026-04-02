// routes/appointments.js
// GET  /api/appointments/my          — client's own bookings
// GET  /api/appointments/salon/:id   — owner's salon bookings (owner only)
// POST /api/appointments             — create a booking
// PUT  /api/appointments/:id/cancel  — cancel a booking

const express        = require('express');
const pool           = require('../db');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// All appointment routes require authentication
router.use(authMiddleware);

// ── GET /api/appointments/my ────────────────────────────────
router.get('/my', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT a.*, s.name AS salon_name, s.location,
               sv.name AS service_name, sv.duration
         FROM appointments a
         JOIN salons   s  ON s.id  = a.salon_id
         JOIN services sv ON sv.id = a.service_id
        WHERE a.client_id = $1
        ORDER BY a.date DESC, a.time DESC`,
      [req.user.id]
    );

    res.json({ appointments: result.rows });
  } catch (err) {
    console.error('Get my appointments error:', err.message);
    res.status(500).json({ message: 'Failed to fetch appointments.' });
  }
});

// ── GET /api/appointments/salon/:id (owner only) ────────────
router.get('/salon/:id', async (req, res) => {
  const { id } = req.params;
  const { date } = req.query; // optional ?date=2026-04-01

  // Verify requesting user owns this salon
  const ownerCheck = await pool.query(
    'SELECT owner_id FROM salons WHERE id = $1',
    [id]
  );
  if (ownerCheck.rows.length === 0) {
    return res.status(404).json({ message: 'Salon not found.' });
  }
  if (ownerCheck.rows[0].owner_id !== req.user.id) {
    return res.status(403).json({ message: 'Access denied.' });
  }

  try {
    const query = date
      ? `SELECT a.*, u.name AS client_name, u.email AS client_email,
                  sv.name AS service_name, sv.duration
             FROM appointments a
             JOIN users    u  ON u.id  = a.client_id
             JOIN services sv ON sv.id = a.service_id
            WHERE a.salon_id = $1 AND a.date = $2
            ORDER BY a.time ASC`
      : `SELECT a.*, u.name AS client_name, u.email AS client_email,
                  sv.name AS service_name, sv.duration
             FROM appointments a
             JOIN users    u  ON u.id  = a.client_id
             JOIN services sv ON sv.id = a.service_id
            WHERE a.salon_id = $1
            ORDER BY a.date DESC, a.time ASC`;

    const params = date ? [id, date] : [id];
    const result = await pool.query(query, params);

    res.json({ appointments: result.rows });
  } catch (err) {
    console.error('Get salon appointments error:', err.message);
    res.status(500).json({ message: 'Failed to fetch appointments.' });
  }
});

// ── POST /api/appointments ──────────────────────────────────
router.post('/', async (req, res) => {
  const { salonId, serviceId, date, time } = req.body;

  if (!salonId || !serviceId || !date || !time) {
    return res.status(400).json({
      message: 'salonId, serviceId, date, and time are required.',
    });
  }

  try {
    // Get service price
    const svcResult = await pool.query(
      'SELECT price FROM services WHERE id = $1 AND salon_id = $2',
      [serviceId, salonId]
    );
    if (svcResult.rows.length === 0) {
      return res.status(404).json({ message: 'Service not found for this salon.' });
    }
    const totalPence = svcResult.rows[0].price;

    // Check for a conflicting appointment at the same slot
    const conflict = await pool.query(
      `SELECT id FROM appointments
        WHERE salon_id = $1 AND date = $2 AND time = $3
          AND status != 'cancelled'`,
      [salonId, date, time]
    );
    if (conflict.rows.length > 0) {
      return res.status(409).json({
        message: 'This time slot is no longer available. Please choose another.',
      });
    }

    const result = await pool.query(
      `INSERT INTO appointments (client_id, salon_id, service_id, date, time, total_pence)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [req.user.id, salonId, serviceId, date, time, totalPence]
    );

    res.status(201).json({
      message: 'Appointment booked successfully.',
      appointment: result.rows[0],
    });
  } catch (err) {
    console.error('Create appointment error:', err.message);
    res.status(500).json({ message: 'Failed to create appointment.' });
  }
});

// ── PUT /api/appointments/:id/cancel ───────────────────────
router.put('/:id/cancel', async (req, res) => {
  const { id } = req.params;

  try {
    const appt = await pool.query(
      'SELECT * FROM appointments WHERE id = $1',
      [id]
    );
    if (appt.rows.length === 0) {
      return res.status(404).json({ message: 'Appointment not found.' });
    }
    // Only the client or the salon owner can cancel
    const a = appt.rows[0];
    if (a.client_id !== req.user.id && req.user.role !== 'owner') {
      return res.status(403).json({ message: 'You cannot cancel this appointment.' });
    }

    await pool.query(
      "UPDATE appointments SET status = 'cancelled' WHERE id = $1",
      [id]
    );

    res.json({ message: 'Appointment cancelled.' });
  } catch (err) {
    console.error('Cancel appointment error:', err.message);
    res.status(500).json({ message: 'Failed to cancel appointment.' });
  }
});

module.exports = router;
