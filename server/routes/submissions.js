const express = require('express');
const router = express.Router();
const submissionsController = require('../controllers/submissionsController');
const { protect, restrictTo } = require('../middleware/auth');

router.post('/', protect, restrictTo('freelancer'), submissionsController.submitWork);
router.get('/contract/:contractId', protect, submissionsController.getContractSubmissions);
router.put('/:id/review', protect, restrictTo('client'), submissionsController.reviewSubmission);

module.exports = router;
