const rateLimit = require('express-rate-limit');

const messageReadPath = /^\/api\/messages\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 100,
  standardHeaders: true, legacyHeaders: false,
  skip: req => req.method === 'GET' && messageReadPath.test(req.originalUrl.split('?')[0]),
  message: { error: 'Too many requests. Please try again in 15 minutes.' }
});

const messageReadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 400,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many message refreshes. Please wait before trying again.' }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, max: 10,
  standardHeaders: true, legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: 'Too many login attempts. Please wait 15 minutes before trying again.' }
});

const paymentLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, max: 20,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many payment requests. Please try again in an hour.' }
});

const emailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, max: 5,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many requests. Please wait an hour before requesting again.' }
});

module.exports = { apiLimiter, authLimiter, paymentLimiter, emailLimiter, messageReadLimiter };
