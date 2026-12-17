const express = require('express');
const router = express.Router();
const warningController = require('../controllers/warningController');
const { requireAdmin, requireStaff } = require('../middleware/auth');

// Staff routes
router.get('/my', requireStaff, warningController.getMyWarnings);
router.post('/:id/acknowledge', requireStaff, warningController.acknowledge);

// Admin routes
router.get('/', requireAdmin, warningController.listAdmin);
router.post('/', requireAdmin, warningController.create);
router.delete('/:id', requireAdmin, warningController.remove);

module.exports = router;
