// server.js — Velura API Entry Point

require('dotenv').config();

const express        = require('express');
const cors           = require('cors');
const authRoutes     = require('./routes/auth');
const salonRoutes    = require('./routes/salons');
const apptRoutes     = require('./routes/appointments');
const paymentRoutes  = require('./routes/payments');

const app  = express();
const PORT = process.env.PORT || 5000;

// ── Stripe webhook needs raw body — must be before express.json() ──
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));

// ── Middleware ──────────────────────────────────────────────
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json());

// ── Health check ────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'Velura API', timestamp: new Date().toISOString() });
});

// ── Routes ──────────────────────────────────────────────────
app.use('/api/auth',         authRoutes);
app.use('/api/salons',       salonRoutes);
app.use('/api/appointments', apptRoutes);
app.use('/api/payments',     paymentRoutes);

// ── 404 handler ─────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.method} ${req.path} not found.` });
});

// ── Global error handler ────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  res.status(500).json({ message: 'An unexpected error occurred.' });
});

// ── Start server ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 Velura API running on http://localhost:${PORT}`);
  console.log(`   Health check: http://localhost:${PORT}/api/health\n`);
});
