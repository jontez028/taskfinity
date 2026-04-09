const express = require('express');
const router = express.Router();
const messagesController = require('../controllers/messagesController');
const { protect } = require('../middleware/auth');

router.use(protect); // All message routes require login

router.get('/conversations', messagesController.getConversations);
router.get('/unread/count', messagesController.getUnreadCount);
router.get('/:userId', messagesController.getMessages);
router.post('/:userId', messagesController.sendMessage);

module.exports = router;
