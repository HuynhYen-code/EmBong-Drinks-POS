const express = require('express');
const router = express.Router();
const uploadController = require('../controllers/uploadController');
const { requireAdmin, requireStaffOrAdmin } = require('../middleware/auth');

router.post('/', requireAdmin, uploadController.uploadMiddleware, uploadController.uploadImage);
router.post('/shift', requireStaffOrAdmin, uploadController.uploadShiftMiddleware, uploadController.uploadImage);

module.exports = router;
