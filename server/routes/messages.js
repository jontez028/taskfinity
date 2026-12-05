const express = require('express');
const router = express.Router();
const messagesController = require('../controllers/messagesController');
const { protect } = require('../middleware/auth');
const { messageReadLimiter } = require('../middleware/rateLimiter');

router.get('/conversations', protect, messagesController.getConversations);
router.get('/unread/count', protect, messagesController.getUnreadCount);
router.get('/:userId', messageReadLimiter, protect, messagesController.getMessages);
router.post('/:userId', protect, messagesController.sendMessage);

module.exports = router;
