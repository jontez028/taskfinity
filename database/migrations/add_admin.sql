-- Run this in psql after connecting to taskfinity
-- \c taskfinity

-- Add admin flag to users
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT false;

-- Make yourself admin (replace with your email)
-- UPDATE users SET is_admin = true WHERE email = 'your@email.com';

-- Index for admin lookups
CREATE INDEX IF NOT EXISTS idx_users_admin ON users(is_admin) WHERE is_admin = true;
