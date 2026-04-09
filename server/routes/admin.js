const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { protect } = require('../middleware/auth');

router.use(protect, adminController.requireAdmin);

router.get('/stats',             adminController.getStats);
router.get('/users',             adminController.getUsers);
router.put('/users/:id/verify',  adminController.verifyUser);
router.delete('/users/:id',      adminController.deleteUser);
router.get('/jobs',              adminController.getJobs);
router.delete('/jobs/:id',       adminController.deleteJob);
router.get('/payments',          adminController.getPayments);

module.exports = router;
