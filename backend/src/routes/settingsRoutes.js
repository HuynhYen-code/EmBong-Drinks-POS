const express = require('express');
const router = express.Router();
const settingsController = require('../controllers/settingsController');
const { requireAdmin } = require('../middleware/auth');

router.get('/', settingsController.getSettings);
router.get('/admin', requireAdmin, settingsController.getAdminSettings);
router.post('/', requireAdmin, settingsController.updateSettings);

module.exports = router;
