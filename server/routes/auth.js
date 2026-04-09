const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const pwResetController = require('../controllers/passwordResetController');
const { protect } = require('../middleware/auth');
const { authLimiter, emailLimiter } = require('../middleware/rateLimiter');
const { validate, sanitizeBody, authRules } = require('../middleware/sanitize');

router.post('/signup',   authLimiter, sanitizeBody, authRules.signup,       validate, authController.signup);
router.post('/login',    authLimiter, sanitizeBody, authRules.login,        validate, authController.login);
router.get('/me',        protect, authController.getMe);
router.put('/update-password', protect, sanitizeBody, authController.updatePassword);

// Password reset
router.post('/forgot-password',  emailLimiter, sanitizeBody, authRules.resetRequest,  validate, pwResetController.requestReset);
router.post('/reset-password',   sanitizeBody, authRules.resetPassword, validate, pwResetController.resetPassword);
router.get('/verify-reset-token/:token', pwResetController.verifyToken);

module.exports = router;
