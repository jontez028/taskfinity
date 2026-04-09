const { body, param, query, validationResult } = require('express-validator');

// Returns validation errors as JSON
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg });
  }
  next();
};

// Strip dangerous characters from all string fields on req.body
const sanitizeBody = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    for (const key of Object.keys(req.body)) {
      if (typeof req.body[key] === 'string') {
        req.body[key] = req.body[key]
          .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
          .replace(/javascript:/gi, '')
          .trim();
      }
    }
  }
  next();
};

// Validation rule sets
const authRules = {
  signup: [
    body('full_name').trim().notEmpty().withMessage('Full name is required.')
      .isLength({ max: 100 }).withMessage('Name too long.'),
    body('email').trim().isEmail().withMessage('Please enter a valid email address.')
      .normalizeEmail(),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters.'),
    body('role').isIn(['freelancer', 'client']).withMessage('Role must be freelancer or client.')
  ],
  login: [
    body('email').trim().isEmail().withMessage('Please enter a valid email address.').normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required.')
  ],
  resetRequest: [
    body('email').trim().isEmail().withMessage('Please enter a valid email address.').normalizeEmail()
  ],
  resetPassword: [
    body('token').notEmpty().withMessage('Reset token is required.'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters.')
  ]
};

const jobRules = {
  create: [
    body('title').trim().notEmpty().withMessage('Job title is required.')
      .isLength({ max: 200 }).withMessage('Title must be under 200 characters.'),
    body('description').trim().notEmpty().withMessage('Description is required.'),
    body('budget_type').isIn(['fixed', 'hourly']).withMessage('Budget type must be fixed or hourly.'),
    body('budget_min').optional().isNumeric().withMessage('Budget must be a number.'),
    body('budget_max').optional().isNumeric().withMessage('Budget must be a number.')
  ]
};

const applicationRules = {
  apply: [
    body('cover_letter').trim().notEmpty().withMessage('Cover letter is required.')
      .isLength({ min: 50 }).withMessage('Cover letter must be at least 50 characters.'),
    body('proposed_rate').optional().isNumeric().withMessage('Rate must be a number.')
  ]
};

module.exports = { validate, sanitizeBody, authRules, jobRules, applicationRules };
