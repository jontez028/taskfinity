const cloudinary = require('cloudinary').v2;
const pool = require('../config/db');
require('dotenv').config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

// POST /api/upload/file
// Accepts base64 file from frontend
exports.uploadFile = async (req, res, next) => {
  const { file, filename, type } = req.body;

  if (!file) return res.status(400).json({ error: 'No file provided.' });

  // Validate file type
  const allowedTypes = ['pdf', 'doc', 'docx', 'png', 'jpg', 'jpeg', 'gif'];
  const ext = filename?.split('.').pop()?.toLowerCase();
  if (!allowedTypes.includes(ext)) {
    return res.status(400).json({ error: 'File type not allowed. Use PDF, DOC, DOCX, or images.' });
  }

  // Check file size (max 5MB)
  const sizeInBytes = Buffer.byteLength(file, 'base64');
  if (sizeInBytes > 5 * 1024 * 1024) {
    return res.status(400).json({ error: 'File too large. Maximum size is 5MB.' });
  }

  try {
    const resourceType = ['png','jpg','jpeg','gif'].includes(ext) ? 'image' : 'raw';

    const result = await cloudinary.uploader.upload(
      `data:application/octet-stream;base64,${file}`,
      {
        resource_type: resourceType,
        public_id: `taskfinity/${type}/${req.user.id}_${Date.now()}_${filename}`,
        use_filename: true,
        unique_filename: true
      }
    );

    res.json({
      url: result.secure_url,
      public_id: result.public_id,
      filename: filename,
      size: sizeInBytes,
      type: ext
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/upload/avatar
exports.uploadAvatar = async (req, res, next) => {
  const { file } = req.body;
  if (!file) return res.status(400).json({ error: 'No image provided.' });

  try {
    const result = await cloudinary.uploader.upload(
      `data:image/jpeg;base64,${file}`,
      {
        resource_type: 'image',
        public_id: `taskfinity/avatars/${req.user.id}`,
        overwrite: true,
        transformation: [
          { width: 200, height: 200, crop: 'fill', gravity: 'face' }
        ]
      }
    );

    // Update user avatar in DB
    await pool.query(
      'UPDATE users SET avatar_url = $1 WHERE id = $2',
      [result.secure_url, req.user.id]
    );

    res.json({ url: result.secure_url });
  } catch (err) {
    next(err);
  }
};
