const { body, validationResult } = require('express-validator');

// ── Return validation errors ───────────────────────────────
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: errors.array()[0].msg // return first error only
    });
  }
  next();
};

// ── Sanitize string: trim + strip HTML tags ────────────────
const sanitizeString = (str) => {
  if (typeof str !== 'string') return str;
  return str
    .trim()
    .replace(/<[^>]*>/g, '')       // strip HTML tags
    .replace(/[<>'"`;]/g, '');     // strip dangerous chars
};

// ── Middleware: sanitize all body string fields ────────────
const sanitizeBody = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    for (const key of Object.keys(req.body)) {
      if (typeof req.body[key] === 'string') {
        req.body[key] = sanitizeString(req.body[key]);
      }
    }
  }
  next();
};

// ── Validation rule sets ───────────────────────────────────

const signupRules = [
  body('full_name')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Full name must be between 2 and 100 characters.')
    .matches(/^[a-zA-Z\s'-]+$/)
    .withMessage('Full name can only contain letters, spaces, hyphens and apostrophes.'),
  body('email')
    .isEmail()
    .withMessage('Please enter a valid email address.')
    .normalizeEmail(),
  body('password')
    .isLength({ min: 6, max: 100 })
    .withMessage('Password must be at least 6 characters.'),
  body('role')
    .isIn(['freelancer', 'client'])
    .withMessage('Role must be either freelancer or client.')
];

const loginRules = [
  body('email')
    .isEmail()
    .withMessage('Please enter a valid email address.')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required.')
];

const jobRules = [
  body('title')
    .trim()
    .isLength({ min: 5, max: 200 })
    .withMessage('Job title must be between 5 and 200 characters.'),
  body('description')
    .trim()
    .isLength({ min: 20 })
    .withMessage('Job description must be at least 20 characters.'),
  body('budget_type')
    .isIn(['fixed', 'hourly'])
    .withMessage('Budget type must be fixed or hourly.'),
  body('budget_min')
    .optional()
    .isFloat({ min: 1 })
    .withMessage('Minimum budget must be at least $1.'),
  body('budget_max')
    .optional()
    .isFloat({ min: 1 })
    .withMessage('Maximum budget must be at least $1.')
];

const applicationRules = [
  body('cover_letter')
    .trim()
    .isLength({ min: 50, max: 3000 })
    .withMessage('Cover letter must be between 50 and 3000 characters.'),
  body('proposed_rate')
    .optional()
    .isFloat({ min: 1 })
    .withMessage('Proposed rate must be at least $1.')
];

const messageRules = [
  body('content')
    .trim()
    .isLength({ min: 1, max: 2000 })
    .withMessage('Message must be between 1 and 2000 characters.')
];

const reviewRules = [
  body('rating')
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be between 1 and 5.'),
  body('comment')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Review comment cannot exceed 1000 characters.')
];

const passwordResetRules = [
  body('email')
    .isEmail()
    .withMessage('Please enter a valid email address.')
    .normalizeEmail()
];

const newPasswordRules = [
  body('password')
    .isLength({ min: 6, max: 100 })
    .withMessage('Password must be at least 6 characters.'),
  body('token')
    .notEmpty()
    .withMessage('Reset token is required.')
];

module.exports = {
  validate,
  sanitizeBody,
  signupRules,
  loginRules,
  jobRules,
  applicationRules,
  messageRules,
  reviewRules,
  passwordResetRules,
  newPasswordRules
};
