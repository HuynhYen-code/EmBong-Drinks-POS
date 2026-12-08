const express = require('express');
const router = express.Router();
const expenseController = require('../controllers/expenseController');
const { requireAdmin } = require('../middleware/auth');

router.get('/', requireAdmin, expenseController.getAll);
router.post('/', requireAdmin, expenseController.create);
router.put('/:id', requireAdmin, expenseController.update);
router.delete('/:id', requireAdmin, expenseController.delete);

module.exports = router;
