const express = require('express');
const router = express.Router();
const jobsController = require('../controllers/jobsController');
const { protect, restrictTo } = require('../middleware/auth');
const { apiLimiter } = require('../middleware/rateLimiter');
const { validate, sanitizeBody, jobRules, applicationRules } = require('../middleware/validation');

router.get('/', apiLimiter, jobsController.getJobs);
router.get('/:id', jobsController.getJob);
router.post('/', protect, restrictTo('client'), sanitizeBody, jobRules, validate, jobsController.createJob);
router.put('/:id', protect, restrictTo('client'), sanitizeBody, jobsController.updateJob);
router.delete('/:id', protect, restrictTo('client'), jobsController.deleteJob);
router.post('/:id/apply', protect, restrictTo('freelancer'), sanitizeBody, applicationRules, validate, jobsController.applyToJob);
router.get('/:id/applications', protect, restrictTo('client'), jobsController.getApplications);
router.put('/:id/applications/:appId', protect, restrictTo('client'), jobsController.updateApplication);

module.exports = router;
