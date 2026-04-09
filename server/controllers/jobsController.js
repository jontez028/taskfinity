const pool = require('../config/db');
const emailService = require('../services/emailService');

// ─────────────────────────────────────────
// GET /api/jobs  — Browse all open jobs
// ─────────────────────────────────────────
exports.getJobs = async (req, res, next) => {
  try {
    const { search, budget_type, skill } = req.query;

    let query = `
      SELECT j.*,
             u.full_name AS client_name,
             COUNT(a.id) AS application_count
      FROM jobs j
      JOIN users u ON j.client_id = u.id
      LEFT JOIN applications a ON j.id = a.job_id
      WHERE j.status = 'open'
    `;
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      query += ` AND (j.title ILIKE $${params.length} OR j.description ILIKE $${params.length})`;
    }

    if (budget_type) {
      params.push(budget_type);
      query += ` AND j.budget_type = $${params.length}`;
    }

    if (skill) {
      params.push(skill);
      query += ` AND $${params.length} = ANY(j.skills_required)`;
    }

    query += ` GROUP BY j.id, u.full_name ORDER BY j.created_at DESC`;

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// GET /api/jobs/:id  — Get a single job
// ─────────────────────────────────────────
exports.getJob = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT j.*,
              u.full_name AS client_name,
              u.email AS client_email,
              u.avatar_url AS client_avatar,
              COUNT(a.id) AS application_count
       FROM jobs j
       JOIN users u ON j.client_id = u.id
       LEFT JOIN applications a ON j.id = a.job_id
       WHERE j.id = $1
       GROUP BY j.id, u.full_name, u.email, u.avatar_url`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found.' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// POST /api/jobs  — Post a new job (client only)
// ─────────────────────────────────────────
exports.createJob = async (req, res, next) => {
  const {
    title, description, budget_min, budget_max,
    budget_type, skills_required, deadline
  } = req.body;

  if (!title || !description || !budget_type) {
    return res.status(400).json({ error: 'Title, description and budget type are required.' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO jobs
        (client_id, title, description, budget_min, budget_max,
         budget_type, skills_required, deadline)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        req.user.id, title, description,
        budget_min || null, budget_max || null,
        budget_type, skills_required || [], deadline || null
      ]
    );

    res.status(201).json({
      message: 'Job posted successfully!',
      job: result.rows[0]
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// PUT /api/jobs/:id  — Update a job (owner only)
// ─────────────────────────────────────────
exports.updateJob = async (req, res, next) => {
  try {
    const job = await pool.query('SELECT client_id FROM jobs WHERE id = $1', [req.params.id]);

    if (job.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found.' });
    }

    if (job.rows[0].client_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only edit your own jobs.' });
    }

    const { title, description, budget_min, budget_max, status, deadline } = req.body;

    const result = await pool.query(
      `UPDATE jobs SET
        title = COALESCE($1, title),
        description = COALESCE($2, description),
        budget_min = COALESCE($3, budget_min),
        budget_max = COALESCE($4, budget_max),
        status = COALESCE($5, status),
        deadline = COALESCE($6, deadline)
       WHERE id = $7 RETURNING *`,
      [title, description, budget_min, budget_max, status, deadline, req.params.id]
    );

    res.json({ message: 'Job updated.', job: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// DELETE /api/jobs/:id  — Delete a job (owner only)
// ─────────────────────────────────────────
exports.deleteJob = async (req, res, next) => {
  try {
    const job = await pool.query('SELECT client_id FROM jobs WHERE id = $1', [req.params.id]);

    if (job.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found.' });
    }

    if (job.rows[0].client_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own jobs.' });
    }

    await pool.query('DELETE FROM jobs WHERE id = $1', [req.params.id]);
    res.json({ message: 'Job deleted successfully.' });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// POST /api/jobs/:id/apply  — Apply to a job (freelancer only)
// ─────────────────────────────────────────
exports.applyToJob = async (req, res, next) => {
  const { cover_letter, proposed_rate } = req.body;

  if (!cover_letter) {
    return res.status(400).json({ error: 'Cover letter is required.' });
  }

  try {
    // Check job exists and is open
    const job = await pool.query(
      'SELECT id, status, client_id FROM jobs WHERE id = $1',
      [req.params.id]
    );

    if (job.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found.' });
    }

    if (job.rows[0].status !== 'open') {
      return res.status(400).json({ error: 'This job is no longer accepting applications.' });
    }

    if (job.rows[0].client_id === req.user.id) {
      return res.status(400).json({ error: 'You cannot apply to your own job.' });
    }

    const result = await pool.query(
      `INSERT INTO applications (job_id, freelancer_id, cover_letter, proposed_rate)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.params.id, req.user.id, cover_letter, proposed_rate || null]
    );

    res.status(201).json({
      message: 'Application submitted successfully!',
      application: result.rows[0]
    });

    // Notify client by email (non-blocking)
    try {
      const clientRes = await pool.query('SELECT full_name, email FROM users WHERE id = $1', [job.rows[0].client_id]);
      const freelancerRes = await pool.query('SELECT full_name FROM users WHERE id = $1', [req.user.id]);
      if (clientRes.rows[0] && freelancerRes.rows[0]) {
        emailService.sendNewApplicationEmail(
          clientRes.rows[0],
          freelancerRes.rows[0],
          { title: job.rows[0].title || 'Your job' }
        ).catch(console.error);
      }
    } catch (e) { /* email errors are non-fatal */ }
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'You have already applied to this job.' });
    }
    next(err);
  }
};

