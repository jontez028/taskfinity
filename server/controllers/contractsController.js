const pool = require('../config/db');

// ─────────────────────────────────────────
// POST /api/contracts — Create a contract
// ─────────────────────────────────────────
exports.createContract = async (req, res, next) => {
  const { job_id, freelancer_id, agreed_amount } = req.body;

  if (!job_id || !freelancer_id || !agreed_amount) {
    return res.status(400).json({ error: 'job_id, freelancer_id and agreed_amount are required.' });
  }

  try {
    // Verify this client owns the job
    const job = await pool.query(
      'SELECT * FROM jobs WHERE id = $1 AND client_id = $2',
      [job_id, req.user.id]
    );
    if (job.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found.' });
    }

    // Verify the freelancer applied and was accepted
    const application = await pool.query(
      `SELECT * FROM applications WHERE job_id = $1 AND freelancer_id = $2`,
      [job_id, freelancer_id]
    );
    if (application.rows.length === 0) {
      return res.status(400).json({ error: 'No application found for this freelancer.' });
    }

    // Create the contract
    const result = await pool.query(
      `INSERT INTO contracts (job_id, client_id, freelancer_id, agreed_amount)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [job_id, req.user.id, freelancer_id, agreed_amount]
    );

    // Update job status
    await pool.query(
      `UPDATE jobs SET status = 'in_progress' WHERE id = $1`,
      [job_id]
    );

    res.status(201).json({
      message: 'Contract created. Proceed to payment to fund escrow.',
      contract: result.rows[0]
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// GET /api/contracts/my — Get my contracts
// ─────────────────────────────────────────
exports.getMyContracts = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT c.*,
              j.title AS job_title,
              client.full_name AS client_name,
              freelancer.full_name AS freelancer_name,
              p.status AS payment_status,
              p.amount AS payment_amount,
              p.payment_method
       FROM contracts c
       JOIN jobs j ON c.job_id = j.id
       JOIN users client ON c.client_id = client.id
       JOIN users freelancer ON c.freelancer_id = freelancer.id
       LEFT JOIN payments p ON c.id = p.contract_id
       WHERE c.client_id = $1 OR c.freelancer_id = $1
       ORDER BY c.started_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// GET /api/contracts/:id — Get single contract
// ─────────────────────────────────────────
exports.getContract = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT c.*,
              j.title AS job_title,
              j.description AS job_description,
              client.full_name AS client_name,
              freelancer.full_name AS freelancer_name,
              p.status AS payment_status,
              p.payment_method,
              p.created_at AS payment_date
       FROM contracts c
       JOIN jobs j ON c.job_id = j.id
       JOIN users client ON c.client_id = client.id
       JOIN users freelancer ON c.freelancer_id = freelancer.id
       LEFT JOIN payments p ON c.id = p.contract_id
       WHERE c.id = $1 AND (c.client_id = $2 OR c.freelancer_id = $2)`,
      [req.params.id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Contract not found.' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
};
