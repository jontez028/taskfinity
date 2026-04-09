const pool = require('../config/db');

// ─────────────────────────────────────────
// GET /api/messages/conversations  — Get all conversations for current user
// ─────────────────────────────────────────
exports.getConversations = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT ON (other_user.id)
              other_user.id AS user_id,
              other_user.full_name,
              other_user.avatar_url,
              m.content AS last_message,
              m.created_at AS last_message_at,
              COUNT(unread.id) AS unread_count
       FROM messages m
       JOIN users other_user ON (
         CASE WHEN m.sender_id = $1 THEN m.receiver_id ELSE m.sender_id END = other_user.id
       )
       LEFT JOIN messages unread ON (
         unread.receiver_id = $1 AND
         unread.sender_id = other_user.id AND
         unread.is_read = false
       )
       WHERE m.sender_id = $1 OR m.receiver_id = $1
       GROUP BY other_user.id, other_user.full_name, other_user.avatar_url,
                m.content, m.created_at
       ORDER BY other_user.id, m.created_at DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// GET /api/messages/:userId  — Get messages with a specific user
// ─────────────────────────────────────────
exports.getMessages = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT m.*,
              sender.full_name AS sender_name,
              sender.avatar_url AS sender_avatar
       FROM messages m
       JOIN users sender ON m.sender_id = sender.id
       WHERE (m.sender_id = $1 AND m.receiver_id = $2)
          OR (m.sender_id = $2 AND m.receiver_id = $1)
       ORDER BY m.created_at ASC`,
      [req.user.id, req.params.userId]
    );

    // Mark messages as read
    await pool.query(
      `UPDATE messages SET is_read = true
       WHERE receiver_id = $1 AND sender_id = $2 AND is_read = false`,
      [req.user.id, req.params.userId]
    );

    res.json(result.rows);
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// POST /api/messages/:userId  — Send a message
// ─────────────────────────────────────────
exports.sendMessage = async (req, res, next) => {
  const { content, job_id } = req.body;

  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Message content is required.' });
  }

  if (req.params.userId === req.user.id) {
    return res.status(400).json({ error: 'You cannot message yourself.' });
  }

  try {
    // Verify receiver exists
    const receiver = await pool.query(
      'SELECT id FROM users WHERE id = $1',
      [req.params.userId]
    );

    if (receiver.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const result = await pool.query(
      `INSERT INTO messages (sender_id, receiver_id, content, job_id)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.user.id, req.params.userId, content.trim(), job_id || null]
    );

    res.status(201).json({
      message: 'Message sent.',
      data: result.rows[0]
    });
  } catch (err) {
    next(err);
  }
};

// ─────────────────────────────────────────
// GET /api/messages/unread/count  — Get unread message count
// ─────────────────────────────────────────
exports.getUnreadCount = async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT COUNT(*) FROM messages WHERE receiver_id = $1 AND is_read = false',
      [req.user.id]
    );

    res.json({ unread_count: parseInt(result.rows[0].count) });
  } catch (err) {
    next(err);
  }
};
