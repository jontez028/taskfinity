const pool = require('../config/db');

// ─────────────────────────────────────────
// POST /api/reviews  — Leave a review after contract completion
// ─────────────────────────────────────────
exports.createReview = async (req, res, next) => {
  const { contract_id, reviewee_id, rating, comment } = req.body;

  if (!contract_id || !reviewee_id || !rating) {
    return res.status(400).json({ error: 'contract_id, reviewee_id and rating are required.' });
  }

  if (rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Rating must be between 1 and 5.' });
  }

  try {
    // Verify the contract involves this user
    const contract = await pool.query(
      `SELECT * FROM contracts WHERE id = $1
       AND (client_id = $2 OR freelancer_id = $2)
       AND status = 'completed'`,
      [contract_id, req.user.id]
    );

    if (contract.rows.length === 0) {
      return res.status(403).json({ error: 'You can only review completed contracts you were part of.' });
    }

    const result = await pool.query(
      `INSERT INTO reviews (contract_id, reviewer_id, reviewee_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [contract_id, req.user.id, reviewee_id, rating, comment || null]
    );

    // Update freelancer average rating
    await pool.query(
      `UPDATE freelancer_profiles SET
        rating = (
          SELECT ROUND(AVG(r.rating)::numeric, 2)
          FROM reviews r WHERE r.reviewee_id = $1
        ),
        total_reviews = (
          SELECT COUNT(*) FROM reviews WHERE reviewee_id = $1
        )
       WHERE user_id = $1`,
      [reviewee_id]
    );

    res.status(201).json({
      message: 'Review submitted. Thank you!',
      review: result.rows[0]
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'You have already reviewed this contract.' });
    }
    next(err);
  }
};

// ─────────────────────────────────────────
// GET /api/reviews/user/:userId  — Get all reviews for a user
// ─────────────────────────────────────────
exports.getUserReviews = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT r.*,
              u.full_name AS reviewer_name,
              u.avatar_url AS reviewer_avatar
       FROM reviews r
       JOIN users u ON r.reviewer_id = u.id
       WHERE r.reviewee_id = $1
       ORDER BY r.created_at DESC`,
      [req.params.userId]
    );

    res.json(result.rows);
  } catch (err) {
    next(err);
  }
};
