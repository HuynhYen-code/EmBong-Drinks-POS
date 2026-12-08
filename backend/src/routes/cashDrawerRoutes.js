const express = require('express');
const router = express.Router();
const cashDrawerController = require('../controllers/cashDrawerController');
const { requireAdmin } = require('../middleware/auth');

router.get('/', requireAdmin, cashDrawerController.getSummary);
router.post('/initial', requireAdmin, cashDrawerController.setInitialCash);
router.post('/close', requireAdmin, cashDrawerController.closeShift);

module.exports = router;
