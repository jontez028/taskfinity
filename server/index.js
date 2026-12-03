const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const { apiLimiter, paymentLimiter } = require('./middleware/rateLimiter');
const { sanitizeBody } = require('./middleware/sanitize');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();
app.set('trust proxy', 1);

// Stripe webhook needs raw body BEFORE json parser
app.use('/api/payments/stripe/webhook', express.raw({ type: 'application/json' }));

// Security
app.use(helmet({ contentSecurityPolicy: false }));

// CORS — allow both local and production frontend
app.use(cors({
  origin: [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'https://taskfinity.vercel.app',
    process.env.CLIENT_URL
  ].filter(Boolean),
  credentials: true
}));

// Body parsing — increase limit for file uploads (base64)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Global rate limit
app.use('/api/', apiLimiter);

// Global sanitize
app.use(sanitizeBody);

// Routes
app.use('/api/auth',        require('./routes/auth'));
app.use('/api/jobs',        require('./routes/jobs'));
app.use('/api/freelancers', require('./routes/freelancers'));
app.use('/api/messages',    require('./routes/messages'));
app.use('/api/reviews',     require('./routes/reviews'));
app.use('/api/payments',    paymentLimiter, require('./routes/payments'));
app.use('/api/contracts',   require('./routes/contracts'));
app.use('/api/submissions', require('./routes/submissions'));
app.use('/api/admin',       require('./routes/admin'));
app.use('/api/upload',      require('./routes/upload'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Taskfinity API is running', version: '3.1', timestamp: new Date().toISOString() });
});

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`\n🚀 Taskfinity server running on port ${PORT}`);
  console.log(`📡 API: http://localhost:${PORT}/api`);
  console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}\n`);
});
