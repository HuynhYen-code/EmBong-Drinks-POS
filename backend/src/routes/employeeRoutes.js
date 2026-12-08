const express = require('express');
const router = express.Router();
const employeeController = require('../controllers/employeeController');
const { requireAdmin } = require('../middleware/auth');

router.get('/', requireAdmin, employeeController.getAll);
router.post('/', requireAdmin, employeeController.create);
router.put('/:id', requireAdmin, employeeController.update);
router.post('/:id/promote', requireAdmin, employeeController.promote);
router.delete('/:id', requireAdmin, employeeController.delete);

module.exports = router;
