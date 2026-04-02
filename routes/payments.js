// routes/payments.js
// POST /api/payments/create-intent  — creates a Stripe PaymentIntent
// POST /api/payments/webhook        — handles Stripe webhook events

const express = require('express');
const router  = express.Router();

// Stripe is initialised with the secret key from .env
// Install: npm install stripe
let stripe;
try {
  stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
} catch {
  console.warn('⚠️  Stripe package not installed. Run: npm install stripe');
}

// ── POST /api/payments/create-intent ───────────────────────
// Called by the frontend before confirming a card payment.
// Returns a clientSecret that Stripe.js uses to collect card details.
router.post('/create-intent', async (req, res) => {
  if (!stripe) {
    return res.status(503).json({
      message: 'Stripe not configured. Add STRIPE_SECRET_KEY to .env and run npm install stripe.',
    });
  }

  const { amount, currency = 'gbp', salonName, serviceName } = req.body;

  if (!amount || amount < 50) {
    return res.status(400).json({ message: 'Amount must be at least 50 pence.' });
  }

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount,          // in pence, e.g. 4500 = £45.00
      currency,
      automatic_payment_methods: { enabled: true },
      metadata: {
        salon:   salonName   || '',
        service: serviceName || '',
      },
    });

    res.json({
      clientSecret:    paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
    });
  } catch (err) {
    console.error('Stripe create-intent error:', err.message);
    res.status(500).json({ message: 'Failed to initialise payment.' });
  }
});

// ── POST /api/payments/webhook ──────────────────────────────
// Stripe sends events here after payments succeed/fail.
// Set your webhook URL in the Stripe Dashboard:
//   https://dashboard.stripe.com/webhooks
// Add STRIPE_WEBHOOK_SECRET to your .env
router.post(
  '/webhook',
  express.raw({ type: 'application/json' }), // Stripe requires raw body
  (req, res) => {
    if (!stripe) return res.sendStatus(503);

    const sig     = req.headers['stripe-signature'];
    const secret  = process.env.STRIPE_WEBHOOK_SECRET;

    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, secret);
    } catch (err) {
      console.error('Webhook signature error:', err.message);
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // Handle the events you care about
    switch (event.type) {
      case 'payment_intent.succeeded': {
        const pi = event.data.object;
        console.log(`✅ Payment succeeded: ${pi.id} — £${(pi.amount / 100).toFixed(2)}`);
        // TODO: Update appointment status to 'confirmed' in the database
        // await pool.query("UPDATE appointments SET status='confirmed' WHERE payment_intent_id=$1", [pi.id]);
        break;
      }
      case 'payment_intent.payment_failed': {
        const pi = event.data.object;
        console.log(`❌ Payment failed: ${pi.id}`);
        // TODO: Mark appointment as 'payment_failed'
        break;
      }
      default:
        // Ignore other event types
        break;
    }

    res.json({ received: true });
  }
);

module.exports = router;
