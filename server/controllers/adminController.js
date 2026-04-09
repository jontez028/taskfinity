const pool = require('../config/db');

// Middleware: admin only
exports.requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  next();
};

// GET /api/admin/stats
exports.getStats = async (req, res, next) => {
  try {
    const [users, jobs, payments, applications, messages] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM users'),
      pool.query('SELECT COUNT(*) FROM jobs'),
      pool.query("SELECT COALESCE(SUM(amount),0) as total, COUNT(*) as count FROM payments WHERE status = 'released'"),
      pool.query('SELECT COUNT(*) FROM applications'),
      pool.query('SELECT COUNT(*) FROM messages'),
    ]);
    const freelancers = await pool.query("SELECT COUNT(*) FROM users WHERE role='freelancer'");
    const clients     = await pool.query("SELECT COUNT(*) FROM users WHERE role='client'");
    const openJobs    = await pool.query("SELECT COUNT(*) FROM jobs WHERE status='open'");
    const escrow      = await pool.query("SELECT COALESCE(SUM(amount),0) as total FROM payments WHERE status='escrow'");
    const thisMonth   = await pool.query("SELECT COUNT(*) FROM users WHERE created_at >= date_trunc('month', NOW())");

    res.json({
      total_users:       parseInt(users.rows[0].count),
      total_freelancers: parseInt(freelancers.rows[0].count),
      total_clients:     parseInt(clients.rows[0].count),
      new_this_month:    parseInt(thisMonth.rows[0].count),
      total_jobs:        parseInt(jobs.rows[0].count),
      open_jobs:         parseInt(openJobs.rows[0].count),
      total_applications:parseInt(applications.rows[0].count),
      total_messages:    parseInt(messages.rows[0].count),
      total_revenue:     parseFloat(payments.rows[0].total),
      total_payments:    parseInt(payments.rows[0].count),
      escrow_held:       parseFloat(escrow.rows[0].total),
    });
  } catch (err) { next(err); }
};

// GET /api/admin/users
exports.getUsers = async (req, res, next) => {
  const { role, search, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;
  try {
    let q = `SELECT u.id, u.full_name, u.email, u.role, u.is_verified, u.created_at,
                    fp.hourly_rate, fp.rating, fp.total_reviews, fp.total_earned, fp.country
             FROM users u LEFT JOIN freelancer_profiles fp ON u.id = fp.user_id WHERE 1=1`;
    const params = [];
    if (role)   { params.push(role);           q += ` AND u.role = $${params.length}`; }
    if (search) { params.push(`%${search}%`);  q += ` AND (u.full_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`; }
    q += ` ORDER BY u.created_at DESC LIMIT ${limit} OFFSET ${offset}`;
    const result = await pool.query(q, params);

    const countQ = q.replace(/SELECT[\s\S]+?FROM/, 'SELECT COUNT(*) FROM').replace(/ORDER BY[\s\S]+/, '');
    const total  = await pool.query(countQ.split('LIMIT')[0], params);

    res.json({ users: result.rows, total: parseInt(total.rows[0]?.count || 0), page: parseInt(page), limit: parseInt(limit) });
  } catch (err) { next(err); }
};

// PUT /api/admin/users/:id/verify
exports.verifyUser = async (req, res, next) => {
  try {
    await pool.query('UPDATE users SET is_verified = $1 WHERE id = $2', [req.body.verified, req.params.id]);
    res.json({ message: `User ${req.body.verified ? 'verified' : 'unverified'}.` });
  } catch (err) { next(err); }
};

// DELETE /api/admin/users/:id
exports.deleteUser = async (req, res, next) => {
  try {
    await pool.query('DELETE FROM users WHERE id = $1', [req.params.id]);
    res.json({ message: 'User deleted.' });
  } catch (err) { next(err); }
};

// GET /api/admin/jobs
exports.getJobs = async (req, res, next) => {
  const { status, search, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;
  try {
    let q = `SELECT j.*, u.full_name as client_name, u.email as client_email,
                    COUNT(a.id) as application_count
             FROM jobs j JOIN users u ON j.client_id = u.id
             LEFT JOIN applications a ON j.id = a.job_id WHERE 1=1`;
    const params = [];
    if (status) { params.push(status);        q += ` AND j.status = $${params.length}`; }
    if (search) { params.push(`%${search}%`); q += ` AND j.title ILIKE $${params.length}`; }
    q += ` GROUP BY j.id, u.full_name, u.email ORDER BY j.created_at DESC LIMIT ${limit} OFFSET ${offset}`;
    const result = await pool.query(q, params);
    res.json({ jobs: result.rows });
  } catch (err) { next(err); }
};

// DELETE /api/admin/jobs/:id
exports.deleteJob = async (req, res, next) => {
  try {
    await pool.query('DELETE FROM jobs WHERE id = $1', [req.params.id]);
    res.json({ message: 'Job deleted.' });
  } catch (err) { next(err); }
};

// GET /api/admin/payments
exports.getPayments = async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT p.*, c.full_name as client_name, f.full_name as freelancer_name, j.title as job_title
      FROM payments p
      JOIN users c ON p.payer_id = c.id
      JOIN users f ON p.payee_id = f.id
      LEFT JOIN contracts ct ON p.contract_id = ct.id
      LEFT JOIN jobs j ON ct.job_id = j.id
      ORDER BY p.created_at DESC LIMIT 100`);
    res.json(result.rows);
  } catch (err) { next(err); }
};
