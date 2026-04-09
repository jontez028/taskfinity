// Add is_admin column first:
// ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT false;
// UPDATE users SET is_admin = true WHERE email = 'your@email.com';

const adminOnly = (req, res, next) => {
  if (!req.user || !req.user.is_admin) {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  next();
};

module.exports = adminOnly;
