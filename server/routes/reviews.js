const express = require('express');
const router = express.Router();
const reviewsController = require('../controllers/reviewsController');
const { protect } = require('../middleware/auth');

router.get('/user/:userId', reviewsController.getUserReviews);
router.post('/', protect, reviewsController.createReview);

module.exports = router;
