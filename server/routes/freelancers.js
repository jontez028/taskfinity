const express = require('express');
const router = express.Router();
const freelancerController = require('../controllers/freelancerController');
const { protect, restrictTo } = require('../middleware/auth');

router.get('/', freelancerController.getFreelancers);
router.get('/my-applications', protect, restrictTo('freelancer'), freelancerController.getMyApplications);
router.get('/:id', freelancerController.getFreelancer);
router.put('/profile', protect, restrictTo('freelancer'), freelancerController.updateProfile);

module.exports = router;
