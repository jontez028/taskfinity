const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const { apiLimiter, paymentLimiter } = require('./middleware/rateLimiter');
const { sanitizeBody } = require('./middleware/sanitize');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();

// ── Stripe webhook needs raw body BEFORE json parser ───────
app.use('/api/payments/stripe/webhook', express.raw({ type: 'application/json' }));

// ── Security headers ───────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false // disabled so frontend can load from file://
}));

// ── CORS ───────────────────────────────────────────────────
app.use(cors({
  origin: process.env.CLIENT_URL || '*',
  credentials: true
}));

// ── Body parsing ───────────────────────────────────────────
app.use(express.json({ limit: '10kb' })); // prevent huge payload attacks
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// ── Global rate limit (all routes) ────────────────────────
app.use('/api/', apiLimiter);

// ── Global sanitize ────────────────────────────────────────
app.use(sanitizeBody);

// ── Routes ─────────────────────────────────────────────────
app.use('/api/auth',        require('./routes/auth'));
app.use('/api/jobs',        require('./routes/jobs'));
app.use('/api/freelancers', require('./routes/freelancers'));
app.use('/api/messages',    require('./routes/messages'));
app.use('/api/reviews',     require('./routes/reviews'));
app.use('/api/payments',    paymentLimiter, require('./routes/payments'));
app.use('/api/contracts',   require('./routes/contracts'));
app.use('/api/admin',       require('./routes/admin'));

// ── Health check ───────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Taskfinity API is running', version: '3.0', timestamp: new Date().toISOString() });
});

// ── Error handling ─────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

// ── Start ──────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🚀 Taskfinity server running on port ${PORT}`);
  console.log(`📡 API: http://localhost:${PORT}/api`);
  console.log(`🔒 Security: rate limiting + input sanitization active`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}\n`);
});
