const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { requireAdmin } = require('../middleware/auth');

router.post('/admin-login', authController.adminLogin);
router.post('/staff-login', authController.staffLogin);
router.get('/me', authController.me);
router.get('/server-time', authController.getServerTime);
router.post('/change-admin-password', requireAdmin, authController.changeAdminPassword);

module.exports = router;
