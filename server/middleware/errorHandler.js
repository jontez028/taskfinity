// Global error handler
const errorHandler = (err, req, res, next) => {
  console.error('❌ Error:', err.stack);

  // PostgreSQL unique violation
  if (err.code === '23505') {
    return res.status(400).json({ error: 'That record already exists.' });
  }

  // PostgreSQL foreign key violation
  if (err.code === '23503') {
    return res.status(400).json({ error: 'Referenced record does not exist.' });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ error: 'Invalid token.' });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ error: 'Token expired. Please log in again.' });
  }

  res.status(err.status || 500).json({
    error: err.message || 'Something went wrong on the server.'
  });
};

// 404 handler
const notFound = (req, res) => {
  res.status(404).json({ error: `Route ${req.originalUrl} not found.` });
};

module.exports = { errorHandler, notFound };
