const pool = require('../config/db');
const paypal = require('@paypal/checkout-server-sdk');
const axios = require('axios');
require('dotenv').config();

function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return require('stripe')(process.env.STRIPE_SECRET_KEY);
}

// ─── PAYPAL CLIENT SETUP ───────────────────────────────────
function getPayPalClient() {
  const env = process.env.NODE_ENV === 'production'
    ? new paypal.core.LiveEnvironment(process.env.PAYPAL_CLIENT_ID, process.env.PAYPAL_CLIENT_SECRET)
    : new paypal.core.SandboxEnvironment(process.env.PAYPAL_CLIENT_ID, process.env.PAYPAL_CLIENT_SECRET);
  return new paypal.core.PayPalHttpClient(env);
}

// ─── MPESA TOKEN ───────────────────────────────────────────
async function getMpesaToken() {
  const auth = Buffer.from(
    `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`
  ).toString('base64');

  const res = await axios.get(
    'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
    { headers: { Authorization: `Basic ${auth}` } }
  );
  return res.data.access_token;
}

// ═══════════════════════════════════════════════════════════
// STRIPE — Create payment intent (escrow deposit)
// POST /api/payments/stripe/create-intent
// ═══════════════════════════════════════════════════════════
exports.stripeCreateIntent = async (req, res, next) => {
  const { contract_id, amount } = req.body;

  const stripe = getStripe();
  if (!stripe) {
    return res.status(503).json({ error: 'Stripe payments are not configured.' });
  }

  if (!contract_id || !amount) {
    return res.status(400).json({ error: 'contract_id and amount are required.' });
  }

  try {
    // Verify contract belongs to this client
    const contract = await pool.query(
      'SELECT * FROM contracts WHERE id = $1 AND client_id = $2',
      [contract_id, req.user.id]
    );
    if (contract.rows.length === 0) {
      return res.status(404).json({ error: 'Contract not found.' });
    }

    const platformFee = Math.round(amount * 0.05 * 100); // 5% fee in cents
    const totalAmount = Math.round(amount * 100);         // convert to cents

    const paymentIntent = await stripe.paymentIntents.create({
      amount: totalAmount,
      currency: 'usd',
      metadata: {
        contract_id,
        client_id: req.user.id,
        platform_fee: platformFee
      },
      description: `Taskfinity escrow deposit for contract ${contract_id}`
    });

    // Record payment as escrow in DB
    await pool.query(
      `INSERT INTO payments (contract_id, payer_id, payee_id, amount, platform_fee, status, payment_method)
       VALUES ($1, $2, $3, $4, $5, 'escrow', 'stripe')`,
      [
        contract_id,
        req.user.id,
        contract.rows[0].freelancer_id,
        amount,
        amount * 0.05
      ]
    );

    res.json({
      clientSecret: paymentIntent.client_secret,
      amount: totalAmount,
      paymentIntentId: paymentIntent.id
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════
// STRIPE — Webhook (confirm payment succeeded)
// POST /api/payments/stripe/webhook
// ═══════════════════════════════════════════════════════════
exports.stripeWebhook = async (req, res) => {
  const stripe = getStripe();
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).json({ error: 'Stripe webhooks are not configured.' });
  }

  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === 'payment_intent.succeeded') {
    const pi = event.data.object;
    const { contract_id } = pi.metadata;

    // Update payment status to escrow confirmed
    await pool.query(
      `UPDATE payments SET status = 'escrow' WHERE contract_id = $1 AND payment_method = 'stripe'`,
      [contract_id]
    );
    console.log(`✅ Stripe payment confirmed for contract ${contract_id}`);
  }

  res.json({ received: true });
};

// ═══════════════════════════════════════════════════════════
// STRIPE — Release escrow to freelancer
// POST /api/payments/release/:contractId
// ═══════════════════════════════════════════════════════════
exports.releasePayment = async (req, res, next) => {
  const { contractId } = req.params;

  try {
    // Verify this client owns the contract
    const contract = await pool.query(
      `SELECT c.*, p.id as payment_id, p.amount, p.payment_method
       FROM contracts c
       JOIN payments p ON c.id = p.contract_id
       WHERE c.id = $1 AND c.client_id = $2 AND p.status = 'escrow'`,
      [contractId, req.user.id]
    );

    if (contract.rows.length === 0) {
      return res.status(404).json({ error: 'Contract or escrow payment not found.' });
    }

    const { freelancer_id, amount, payment_id } = contract.rows[0];
    const freelancerAmount = amount * 0.90; // 10% platform commission deducted

    // Release payment in DB
    await pool.query(
      `UPDATE payments SET status = 'released', released_at = NOW() WHERE id = $1`,
      [payment_id]
    );

    // Update contract to completed
    await pool.query(
      `UPDATE contracts SET status = 'completed', completed_at = NOW() WHERE id = $1`,
      [contractId]
    );

    // Update freelancer total earned
    await pool.query(
      `UPDATE freelancer_profiles SET total_earned = total_earned + $1 WHERE user_id = $2`,
      [freelancerAmount, freelancer_id]
    );

    res.json({
      message: `Payment of $${freelancerAmount.toFixed(2)} released to freelancer.`,
      freelancer_amount: freelancerAmount,
      platform_fee: amount * 0.10
    });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════
// PAYPAL — Create order
// POST /api/payments/paypal/create-order
// ═══════════════════════════════════════════════════════════
exports.paypalCreateOrder = async (req, res, next) => {
  const { contract_id, amount } = req.body;

  if (!contract_id || !amount) {
    return res.status(400).json({ error: 'contract_id and amount are required.' });
  }

  try {
    const contract = await pool.query(
      'SELECT * FROM contracts WHERE id = $1 AND client_id = $2',
      [contract_id, req.user.id]
    );
    if (contract.rows.length === 0) {
      return res.status(404).json({ error: 'Contract not found.' });
    }

    const client = getPayPalClient();
    const request = new paypal.orders.OrdersCreateRequest();
    request.prefer('return=representation');
    request.requestBody({
      intent: 'CAPTURE',
      purchase_units: [{
        amount: {
          currency_code: 'USD',
          value: parseFloat(amount).toFixed(2)
        },
        description: `Taskfinity escrow - contract ${contract_id}`
      }],
      application_context: {
        return_url: `${process.env.CLIENT_URL}/payment-success.html`,
        cancel_url: `${process.env.CLIENT_URL}/payment-cancel.html`
      }
    });

    const order = await client.execute(request);

    // Record in DB
    await pool.query(
      `INSERT INTO payments (contract_id, payer_id, payee_id, amount, platform_fee, status, payment_method)
       VALUES ($1, $2, $3, $4, $5, 'escrow', 'paypal')`,
      [contract_id, req.user.id, contract.rows[0].freelancer_id, amount, amount * 0.05]
    );

    const approvalUrl = order.result.links.find(l => l.rel === 'approve').href;
    res.json({ orderId: order.result.id, approvalUrl });
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════
// PAYPAL — Capture order (after user approves)
// POST /api/payments/paypal/capture/:orderId
// ═══════════════════════════════════════════════════════════
exports.paypalCaptureOrder = async (req, res, next) => {
  try {
    const client = getPayPalClient();
    const request = new paypal.orders.OrdersCaptureRequest(req.params.orderId);
    request.requestBody({});
    const capture = await client.execute(request);

    if (capture.result.status === 'COMPLETED') {
      await pool.query(
        `UPDATE payments SET status = 'escrow' WHERE payment_method = 'paypal'
         AND created_at = (SELECT MAX(created_at) FROM payments WHERE payer_id = $1)`,
        [req.user.id]
      );
      res.json({ message: 'PayPal payment captured and held in escrow.', status: 'escrow' });
    } else {
      res.status(400).json({ error: 'PayPal payment not completed.' });
    }
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════
// MPESA STK PUSH — Initiate M-Pesa payment
// POST /api/payments/mpesa/stkpush
// ═══════════════════════════════════════════════════════════
exports.mpesaStkPush = async (req, res, next) => {
  const { phone, amount, contract_id } = req.body;

  if (!phone || !amount || !contract_id) {
    return res.status(400).json({ error: 'phone, amount and contract_id are required.' });
  }

  // Format phone: remove leading 0 or +254, add 254
  const formattedPhone = phone.replace(/^(\+?254|0)/, '254');

  try {
    const contract = await pool.query(
      'SELECT * FROM contracts WHERE id = $1 AND client_id = $2',
      [contract_id, req.user.id]
    );
    if (contract.rows.length === 0) {
      return res.status(404).json({ error: 'Contract not found.' });
    }

    const token = await getMpesaToken();
    const timestamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    const password = Buffer.from(
      `${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`
    ).toString('base64');

    const stkRes = await axios.post(
      'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest',
      {
        BusinessShortCode: process.env.MPESA_SHORTCODE,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerPayBillOnline',
        Amount: Math.round(amount),
        PartyA: formattedPhone,
        PartyB: process.env.MPESA_SHORTCODE,
        PhoneNumber: formattedPhone,
        CallBackURL: `${process.env.SERVER_URL}/api/payments/mpesa/callback`,
        AccountReference: `TF-${contract_id.slice(0, 8).toUpperCase()}`,
        TransactionDesc: 'Taskfinity Escrow Payment'
      },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (stkRes.data.ResponseCode === '0') {
      // Record pending payment
      await pool.query(
        `INSERT INTO payments (contract_id, payer_id, payee_id, amount, platform_fee, status, payment_method)
         VALUES ($1, $2, $3, $4, $5, 'escrow', 'mpesa')`,
        [contract_id, req.user.id, contract.rows[0].freelancer_id, amount, amount * 0.05]
      );

      res.json({
        message: 'STK push sent to your phone. Enter your M-Pesa PIN to complete.',
        checkoutRequestId: stkRes.data.CheckoutRequestID
      });
    } else {
      res.status(400).json({ error: 'M-Pesa STK push failed. Try again.' });
    }
  } catch (err) {
    next(err);
  }
};

// ═══════════════════════════════════════════════════════════
// MPESA — Callback (Safaricom calls this after payment)
// POST /api/payments/mpesa/callback
// ═══════════════════════════════════════════════════════════
exports.mpesaCallback = async (req, res) => {
  const callback = req.body.Body?.stkCallback;

  if (callback?.ResultCode === 0) {
    // Payment successful
    const amount = callback.CallbackMetadata?.Item?.find(i => i.Name === 'Amount')?.Value;
    const mpesaRef = callback.CallbackMetadata?.Item?.find(i => i.Name === 'MpesaReceiptNumber')?.Value;

    console.log(`✅ M-Pesa payment confirmed: ${mpesaRef} — KES ${amount}`);

    await pool.query(
      `UPDATE payments SET status = 'escrow'
       WHERE payment_method = 'mpesa' AND status = 'escrow'
       ORDER BY created_at DESC LIMIT 1`
    );
  } else {
    console.log(`❌ M-Pesa payment failed: ${callback?.ResultDesc}`);
  }

  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
};

// ═══════════════════════════════════════════════════════════
// GET PAYMENT STATUS for a contract
// GET /api/payments/contract/:contractId
// ═══════════════════════════════════════════════════════════
exports.getContractPayments = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT p.*, u.full_name AS payer_name
       FROM payments p
       JOIN users u ON p.payer_id = u.id
       WHERE p.contract_id = $1`,
      [req.params.contractId]
    );
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
};
