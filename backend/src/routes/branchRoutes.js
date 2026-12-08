const express = require('express');
const router = express.Router();
const branchController = require('../controllers/branchController');
const { requireAdmin } = require('../middleware/auth');

router.get('/', branchController.getBranches);
router.post('/', requireAdmin, branchController.createBranch);
router.get('/shift-templates', branchController.getShiftTemplates);
router.post('/shift-templates', requireAdmin, branchController.createShiftTemplate);
router.put('/shift-templates/:id', requireAdmin, branchController.updateShiftTemplate);
router.delete('/shift-templates/:id', requireAdmin, branchController.deleteShiftTemplate);
router.post('/test-telegram', requireAdmin, branchController.testTelegram);
router.put('/:id', requireAdmin, branchController.updateBranch);

module.exports = router;
