const pool = require('../config/db');
const cloudinary = require('cloudinary').v2;
require('dotenv').config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const allowedExtensions = new Set(['pdf', 'doc', 'docx', 'png', 'jpg', 'jpeg', 'gif']);

exports.submitWork = async (req, res, next) => {
  const { contract_id, message, files = [] } = req.body;

  if (!contract_id) {
    return res.status(400).json({ error: 'Contract is required.' });
  }
  if (typeof message === 'string' && message.length > 5000) {
    return res.status(400).json({ error: 'Submission message is too long.' });
  }
  if (!Array.isArray(files) || files.length > 10) {
    return res.status(400).json({ error: 'A maximum of 10 files is allowed.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const contract = await client.query(
      `SELECT * FROM contracts
       WHERE id = $1 AND freelancer_id = $2 AND status = 'active'`,
      [contract_id, req.user.id]
    );
    if (!contract.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Active contract not found.' });
    }

    const fileNames = [];
    const fileUrls = [];
    for (const file of files) {
      if (!file?.base64 || typeof file.filename !== 'string') {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Invalid file payload.' });
      }
      const filename = file.filename.replace(/[^\w.\- ]/g, '').slice(0, 200);
      const ext = filename.split('.').pop()?.toLowerCase();
      if (!filename || !allowedExtensions.has(ext)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'File type not allowed.' });
      }
      if (!/^[A-Za-z0-9+/=\r\n]+$/.test(file.base64)) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Invalid file encoding.' });
      }
      const size = Buffer.byteLength(file.base64, 'base64');
      if (size > 5 * 1024 * 1024) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Each file must be 5MB or smaller.' });
      }

      const mime = ['png', 'jpg', 'jpeg', 'gif'].includes(ext)
        ? `image/${ext === 'jpg' ? 'jpeg' : ext}`
        : 'application/octet-stream';
      const upload = await cloudinary.uploader.upload(
        `data:${mime};base64,${file.base64}`,
        {
          resource_type: ['png', 'jpg', 'jpeg', 'gif'].includes(ext) ? 'image' : 'raw',
          public_id: `taskfinity/submissions/${req.user.id}_${Date.now()}_${filename}`,
          type: 'upload'
        }
      );
      fileNames.push(filename);
      fileUrls.push(upload.secure_url);
    }

    const result = await client.query(
      `INSERT INTO work_submissions
       (contract_id, freelancer_id, message, file_names, file_urls)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [contract_id, req.user.id, message || null, fileNames, fileUrls]
    );
    await client.query('COMMIT');
    res.status(201).json({ message: 'Work submitted.', submission: result.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

exports.getContractSubmissions = async (req, res, next) => {
  try {
    const contract = await pool.query(
      `SELECT id FROM contracts
       WHERE id = $1 AND (client_id = $2 OR freelancer_id = $2)`,
      [req.params.contractId, req.user.id]
    );
    if (!contract.rows.length) {
      return res.status(404).json({ error: 'Contract not found.' });
    }

    const result = await pool.query(
      `SELECT s.*, u.full_name AS freelancer_name
       FROM work_submissions s
       JOIN users u ON u.id = s.freelancer_id
       WHERE s.contract_id = $1
       ORDER BY s.submitted_at DESC`,
      [req.params.contractId]
    );
    res.json(result.rows);
  } catch (err) {
    next(err);
  }
};

exports.reviewSubmission = async (req, res, next) => {
  const { status, revision_notes } = req.body;
  if (!['approved', 'revision_requested'].includes(status)) {
    return res.status(400).json({ error: 'Invalid review status.' });
  }
  if (status === 'revision_requested' && (!revision_notes || revision_notes.trim().length > 5000)) {
    return res.status(400).json({ error: 'Revision notes are required and must be under 5000 characters.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const submission = await client.query(
      `SELECT s.*, c.client_id, c.freelancer_id
       FROM work_submissions s
       JOIN contracts c ON c.id = s.contract_id
       WHERE s.id = $1 AND c.client_id = $2`,
      [req.params.id, req.user.id]
    );
    if (!submission.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Submission not found.' });
    }

    await client.query(
      `UPDATE work_submissions
       SET status = $1, revision_notes = $2, reviewed_at = NOW()
       WHERE id = $3`,
      [status, status === 'revision_requested' ? revision_notes.trim() : null, req.params.id]
    );

    if (status === 'approved') {
      await client.query(
        `UPDATE contracts SET status = 'completed', completed_at = NOW()
         WHERE id = $1`,
        [submission.rows[0].contract_id]
      );
      await client.query(
        `UPDATE payments SET status = 'released', released_at = NOW()
         WHERE contract_id = $1 AND status = 'escrow'`,
        [submission.rows[0].contract_id]
      );
    }

    await client.query('COMMIT');
    res.json({
      message: status === 'approved'
        ? 'Work approved and payment released.'
        : 'Revision requested.'
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};