// ─────────────────────────────────────────
// GET /api/jobs/:id/applications  — Get all applications for a job (client only)
// ─────────────────────────────────────────
exports.getApplications = async (req, res, next) => {
  try {
    const job = await pool.query('SELECT client_id FROM jobs WHERE id = $1', [req.params.id]);

    if (job.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found.' });
    }

    if (job.rows[0].client_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const result = await pool.query(
      `SELECT a.*,
              u.full_name AS freelancer_name,
              u.email AS freelancer_email,
              u.avatar_url,
              fp.rating, fp.total_reviews, fp.skills, fp.hourly_rate, fp.country
       FROM applications a
       JOIN users u ON a.freelancer_id = u.id
       LEFT JOIN freelancer_profiles fp ON u.id = fp.user_id
       WHERE a.job_id = $1
       ORDER BY a.created_at DESC`,
      [req.params.id]
    );

    res.json(result.rows);
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// PUT /api/jobs/:id/applications/:appId  — Accept or reject an application
// ─────────────────────────────────────────
exports.updateApplication = async (req, res, next) => {
  const { status } = req.body;

  if (!['accepted', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be accepted or rejected.' });
  }

  try {
    const result = await pool.query(
      `UPDATE applications SET status = $1
       WHERE id = $2 AND job_id = $3
       RETURNING *`,
      [status, req.params.appId, req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    // If accepted, update job status to in_progress
    if (status === 'accepted') {
      await pool.query(
        "UPDATE jobs SET status = 'in_progress' WHERE id = $1",
        [req.params.id]
      );
    }

    res.json({
      message: `Application ${status}.`,
      application: result.rows[0]
    });

    // Send email notification to freelancer (non-blocking)
    try {
      const freelancerRes = await pool.query('SELECT full_name, email FROM users WHERE id = $1', [result.rows[0].freelancer_id]);
      const jobRes = await pool.query('SELECT title, client_id FROM jobs WHERE id = $1', [req.params.id]);
      const clientRes = await pool.query('SELECT full_name FROM users WHERE id = $1', [jobRes.rows[0]?.client_id]);
      if (freelancerRes.rows[0] && jobRes.rows[0]) {
        if (status === 'accepted') {
          emailService.sendApplicationAcceptedEmail(
            freelancerRes.rows[0],
            clientRes.rows[0],
            jobRes.rows[0]
          ).catch(console.error);
        } else {
          emailService.sendApplicationRejectedEmail(
            freelancerRes.rows[0],
            jobRes.rows[0]
          ).catch(console.error);
        }
      }
    } catch (e) { /* email errors are non-fatal */ }
  } catch (err) {
    next(err);
  }
};
