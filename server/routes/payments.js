const express = require('express');
const router = express.Router();
const paymentsController = require('../controllers/paymentsController');
const { protect, restrictTo } = require('../middleware/auth');

// Stripe
router.post('/stripe/create-intent', protect, restrictTo('client'), paymentsController.stripeCreateIntent);
router.post('/stripe/webhook', express.raw({ type: 'application/json' }), paymentsController.stripeWebhook);

// PayPal
router.post('/paypal/create-order', protect, restrictTo('client'), paymentsController.paypalCreateOrder);
router.post('/paypal/capture/:orderId', protect, paymentsController.paypalCaptureOrder);

// MPESA
router.post('/mpesa/stkpush', protect, restrictTo('client'), paymentsController.mpesaStkPush);
router.post('/mpesa/callback', paymentsController.mpesaCallback); // public — Safaricom calls this

// Release escrow
router.post('/release/:contractId', protect, restrictTo('client'), paymentsController.releasePayment);

// Get payment status
router.get('/contract/:contractId', protect, paymentsController.getContractPayments);

module.exports = router;
