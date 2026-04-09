const express = require('express');
const router = express.Router();
const contractsController = require('../controllers/contractsController');
const { protect, restrictTo } = require('../middleware/auth');

router.get('/my', protect, contractsController.getMyContracts);
router.get('/:id', protect, contractsController.getContract);
router.post('/', protect, restrictTo('client'), contractsController.createContract);

module.exports = router;
