const pool = require('../config/db');
const placeholderFreelancerNames = new Set([
  'doe',
  'john doe',
  'jane doe',
  'test',
  'test user',
  'demo',
  'demo user'
]);

// ─────────────────────────────────────────
// GET /api/freelancers  — Browse all freelancers
// ─────────────────────────────────────────
exports.getFreelancers = async (req, res, next) => {
  try {
    const { skill, country, min_rate, max_rate, search } = req.query;

    let query = `
      SELECT u.id, u.full_name, u.email, u.avatar_url, u.is_verified,
             fp.bio, fp.hourly_rate, fp.skills, fp.country, fp.city,
             fp.availability, fp.rating, fp.total_reviews,
             fp.total_earned, fp.portfolio_url
      FROM users u
      JOIN freelancer_profiles fp ON u.id = fp.user_id
      WHERE u.role = 'freelancer'
    `;
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      query += ` AND (u.full_name ILIKE $${params.length} OR fp.bio ILIKE $${params.length})`;
    }

    if (skill) {
      params.push(skill);
      query += ` AND $${params.length} = ANY(fp.skills)`;
    }

    if (country) {
      params.push(`%${country}%`);
      query += ` AND fp.country ILIKE $${params.length}`;
    }

    if (min_rate) {
      params.push(min_rate);
      query += ` AND fp.hourly_rate >= $${params.length}`;
    }

    if (max_rate) {
      params.push(max_rate);
      query += ` AND fp.hourly_rate <= $${params.length}`;
    }

    query += ` ORDER BY fp.rating DESC, fp.total_reviews DESC`;

    const result = await pool.query(query, params);
    res.json(result.rows.filter(freelancer =>
      !placeholderFreelancerNames.has(freelancer.full_name.trim().replace(/\s+/g, ' ').toLowerCase())
    ));
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// GET /api/freelancers/:id  — Get single freelancer profile
// ─────────────────────────────────────────
exports.getFreelancer = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.avatar_url, u.is_verified, u.created_at,
              fp.bio, fp.hourly_rate, fp.skills, fp.country, fp.city,
              fp.availability, fp.rating, fp.total_reviews,
              fp.total_earned, fp.portfolio_url
       FROM users u
       JOIN freelancer_profiles fp ON u.id = fp.user_id
       WHERE u.id = $1 AND u.role = 'freelancer'`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Freelancer not found.' });
    }

    // Get their reviews
    const reviews = await pool.query(
      `SELECT r.*, u.full_name AS reviewer_name, u.avatar_url AS reviewer_avatar
       FROM reviews r
       JOIN users u ON r.reviewer_id = u.id
       WHERE r.reviewee_id = $1
       ORDER BY r.created_at DESC
       LIMIT 10`,
      [req.params.id]
    );

    res.json({
      ...result.rows[0],
      reviews: reviews.rows
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// PUT /api/freelancers/profile  — Update own profile (freelancer only)
// ─────────────────────────────────────────
exports.updateProfile = async (req, res, next) => {
  const {
    bio, hourly_rate, skills, country,
    city, portfolio_url, availability
  } = req.body;

  try {
    // Update user full_name if provided
    if (req.body.full_name) {
      await pool.query(
        'UPDATE users SET full_name = $1 WHERE id = $2',
        [req.body.full_name, req.user.id]
      );
    }

    const result = await pool.query(
      `UPDATE freelancer_profiles SET
        bio = COALESCE($1, bio),
        hourly_rate = COALESCE($2, hourly_rate),
        skills = COALESCE($3, skills),
        country = COALESCE($4, country),
        city = COALESCE($5, city),
        portfolio_url = COALESCE($6, portfolio_url),
        availability = COALESCE($7, availability)
       WHERE user_id = $8
       RETURNING *`,
      [bio, hourly_rate, skills, country, city, portfolio_url, availability, req.user.id]
    );

    res.json({
      message: 'Profile updated successfully.',
      profile: result.rows[0]
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// GET /api/freelancers/my-applications  — Get freelancer's own applications
// ─────────────────────────────────────────
exports.getMyApplications = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT a.*,
              j.title AS job_title,
              j.budget_min, j.budget_max, j.budget_type, j.status AS job_status,
              u.full_name AS client_name
       FROM applications a
       JOIN jobs j ON a.job_id = j.id
       JOIN users u ON j.client_id = u.id
       WHERE a.freelancer_id = $1
       ORDER BY a.created_at DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (err) {
    next(err);
  }
};
